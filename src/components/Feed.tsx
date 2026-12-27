import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, Loader2, WifiOff, Users, Globe2 } from 'lucide-react';
import Composer from './Composer';
import PostCard from './PostCard';
import { useAuth } from '@/lib/auth';
import { supabase, Post } from '@/lib/supabase';
import { cacheFeed, readFeedCache } from '@/lib/media';

const PAGE_SIZE = 12;

const POST_SELECT = '*, profiles(id, username, display_name, avatar_url), likes(count), comments(count)';

function isOfflineError(message: string): boolean {
  return /fetch|network|timeout|Failed to fetch/i.test(message);
}

export default function Feed() {
  const { session } = useAuth();
  const [scope, setScope] = useState<'worldwide' | 'following'>('worldwide');
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<null | { kind: 'network' | 'server' }>(null);
  const [hasMore, setHasMore] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const cursorRef = useRef<string | null>(null);

  const cacheKey = `feed:${scope}`;

  const fetchPage = useCallback(
    async (before: string | null, replace: boolean, which: 'worldwide' | 'following') => {
      if (!session) return;
      let query = supabase
        .from('posts')
        .select(POST_SELECT)
        .order('created_at', { ascending: false })
        .limit(PAGE_SIZE);
      if (which === 'following') {
        const { data: followed } = await supabase
          .from('follows')
          .select('following_id')
          .eq('follower_id', session.user.id);
        const ids = (followed ?? []).map((f) => f.following_id as string);
        ids.push(session.user.id);
        query = query.in('user_id', ids);
      }
      if (before) query = query.lt('created_at', before);
      const { data, error: fetchError } = await query;

      if (fetchError) {
        const msg = fetchError.message || '';
        setError({ kind: isOfflineError(msg) ? 'network' : 'server' });
        if (replace) {
          const cached = readFeedCache<Post[]>(`feed:${which}`);
          if (cached) setPosts(cached);
        }
      } else {
        const rows = (data as Post[]) ?? [];
        setError(null);
        setPosts((prev) => {
          const merged = replace ? rows : [...prev, ...rows];
          cacheFeed(`feed:${which}`, merged.slice(0, PAGE_SIZE * 3));
          return merged;
        });
        setHasMore(rows.length === PAGE_SIZE);
        cursorRef.current = rows.length > 0 ? rows[rows.length - 1].created_at : null;
      }
    },
    [session]
  );

  useEffect(() => {
    if (!session) return;
    setLoading(true);
    setPosts([]);
    setError(null);
    cursorRef.current = null;
    setHasMore(true);
    const cached = readFeedCache<Post[]>(cacheKey);
    if (cached) {
      setPosts(cached);
      setLoading(false);
    }
    void fetchPage(null, !cached, scope).finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, scope]);

  async function refresh() {
    setRefreshing(true);
    cursorRef.current = null;
    await fetchPage(null, true, scope);
    setRefreshing(false);
  }

  function loadMore() {
    if (loadingMore || !cursorRef.current) return;
    setLoadingMore(true);
    void fetchPage(cursorRef.current, false, scope).finally(() => setLoadingMore(false));
  }

  function handlePost(newPost: Post) {
    if (scope === 'worldwide' || newPost.user_id === session?.user.id) {
      setPosts((prev) => [newPost, ...prev]);
    }
  }

  return (
    <div className="space-y-4">
      <Composer onPost={handlePost} />

      <div className="flex rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-1">
        {([['worldwide', 'Worldwide', Globe2], ['following', 'Following', Users]] as const).map(
          ([id, label, Icon]) => (
            <button
              key={id}
              onClick={() => setScope(id)}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                scope === id
                  ? 'bg-sky-500 text-white'
                  : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200'
              }`}
            >
              <Icon className="w-4 h-4" /> {label}
            </button>
          )
        )}
      </div>

      {refreshing && (
        <div className="flex items-center justify-center gap-2 text-sm text-sky-600 dark:text-sky-400">
          <Loader2 className="w-4 h-4 animate-spin" /> Refreshing…
        </div>
      )}

      {error && (
        <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 p-6 text-center space-y-3">
          <WifiOff className="w-7 h-7 text-neutral-300 mx-auto" />
          <p className="text-sm text-neutral-700 dark:text-neutral-300">
            {error.kind === 'network'
              ? 'You appear to be offline. Showing your last-viewed feed — reconnect and retry.'
              : 'The feed could not be loaded right now. This is on us, not you.'}
          </p>
          <button
            onClick={refresh}
            className="inline-flex items-center gap-2 bg-sky-500 hover:bg-sky-400 text-white text-sm font-semibold px-5 py-2 rounded-full transition-colors"
          >
            <RefreshCw className="w-4 h-4" /> Retry
          </button>
        </div>
      )}

      {loading && posts.length === 0 && !error && (
        <div className="space-y-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 p-5 space-y-3 animate-pulse">
              <div className="flex gap-3">
                <div className="w-11 h-11 rounded-full bg-neutral-200 dark:bg-neutral-800" />
                <div className="space-y-2 flex-1 pt-1">
                  <div className="h-3 bg-neutral-200 dark:bg-neutral-800 rounded w-1/3" />
                  <div className="h-3 bg-neutral-100 dark:bg-neutral-800/60 rounded w-1/4" />
                </div>
              </div>
              <div className="h-3 bg-neutral-100 dark:bg-neutral-800/60 rounded w-full" />
              <div className="h-3 bg-neutral-100 dark:bg-neutral-800/60 rounded w-2/3" />
            </div>
          ))}
        </div>
      )}

      {!loading && !error && posts.length === 0 && (
        <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 p-10 text-center">
          <p className="text-neutral-500 dark:text-neutral-400 font-medium">
            {scope === 'following' ? 'Your Following feed is empty' : 'No posts yet'}
          </p>
          <p className="text-sm text-neutral-400 mt-1">
            {scope === 'following'
              ? 'Follow people from Explore and their posts will appear here.'
              : 'Share your first moment above — you are the first voice on Pulse!'}
          </p>
        </div>
      )}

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

      {hasMore && posts.length > 0 && !error && (
        <button
          onClick={loadMore}
          disabled={loadingMore}
          className="w-full py-3 text-sm font-medium text-sky-600 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-500/10 rounded-xl transition-colors disabled:opacity-50"
        >
          {loadingMore ? 'Loading…' : 'Load more'}
        </button>
      )}
    </div>
  );
}
