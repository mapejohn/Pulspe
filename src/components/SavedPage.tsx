import { useEffect, useState } from 'react';
import { ArrowLeft, Bookmark } from 'lucide-react';
import PostCard from './PostCard';
import { supabase, Post } from '@/lib/supabase';

export default function SavedPage({ onBack }: { onBack: () => void }) {
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const { data, error: e } = await supabase
        .from('bookmarks')
        .select('post_id, posts(*, profiles(id, username, display_name, avatar_url), likes(count), comments(count))')
        .order('created_at', { ascending: false });
      if (e) {
        setError('Could not load your saved posts.');
      } else {
        setPosts(
          ((data ?? []).map((b) => b.posts).filter(Boolean) ?? []) as unknown as Post[]
        );
      }
      setLoading(false);
    })();
  }, []);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <button onClick={onBack} className="p-2 rounded-full hover:bg-white text-neutral-600">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h2 className="text-lg font-bold">Saved</h2>
      </div>

      {loading && <p className="text-sm text-neutral-400 text-center py-10">Loading saved posts…</p>}

      {!loading && error && (
        <div className="bg-white rounded-2xl border border-neutral-200 p-6 text-center">
          <p className="text-sm text-neutral-700">{error}</p>
        </div>
      )}

      {!loading && !error && posts.length === 0 && (
        <div className="bg-white rounded-2xl border border-neutral-200 p-10 text-center">
          <Bookmark className="w-8 h-8 text-neutral-300 mx-auto mb-3" />
          <p className="text-neutral-500">Nothing saved yet.</p>
          <p className="text-sm text-neutral-400 mt-1">
            Tap the bookmark icon on any post to keep it here for later.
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
    </div>
  );
}
