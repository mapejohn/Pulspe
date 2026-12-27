/*
# Settings, privacy, and post editing

1. Plain-English explanation
- Users can now make their account PRIVATE: only people who follow them (and
  they themselves) can see their posts and comments. Private accounts are
  marked with a badge on their profile.
- Users can choose which notifications they receive: for likes, comments,
  and new followers, each can be turned off.
- Profiles gain a website link field shown on the profile page.
- Posts can now be EDITED by their author; edited posts are marked "edited"
  with a timestamp.

2. Modified Tables
- `profiles`: new columns `is_private` (boolean, default false),
  `notify_likes`, `notify_comments`, `notify_follows` (booleans, default true),
  and `website` (text, default empty).
- `posts`: new column `edited_at` (timestamp, null until first edit).

3. Security changes
- Posts SELECT policy updated: a post is visible if the viewer is the author,
  the author's account is not private, or the viewer follows the author.
- Comments SELECT policy updated so comments inherit the same visibility as
  their post.
- Notifications INSERT policy updated so a notification is only created when
  the recipient has that notification type turned on.
- UPDATE privilege granted on posts so authors can edit their own posts.
*/

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS is_private boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS notify_likes boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS notify_comments boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS notify_follows boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS website text NOT NULL DEFAULT '';

ALTER TABLE posts
  ADD COLUMN IF NOT EXISTS edited_at timestamptz;

GRANT UPDATE ON posts TO authenticated;

DROP POLICY IF EXISTS "posts_select" ON posts;
CREATE POLICY "posts_select" ON posts FOR SELECT
TO authenticated USING (
  auth.uid() = user_id
  OR NOT EXISTS (
    SELECT 1 FROM profiles p
    WHERE p.id = posts.user_id AND p.is_private
  )
  OR EXISTS (
    SELECT 1 FROM follows f
    WHERE f.follower_id = auth.uid() AND f.following_id = posts.user_id
  )
);

DROP POLICY IF EXISTS "comments_select" ON comments;
CREATE POLICY "comments_select" ON comments FOR SELECT
TO authenticated USING (
  EXISTS (
    SELECT 1 FROM posts v
    WHERE v.id = comments.post_id
    AND (
      auth.uid() = v.user_id
      OR NOT EXISTS (
        SELECT 1 FROM profiles p WHERE p.id = v.user_id AND p.is_private
      )
      OR EXISTS (
        SELECT 1 FROM follows f
        WHERE f.follower_id = auth.uid() AND f.following_id = v.user_id
      )
    )
  )
);

DROP POLICY IF EXISTS "notifications_insert_actor" ON notifications;
CREATE POLICY "notifications_insert_actor" ON notifications FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = actor_id
  AND auth.uid() <> user_id
  AND (
    (type = 'like' AND (SELECT notify_likes FROM profiles WHERE id = notifications.user_id))
    OR (type = 'comment' AND (SELECT notify_comments FROM profiles WHERE id = notifications.user_id))
    OR (type = 'follow' AND (SELECT notify_follows FROM profiles WHERE id = notifications.user_id))
  )
);
