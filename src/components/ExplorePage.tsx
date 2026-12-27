import { useEffect, useState } from 'react';
import { Search, TrendingUp } from 'lucide-react';
import Avatar from './Avatar';
import PostCard from './PostCard';
import { useAuth } from '@/lib/auth';
import { supabase, Post, Profile } from '@/lib/supabase';

const TRENDING = ['introductions', 'photography', 'music', 'travel', 'food', 'tech', 'art'];

export default function ExplorePage({ onOpenProfile }: { onOpenProfile: (id: string) => void }) {
  const { session } = useAuth();
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<'posts' | 'people'>('posts');
  const [posts, setPosts] = useState<Post[]>([]);
  const [people, setPeople] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    (async () => {
      if (tab === 'people') {
        let req = supabase.from('profiles').select('*').limit(20);
        if (query.trim()) {
          req = req.or(`username.ilike.%${query.trim()}%,display_name.ilike.%${query.trim()}%`);
        }
        const { data, error: e } = await req;
        if (cancelled) return;
        if (e) setError('Search is unavailable right now. Try again shortly.');
        setPeople(((data as Profile[]) ?? []).filter((p) => p.id !== session?.user.id));
      } else {
        let req = supabase
          .from('posts')
          .select('*, profiles(id, username, display_name, avatar_url), likes(count), comments(count)')
          .order('created_at', { ascending: false })
          .limit(15);
        if (query.trim()) req = req.ilike('content', `%${query.trim()}%`);
        const { data, error: e } = await req;
        if (cancelled) return;
        if (e) setError('Search is unavailable right now. Try again shortly.');
        setPosts((data as Post[]) ?? []);
      }
      if (!cancelled) setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [query, tab, session?.user.id]);

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search className="w-4 h-4 text-neutral-400 absolute left-4 top-1/2 -translate-y-1/2" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={tab === 'people' ? 'Search people' : 'Search posts'}
          className="w-full bg-white border border-neutral-200 rounded-2xl pl-11 pr-4 py-3 text-sm focus:outline-none focus:border-sky-400"
        />
      </div>

      <div className="flex rounded-xl bg-white border border-neutral-200 p-1">
        {(['posts', 'people'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`flex-1 py-2 rounded-lg text-sm font-medium capitalize transition-colors ${
              tab === t ? 'bg-sky-500 text-white' : 'text-neutral-500 hover:text-neutral-800'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {!query.trim() && tab === 'posts' && (
        <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 p-5">
          <div className="flex items-center gap-2 mb-3">
            <TrendingUp className="w-4 h-4 text-sky-600 dark:text-sky-400" />
            <h3 className="font-semibold text-sm">Trending topics</h3>
          </div>
          <div className="flex flex-wrap gap-2">
            {TRENDING.map((t) => (
              <button
                key={t}
                onClick={() => setQuery(t)}
                className="px-3.5 py-1.5 rounded-full bg-neutral-100 hover:bg-sky-50 hover:text-sky-700 text-sm text-neutral-700 transition-colors"
              >
                #{t}
              </button>
            ))}
          </div>
        </div>
      )}

      {error && (
        <div className="bg-white rounded-2xl border border-neutral-200 p-6 text-center">
          <p className="text-sm text-neutral-700">{error}</p>
        </div>
      )}

      {loading && <p className="text-sm text-neutral-400 text-center py-10">Loading…</p>}

      {!loading && !error && tab === 'people' && people.length === 0 && (
        <div className="bg-white rounded-2xl border border-neutral-200 p-10 text-center">
          <p className="text-neutral-500">No people found.</p>
        </div>
      )}

      {tab === 'people' &&
        people.map((p) => (
          <button
            key={p.id}
            onClick={() => onOpenProfile(p.id)}
            className="w-full bg-white rounded-2xl border border-neutral-200 p-4 flex items-center gap-3 text-left hover:border-neutral-300 transition-colors"
          >
            <Avatar displayName={p.display_name || p.username} avatarUrl={p.avatar_url} size={44} />
            <div className="min-w-0">
              <p className="font-semibold text-sm truncate">{p.display_name || p.username}</p>
              <p className="text-sm text-neutral-500 truncate">@{p.username}</p>
            </div>
          </button>
        ))}

      {!loading && !error && tab === 'posts' && posts.length === 0 && (
        <div className="bg-white rounded-2xl border border-neutral-200 p-10 text-center">
          <p className="text-neutral-500">No posts match your search.</p>
        </div>
      )}

      {tab === 'posts' &&
        posts.map((post) => (
          <PostCard
            key={post.id}
            post={post}
            onUpdate={(updated) =>
              setPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))
            }
            onDelete={(id) => setPosts((prev) => prev.filter((p) => p.id !== id))}
          />
        ))}
    </div>
  );
}
