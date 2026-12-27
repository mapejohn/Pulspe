import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  },
});

export interface Profile {
  id: string;
  username: string;
  display_name: string;
  bio: string;
  avatar_url: string;
  website: string;
  is_private: boolean;
  notify_likes: boolean;
  notify_comments: boolean;
  notify_follows: boolean;
  dm_permissions: 'everyone' | 'following' | 'nobody';
  show_online_status: boolean;
  theme: 'light' | 'dark' | 'system';
  comment_permissions: 'everyone' | 'following' | 'nobody';
  cover_url: string;
  autoplay_videos: boolean;
  created_at: string;
}

export interface Post {
  id: string;
  user_id: string;
  content: string;
  image_url: string;
  edited_at: string | null;
  created_at: string;
  audience: 'everyone' | 'followers' | 'only_me';
  location: string;
  profiles?: Pick<Profile, 'id' | 'username' | 'display_name' | 'avatar_url'> | null;
  likes?: { count: number } | { count: number }[];
  comments?: { count: number } | { count: number }[];
}

export interface Comment {
  id: string;
  post_id: string;
  user_id: string;
  content: string;
  parent_id: string | null;
  created_at: string;
  profiles?: Pick<Profile, 'id' | 'username' | 'display_name' | 'avatar_url'> | null;
  comment_likes?: { count: number } | { count: number }[];
}

export interface Notification {
  id: string;
  user_id: string;
  actor_id: string;
  type: 'like' | 'comment' | 'follow';
  post_id: string | null;
  read: boolean;
  created_at: string;
  actor?: Pick<Profile, 'id' | 'username' | 'display_name' | 'avatar_url'> | null;
  post?: { id: string; content: string } | null;
}

export interface Reel {
  id: string;
  user_id: string;
  video_url: string;
  caption: string;
  created_at: string;
  profiles?: Pick<Profile, 'id' | 'username' | 'display_name' | 'avatar_url'> | null;
  reel_likes?: { count: number } | { count: number }[];
}
