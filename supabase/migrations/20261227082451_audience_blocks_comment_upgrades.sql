/*
# Audience, comment controls, blocks, comment replies/likes, covers

1. Plain-English explanation
- Posts get an AUDIENCE (Everyone / Followers only / Only me) that the database
  itself enforces, plus an optional location label.
- Post owners can limit who COMMENTS on their posts (everyone / people they
  follow / nobody), enforced in the database.
- Users can BLOCK other users: blocked people cannot follow or message them.
- Comments can now be REPLIES to other comments, and comments can be LIKED.
- Profiles get a cover photo and an autoplay-videos preference.

2. Modified Tables
- `posts`: audience text ('everyone'|'followers'|'only_me', default 'everyone'),
  location text (default '').
- `profiles`: comment_permissions text ('everyone'|'following'|'nobody'),
  cover_url text, autoplay_videos boolean (default true).
- `comments`: parent_id uuid (null = top-level comment).

3. New Tables
- `comment_likes`: which user liked which comment (one per user per comment).
- `blocks`: which user blocked which (one per pair; blocking is one-directional).

4. Security changes
- posts SELECT: audience rules enforced — 'followers' posts only visible to
  the author and their followers; 'only_me' only to the author (on top of the
  existing private-account rule).
- comments INSERT: blocked by the post owner's comment_permissions and by
  blocks (via new can_comment helper).
- messages INSERT: blocked users cannot message each other (can_dm updated).
- follows INSERT: blocked users cannot follow (can_follow helper).
- Grants for comment_likes to authenticated; blocks owner-only.
*/

ALTER TABLE posts
  ADD COLUMN IF NOT EXISTS audience text NOT NULL DEFAULT 'everyone'
    CHECK (audience IN ('everyone', 'followers', 'only_me')),
  ADD COLUMN IF NOT EXISTS location text NOT NULL DEFAULT '';

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS comment_permissions text NOT NULL DEFAULT 'everyone'
    CHECK (comment_permissions IN ('everyone', 'following', 'nobody')),
  ADD COLUMN IF NOT EXISTS cover_url text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS autoplay_videos boolean NOT NULL DEFAULT true;

ALTER TABLE comments
  ADD COLUMN IF NOT EXISTS parent_id uuid REFERENCES comments(id) ON DELETE CASCADE;

