/*
# Create reels table and video storage

1. Plain-English explanation
Adds short vertical videos ("reels") to the app. Users upload a video with a
caption; everyone signed in can watch, like, and browse reels in a vertical
swipeable feed. Likes on reels live in their own table so one user can like
each reel once.

2. New Tables
- `reels`: user_id (owner), video_url, caption, created_at.
- `reel_likes`: which user liked which reel (one like per user per reel).

3. Security
- RLS enabled on both tables.
- All signed-in users can view reels and likes (reels respect the same
  privacy rule as posts: private accounts' reels are visible only to their
  followers and themselves).
- Users can only upload/delete their own reels and manage their own likes.
- Explicit grants to authenticated.
- Storage: new public bucket `reel-videos`; anyone can view, signed-in users
  may upload/replace only inside their own folder.
*/

CREATE TABLE IF NOT EXISTS reels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  video_url text NOT NULL,
  caption text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS reel_likes (
  reel_id uuid NOT NULL REFERENCES reels(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (reel_id, user_id)
);

CREATE INDEX IF NOT EXISTS reels_created_at_idx ON reels (created_at DESC);
CREATE INDEX IF NOT EXISTS reels_user_id_idx ON reels (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS reel_likes_user_idx ON reel_likes (user_id);

ALTER TABLE reels ENABLE ROW LEVEL SECURITY;
ALTER TABLE reel_likes ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, DELETE ON reels TO authenticated;
GRANT SELECT, INSERT, DELETE ON reel_likes TO authenticated;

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

DROP POLICY IF EXISTS "reels_insert_own" ON reels;
CREATE POLICY "reels_insert_own" ON reels FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "reels_delete_own" ON reels;
CREATE POLICY "reels_delete_own" ON reels FOR DELETE
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "reel_likes_select" ON reel_likes;
CREATE POLICY "reel_likes_select" ON reel_likes FOR SELECT
TO authenticated USING (true);

DROP POLICY IF EXISTS "reel_likes_insert_own" ON reel_likes;
CREATE POLICY "reel_likes_insert_own" ON reel_likes FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "reel_likes_delete_own" ON reel_likes;
CREATE POLICY "reel_likes_delete_own" ON reel_likes FOR DELETE
TO authenticated USING (auth.uid() = user_id);

INSERT INTO storage.buckets (id, name, public)
VALUES ('reel-videos', 'reel-videos', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public read reel videos" ON storage.objects;
CREATE POLICY "Public read reel videos"
ON storage.objects FOR SELECT
TO anon, authenticated
USING (bucket_id = 'reel-videos');

DROP POLICY IF EXISTS "Users upload own reel videos" ON storage.objects;
CREATE POLICY "Users upload own reel videos"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'reel-videos' AND auth.uid()::text = (storage.foldername(name))[1]);

DROP POLICY IF EXISTS "Users update own reel videos" ON storage.objects;
CREATE POLICY "Users update own reel videos"
ON storage.objects FOR UPDATE
TO authenticated
USING (bucket_id = 'reel-videos' AND auth.uid()::text = (storage.foldername(name))[1]);
