import { useEffect, useState } from 'react';
import { Loader2, UserPlus, UserMinus, Lock, Globe2, Bookmark, Grid3X3, Clapperboard, Image as ImageIcon, Settings as SettingsIcon } from 'lucide-react';
import Avatar from './Avatar';
import PostCard from './PostCard';
import { useAuth } from '@/lib/auth';
import { supabase, Post, Profile, Reel } from '@/lib/supabase';
import { compressImage } from '@/lib/media';

interface ProfileViewProps {
  profileId: string;
  onOpenSaved?: () => void;
}

export default function ProfileView({ profileId, onOpenSaved }: ProfileViewProps) {
  const { session } = useAuth();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [isFollowing, setIsFollowing] = useState(false);
  const [followerCount, setFollowerCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);
  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [website, setWebsite] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState<'posts' | 'reels' | 'saved'>('posts');
  const [reels, setReels] = useState<Reel[]>([]);

  const isOwn = session?.user.id === profileId;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    (async () => {
      const { data: profileData } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', profileId)
        .maybeSingle();
      if (cancelled) return;
      setProfile(profileData ?? null);
      setDisplayName(profileData?.display_name ?? '');
      setBio(profileData?.bio ?? '');
      setAvatarUrl(profileData?.avatar_url ?? '');
      setWebsite(profileData?.website ?? '');
      setCoverUrl(profileData?.cover_url ?? '');

      const [postsRes, followersRes, followingRes, reelsRes] = await Promise.all([
        supabase
          .from('posts')
          .select('*, profiles(id, username, display_name, avatar_url), likes(count), comments(count)')
          .eq('user_id', profileId)
          .order('created_at', { ascending: false }),
        supabase.from('follows').select('follower_id').eq('following_id', profileId),
        supabase.from('follows').select('following_id').eq('follower_id', profileId),
        supabase
          .from('reels')
          .select('*, profiles(id, username, display_name, avatar_url), reel_likes(count)')
          .eq('user_id', profileId)
          .order('created_at', { ascending: false }),
      ]);
      if (cancelled) return;
      setPosts((postsRes.data as Post[]) ?? []);
      setReels((reelsRes.data as Reel[]) ?? []);
      setFollowerCount(followersRes.data?.length ?? 0);
      setFollowingCount(followingRes.data?.length ?? 0);

      if (session && session.user.id !== profileId) {
        const { data: followData } = await supabase
          .from('follows')
          .select('follower_id')
          .eq('follower_id', session.user.id)
          .eq('following_id', profileId)
          .maybeSingle();
        if (!cancelled) setIsFollowing(!!followData);
      }
      setLoading(false);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileId, session?.user.id]);

  async function toggleFollow() {
    if (!session || isOwn) return;
    if (isFollowing) {
      await supabase
        .from('follows')
        .delete()
        .eq('follower_id', session.user.id)
        .eq('following_id', profileId);
      setIsFollowing(false);
      setFollowerCount((c) => Math.max(0, c - 1));
    } else {
      const { error } = await supabase
        .from('follows')
        .insert({ follower_id: session.user.id, following_id: profileId });
      if (!error) {
        setIsFollowing(true);
        setFollowerCount((c) => c + 1);
        await supabase.from('notifications').insert({
          user_id: profileId,
          actor_id: session.user.id,
          type: 'follow',
        });
      }
    }
  }

  function handleAvatarFile(e: React.ChangeEvent<HTMLInputElement>) {
    void handleProfileImage(e, 'avatar');
  }

  function handleCoverFile(e: React.ChangeEvent<HTMLInputElement>) {
    void handleProfileImage(e, 'cover');
  }

  async function handleProfileImage(e: React.ChangeEvent<HTMLInputElement>, kind: 'avatar' | 'cover') {
    const file = e.target.files?.[0];
    if (!file || file.size > 5 * 1024 * 1024) return;
    const compressed = await compressImage(file);
    const ext = compressed.type === 'image/webp' ? 'webp' : 'jpg';
    const path = `${profileId}/${kind}-${Date.now()}.${ext}`;
    const { error } = await supabase.storage
      .from('post-images')
      .upload(path, compressed, { upsert: false, contentType: compressed.type });
    if (!error) {
      const { data } = supabase.storage.from('post-images').getPublicUrl(path);
      if (kind === 'avatar') setAvatarUrl(data.publicUrl);
      else setCoverUrl(data.publicUrl);
    }
  }

  async function saveProfile() {
    setSaving(true);
    const { error } = await supabase
      .from('profiles')
      .update({ display_name: displayName.trim(), bio, avatar_url: avatarUrl, website, cover_url: coverUrl })
      .eq('id', profileId);
    if (!error && profile) {
      setProfile({ ...profile, display_name: displayName.trim(), bio, avatar_url: avatarUrl, website, cover_url: coverUrl });
      setEditing(false);
    }
    setSaving(false);
  }

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="w-6 h-6 animate-spin text-sky-500" />
      </div>
    );
  }

  if (!profile) {
    return <p className="text-center text-neutral-500 py-20">Profile not found.</p>;
  }

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 overflow-hidden">
        {coverUrl ? (
          <img src={coverUrl} alt="Cover" className="h-28 w-full object-cover" loading="lazy" decoding="async" />
        ) : (
          <div className="h-28 bg-gradient-to-r from-sky-400 to-blue-600" />
        )}
        <div className="px-5 pb-5">
          <div className="flex items-end justify-between -mt-9">
            <Avatar displayName={profile.display_name} avatarUrl={profile.avatar_url} size={72} className="ring-4 ring-white" />
            <div className="flex gap-2 pb-1">
              {isOwn ? (
                <>
                  <button
                    onClick={() => setEditing((v) => !v)}
                    className="px-4 py-1.5 rounded-full border border-neutral-300 text-sm font-semibold hover:bg-neutral-50 transition-colors"
                  >
                    {editing ? 'Cancel' : 'Edit profile'}
                  </button>
                </>
              ) : (
                <button
                  onClick={toggleFollow}
                  className={`flex items-center gap-1.5 px-4 py-1.5 rounded-full text-sm font-semibold transition-colors ${
                    isFollowing
                      ? 'border border-neutral-300 text-neutral-700 hover:bg-neutral-50'
                      : 'bg-sky-500 text-white hover:bg-sky-400'
                  }`}
                >
                  {isFollowing ? <UserMinus className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
                  {isFollowing ? 'Following' : 'Follow'}
                </button>
              )}
            </div>
          </div>

          {!editing ? (
            <div className="mt-3 space-y-1">
              <h2 className="text-xl font-bold text-neutral-900 flex items-center gap-2">
                {profile.display_name || profile.username}
                {profile.is_private && (
                  <span
                    title="Private account"
                    className="inline-flex items-center gap-1 text-xs font-medium text-amber-600 bg-amber-50 border border-amber-200 rounded-full px-2 py-0.5"
                  >
                    <Lock className="w-3 h-3" /> Private
                  </span>
                )}
              </h2>
              <p className="text-sm text-neutral-500">@{profile.username}</p>
              {profile.bio && <p className="text-sm text-neutral-700 mt-2">{profile.bio}</p>}
              {profile.website && (
                <a
                  href={profile.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-sm text-sky-600 hover:underline mt-2"
                >
                  <Globe2 className="w-3.5 h-3.5" />
                  {profile.website.replace(/^https?:\/\//, '')}
                </a>
              )}
              <p className="text-sm text-neutral-500 mt-3">
                <span className="font-semibold text-neutral-900">{followerCount}</span> followers ·{' '}
                <span className="font-semibold text-neutral-900">{followingCount}</span> following ·{' '}
                <span className="font-semibold text-neutral-900">{posts.length}</span> posts
              </p>
              {isOwn && (
                <div className="flex gap-2 mt-4">
                  <button
                    onClick={onOpenSaved}
                    className="flex-1 flex items-center justify-center gap-2 border border-neutral-200 dark:border-neutral-700 rounded-xl py-2.5 text-sm font-medium text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-colors"
                  >
                    <Bookmark className="w-4 h-4" /> Saved
                  </button>
                  <button
                    onClick={() => window.dispatchEvent(new CustomEvent('pulse:open-settings'))}
                    className="flex-1 flex items-center justify-center gap-2 border border-neutral-200 dark:border-neutral-700 rounded-xl py-2.5 text-sm font-medium text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-colors"
                  >
                    <SettingsIcon className="w-4 h-4" /> Settings
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              <label className="block text-sm font-medium text-neutral-700">
                Avatar
                <input type="file" accept="image/*" onChange={handleAvatarFile} className="block mt-1 text-xs" />
              </label>
              <label className="block text-sm font-medium text-neutral-700">
                Cover photo
                <input type="file" accept="image/*" onChange={handleCoverFile} className="block mt-1 text-xs" />
              </label>
              <input
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Display name"
                className="w-full bg-neutral-100 border border-neutral-200 rounded-xl px-4 py-2 text-sm focus:outline-none focus:border-sky-400"
              />
              <textarea
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Tell the world about yourself"
                rows={3}
                className="w-full resize-none bg-neutral-100 border border-neutral-200 rounded-xl px-4 py-2 text-sm focus:outline-none focus:border-sky-400"
              />
              <label className="block text-sm font-medium text-neutral-700">
                Website
                <input
                  type="url"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  placeholder="https://your-website.com"
                  className="w-full mt-1 bg-neutral-100 border border-neutral-200 rounded-xl px-4 py-2 text-sm focus:outline-none focus:border-sky-400"
                />
              </label>
              <button
                onClick={saveProfile}
                disabled={saving}
                className="bg-sky-500 hover:bg-sky-400 text-white font-semibold px-5 py-2 rounded-full text-sm disabled:opacity-50 transition-colors"
              >
                {saving ? 'Saving…' : 'Save'}
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="flex rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-1">
        {([['posts', 'Posts', Grid3X3], ['reels', 'Reels', Clapperboard], ['saved', 'Saved', Bookmark]] as const).map(
          ([id, label, Icon]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                tab === id
                  ? 'bg-sky-500 text-white'
                  : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200'
              }`}
            >
              <Icon className="w-4 h-4" /> {label}
            </button>
          )
        )}
      </div>

      {tab === 'posts' && (
        <>
          {posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              onUpdate={(updated) =>
                setPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))
              }
              onDelete={(id) => setPosts((prev) => prev.filter((p) => p.id !== id))}
            />
          ))}
          {posts.length === 0 && (
            <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 p-10 text-center">
              <ImageIcon className="w-8 h-8 text-neutral-300 mx-auto mb-3" />
              <p className="text-neutral-500">No posts from this user yet.</p>
            </div>
          )}
        </>
      )}

      {tab === 'reels' && (
        <div className="grid grid-cols-3 gap-1">
          {reels.map((r) => (
            <video
              key={r.id}
              src={r.video_url}
              muted
              playsInline
              preload="metadata"
              className="aspect-[9/16] w-full rounded-lg object-cover bg-neutral-950"
            />
          ))}
          {reels.length === 0 && (
            <div className="col-span-3 bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 p-10 text-center">
              <p className="text-neutral-500">No reels yet.</p>
            </div>
          )}
        </div>
      )}

      {tab === 'saved' && (
        <SavedInline enabled={!!isOwn} />
      )}
    </div>
  );
}

function SavedInline({ enabled }: { enabled: boolean }) {
  const [posts, setPosts] = useState<Post[] | null>(null);
  useEffect(() => {
    if (!enabled) return;
    (async () => {
      const { data } = await supabase
        .from('bookmarks')
        .select('post_id, posts(*, profiles(id, username, display_name, avatar_url), likes(count), comments(count))')
        .order('created_at', { ascending: false });
      setPosts(((data ?? []).map((b) => b.posts).filter(Boolean) ?? []) as unknown as Post[]);
    })();
  }, [enabled]);

  if (!enabled) return null;
  if (!posts) return <p className="text-sm text-neutral-400 text-center py-10">Loading saved posts…</p>;
  if (posts.length === 0) {
    return (
      <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 p-10 text-center">
        <Bookmark className="w-8 h-8 text-neutral-300 mx-auto mb-3" />
        <p className="text-neutral-500">Nothing saved yet. Tap the bookmark icon on any post.</p>
      </div>
    );
  }
  return (
    <>
      {posts.map((post) => (
        <PostCard
          key={post.id}
          post={post}
          onUpdate={(updated) => setPosts((prev) => prev!.map((p) => (p.id === updated.id ? updated : p)))}
          onDelete={(id) => setPosts((prev) => prev!.filter((p) => p.id !== id))}
        />
      ))}
    </>
  );
}