CREATE TABLE IF NOT EXISTS comment_likes (
  comment_id uuid NOT NULL REFERENCES comments(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (comment_id, user_id)
);

CREATE TABLE IF NOT EXISTS blocks (
  blocker_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);

CREATE INDEX IF NOT EXISTS comment_likes_comment_idx ON comment_likes (comment_id);
CREATE INDEX IF NOT EXISTS blocks_blocker_idx ON blocks (blocker_id);

ALTER TABLE comment_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE blocks ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, DELETE ON comment_likes TO authenticated;
GRANT SELECT, INSERT, DELETE ON blocks TO authenticated;

DROP POLICY IF EXISTS "comment_likes_select" ON comment_likes;
CREATE POLICY "comment_likes_select" ON comment_likes FOR SELECT
TO authenticated USING (true);

DROP POLICY IF EXISTS "comment_likes_insert_own" ON comment_likes;
CREATE POLICY "comment_likes_insert_own" ON comment_likes FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "comment_likes_delete_own" ON comment_likes;
CREATE POLICY "comment_likes_delete_own" ON comment_likes FOR DELETE
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "blocks_select_own" ON blocks;
CREATE POLICY "blocks_select_own" ON blocks FOR SELECT
TO authenticated USING (auth.uid() = blocker_id);

DROP POLICY IF EXISTS "blocks_insert_own" ON blocks;
CREATE POLICY "blocks_insert_own" ON blocks FOR INSERT
TO authenticated WITH CHECK (auth.uid() = blocker_id);

DROP POLICY IF EXISTS "blocks_delete_own" ON blocks;
CREATE POLICY "blocks_delete_own" ON blocks FOR DELETE
TO authenticated USING (auth.uid() = blocker_id);

CREATE OR REPLACE FUNCTION public.can_comment(sender uuid, target_post uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT NOT EXISTS (
    SELECT 1 FROM blocks b
    WHERE (b.blocker_id = sender AND b.blocked_id = (SELECT user_id FROM posts WHERE id = target_post))
       OR (b.blocker_id = (SELECT user_id FROM posts WHERE id = target_post) AND b.blocked_id = sender)
  ) AND (
    COALESCE((SELECT comment_permissions FROM profiles WHERE id = (SELECT user_id FROM posts WHERE id = target_post)), 'everyone') = 'everyone'
    OR (
      (SELECT comment_permissions FROM profiles WHERE id = (SELECT user_id FROM posts WHERE id = target_post)) = 'following'
      AND EXISTS (
        SELECT 1 FROM follows f
        WHERE f.follower_id = (SELECT user_id FROM posts WHERE id = target_post)
          AND f.following_id = sender
      )
    )
  );
$$;

CREATE OR REPLACE FUNCTION public.can_follow(sender uuid, target uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT sender <> target AND NOT EXISTS (
    SELECT 1 FROM blocks b
    WHERE (b.blocker_id = sender AND b.blocked_id = target)
       OR (b.blocker_id = target AND b.blocked_id = sender)
  );
$$;

CREATE OR REPLACE FUNCTION public.can_dm(sender uuid, recipient uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT sender <> recipient AND NOT EXISTS (
    SELECT 1 FROM blocks b
    WHERE (b.blocker_id = sender AND b.blocked_id = recipient)
       OR (b.blocker_id = recipient AND b.blocked_id = sender)
  ) AND (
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

REVOKE EXECUTE ON FUNCTION public.can_comment(uuid, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.can_follow(uuid, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.can_dm(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_comment(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_follow(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_dm(uuid, uuid) TO authenticated;

DROP POLICY IF EXISTS "comments_insert_own" ON comments;
CREATE POLICY "comments_insert_own" ON comments FOR INSERT
TO authenticated WITH CHECK (
  auth.uid() = user_id
  AND (parent_id IS NULL OR EXISTS (
    SELECT 1 FROM comments pc WHERE pc.id = comments.parent_id AND pc.post_id = comments.post_id
  ))
  AND public.can_comment(auth.uid(), comments.post_id)
);

DROP POLICY IF EXISTS "follows_insert_own" ON follows;
CREATE POLICY "follows_insert_own" ON follows FOR INSERT
TO authenticated WITH CHECK (auth.uid() = follower_id AND public.can_follow(auth.uid(), following_id));

-- Audience-aware post visibility (replaces the previous posts_select policy).
DROP POLICY IF EXISTS "posts_select" ON posts;
CREATE POLICY "posts_select" ON posts FOR SELECT
TO authenticated USING (
  auth.uid() = user_id
  OR (
    (audience = 'everyone')
    AND NOT EXISTS (SELECT 1 FROM profiles p WHERE p.id = posts.user_id AND p.is_private)
  )
  OR (
    audience = 'followers'
    AND NOT EXISTS (SELECT 1 FROM profiles p WHERE p.id = posts.user_id AND p.is_private AND p.id <> auth.uid())
    AND EXISTS (SELECT 1 FROM follows f WHERE f.follower_id = auth.uid() AND f.following_id = posts.user_id)
  )
);

DROP POLICY IF EXISTS "reels_select" ON reels;
CREATE POLICY "reels_select" ON reels FOR SELECT
TO authenticated USING (
  auth.uid() = user_id
  OR NOT EXISTS (
    SELECT 1 FROM profiles p WHERE p.id = reels.user_id AND p.is_private
  )
  OR EXISTS (
    SELECT 1 FROM follows f
    WHERE f.follower_id = auth.uid() AND f.following_id = reels.user_id
  )
);
