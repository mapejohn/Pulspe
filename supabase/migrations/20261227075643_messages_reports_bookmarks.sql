/*
# Messages, reports, bookmarks, and profile privacy extras

1. Plain-English explanation
- Direct messages: users can send private messages to each other. Each message
  is between a sender and a recipient; only the two participants can read it,
  and the sender or recipient can delete their view of the thread.
- Reports: users can report posts or other users for moderation.
- Bookmarks: users can save (bookmark) posts privately for later.
- profiles: new columns for privacy and appearance — dm_permissions
  ('everyone' | 'following' | 'nobody'), show_online_status, theme.

2. New Tables
- `messages`: sender_id, recipient_id, body, read_at, created_at.
- `reports`: reporter_id, target_post_id (nullable), target_user_id (nullable),
  reason, details, created_at.
- `bookmarks`: user_id + post_id (one bookmark per post per user).

3. Modified Tables
- `profiles`: dm_permissions text, show_online_status boolean, theme text.

4. Security
- RLS enabled on all three new tables.
- Messages: participants read; sender inserts; recipient updates read_at and
  can delete. Senders are blocked if the recipient restricts DMs (enforced by
  the WITH CHECK clause via a helper).
- Reports: anyone signed in can file one; nobody (not even the reporter) can
  read them afterward — only service_role sees reports for moderation.
- Bookmarks: strictly per-owner, like private notes.
- Explicit grants to authenticated; helper function `can_dm` revoked from
  PUBLIC/anon.
*/

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS dm_permissions text NOT NULL DEFAULT 'everyone'
    CHECK (dm_permissions IN ('everyone', 'following', 'nobody')),
  ADD COLUMN IF NOT EXISTS show_online_status boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS theme text NOT NULL DEFAULT 'system';

CREATE TABLE IF NOT EXISTS messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  recipient_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  body text NOT NULL,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  target_post_id uuid REFERENCES posts(id) ON DELETE SET NULL,
  target_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reason text NOT NULL,
  details text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS bookmarks (
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  post_id uuid NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, post_id)
);

CREATE INDEX IF NOT EXISTS messages_sender_idx ON messages (sender_id, created_at DESC);
CREATE INDEX IF NOT EXISTS messages_recipient_idx ON messages (recipient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS bookmarks_user_idx ON bookmarks (user_id, created_at DESC);

ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE bookmarks ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON messages TO authenticated;
GRANT INSERT ON reports TO authenticated;
GRANT SELECT, INSERT, DELETE ON bookmarks TO authenticated;

CREATE OR REPLACE FUNCTION public.can_dm(sender uuid, recipient uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT sender <> recipient AND (
    (SELECT dm_permissions FROM profiles WHERE id = recipient) = 'everyone'
    OR (
      (SELECT dm_permissions FROM profiles WHERE id = recipient) = 'following'
      AND EXISTS (
        SELECT 1 FROM follows f
        WHERE f.follower_id = recipient AND f.following_id = sender
      )
    )
  );
$$;

REVOKE EXECUTE ON FUNCTION public.can_dm(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_dm(uuid, uuid) TO authenticated;

-- Messages: both participants read; sender inserts (subject to recipient's DM rules).
DROP POLICY IF EXISTS "messages_select_participants" ON messages;
CREATE POLICY "messages_select_participants" ON messages FOR SELECT
TO authenticated USING (auth.uid() = sender_id OR auth.uid() = recipient_id);

DROP POLICY IF EXISTS "messages_insert_sender" ON messages;
CREATE POLICY "messages_insert_sender" ON messages FOR INSERT
TO authenticated WITH CHECK (
  auth.uid() = sender_id
  AND recipient_id IS NOT NULL
  AND public.can_dm(auth.uid(), recipient_id)
);

DROP POLICY IF EXISTS "messages_update_recipient" ON messages;
CREATE POLICY "messages_update_recipient" ON messages FOR UPDATE
TO authenticated USING (auth.uid() = recipient_id) WITH CHECK (auth.uid() = recipient_id);

DROP POLICY IF EXISTS "messages_delete_participants" ON messages;
CREATE POLICY "messages_delete_participants" ON messages FOR DELETE
TO authenticated USING (auth.uid() = sender_id OR auth.uid() = recipient_id);

-- Reports: write-only for users; only service_role (moderation) can read.
DROP POLICY IF EXISTS "reports_insert_any" ON reports;
CREATE POLICY "reports_insert_any" ON reports FOR INSERT
TO authenticated WITH CHECK (
  auth.uid() = reporter_id
  AND (target_post_id IS NOT NULL OR target_user_id IS NOT NULL)
);

-- Bookmarks: strictly private to the owner.
DROP POLICY IF EXISTS "bookmarks_select_own" ON bookmarks;
CREATE POLICY "bookmarks_select_own" ON bookmarks FOR SELECT
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "bookmarks_insert_own" ON bookmarks;
CREATE POLICY "bookmarks_insert_own" ON bookmarks FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "bookmarks_delete_own" ON bookmarks;
CREATE POLICY "bookmarks_delete_own" ON bookmarks FOR DELETE
TO authenticated USING (auth.uid() = user_id);
