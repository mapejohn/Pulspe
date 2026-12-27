/*
# Auto-create a profile for every new account

1. Plain-English explanation
When someone signs up, a matching row in `profiles` is created automatically,
using the first part of their email as a starting username (made unique by
appending a number if taken). They can rename it later in settings.

2. New Functions
- `public.handle_new_user()`: trigger function that inserts the profile row.

3. Security
- The function is SECURITY DEFINER so it can insert into `profiles` during
  signup, when the user row isn't visible to normal policies yet.
- Execution is limited to the authenticated role only.
*/

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  base_username text;
  final_username text;
  attempt int := 0;
BEGIN
  base_username := lower(regexp_replace(
    split_part(COALESCE(NEW.email, 'user'), '@', 1),
    '[^a-z0-9_]', '', 'g'
  ));
  IF base_username IS NULL OR length(base_username) < 3 THEN
    base_username := 'user';
  END IF;
  final_username := base_username;
  WHILE EXISTS (SELECT 1 FROM profiles WHERE username = final_username) LOOP
    attempt := attempt + 1;
    final_username := base_username || attempt::text;
  END LOOP;
  INSERT INTO public.profiles (id, username, display_name)
  VALUES (NEW.id, final_username, COALESCE(NEW.raw_user_meta_data->>'display_name', initcap(base_username)));
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.handle_new_user() TO authenticated;
