import { useEffect, useState } from 'react';
import { Send, Loader2, Heart, Trash2 } from 'lucide-react';
import Avatar from './Avatar';
import { useAuth } from '@/lib/auth';
import { supabase, Comment } from '@/lib/supabase';

const COMMENT_SELECT = '*, profiles(id, username, display_name, avatar_url), comment_likes(count)';

function countOf(field: Comment['comment_likes']): number {
  if (!field) return 0;
  return Array.isArray(field) ? field[0]?.count ?? 0 : field.count;
}

interface CommentSectionProps {
  postId: string;
  onCountChange: (n: number) => void;
}

export default function CommentSection({ postId, onCountChange }: CommentSectionProps) {
  const { session, profile } = useAuth();
  const [comments, setComments] = useState<Comment[]>([]);
  const [likedIds, setLikedIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<Comment | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [commentsRes, likesRes] = await Promise.all([
        supabase
          .from('comments')
          .select(COMMENT_SELECT)
          .eq('post_id', postId)
          .order('created_at', { ascending: true })
          .limit(100),
        session
          ? supabase.from('comment_likes').select('comment_id').eq('user_id', session.user.id)
          : Promise.resolve({ data: [] as { comment_id: string }[] | null }),
      ]);
      if (cancelled) return;
      if (!commentsRes.error && commentsRes.data) {
        setComments(commentsRes.data);
        onCountChange(commentsRes.data.length);
      }
      if (likesRes.data) setLikedIds(new Set(likesRes.data.map((l) => l.comment_id)));
      setLoading(false);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [postId]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!session || !text.trim() || sending) return;
    setSending(true);
    const { data, error } = await supabase
      .from('comments')
      .insert({
        post_id: postId,
        content: text.trim(),
        user_id: session.user.id,
        parent_id: replyTo?.id ?? null,
      })
      .select(COMMENT_SELECT)
      .single();
    if (!error && data) {
      setComments((c) => [...c, data as Comment]);
      onCountChange(comments.length + 1);
      setText('');
      setReplyTo(null);
      const { data: postRow } = await supabase
        .from('posts')
        .select('user_id')
        .eq('id', postId)
        .maybeSingle();
      const target = replyTo ? replyTo.user_id : postRow?.user_id;
      if (target && target !== session.user.id) {
        await supabase.from('notifications').insert({
          user_id: target,
          actor_id: session.user.id,
          type: 'comment',
          post_id: postId,
        });
      }
    } else if (error) {
      const msg = error.message || '';
      if (msg.includes('row-level security') && msg.includes('comment')) {
        setReplyTo(null);
        setText('');
      }
    }
    setSending(false);
  }

  async function toggleLike(comment: Comment) {
    if (!session) return;
    const isLiked = likedIds.has(comment.id);
    setLikedIds((prev) => {
      const next = new Set(prev);
      if (isLiked) next.delete(comment.id);
      else next.add(comment.id);
      return next;
    });
    setComments((cs) =>
      cs.map((c) =>
        c.id === comment.id
          ? { ...c, comment_likes: [{ count: Math.max(0, countOf(c.comment_likes) + (isLiked ? -1 : 1)) }] }
          : c
      )
    );
    const { error } = isLiked
      ? await supabase
          .from('comment_likes')
          .delete()
          .eq('comment_id', comment.id)
          .eq('user_id', session.user.id)
      : await supabase.from('comment_likes').insert({ comment_id: comment.id, user_id: session.user.id });
    if (error) {
      setLikedIds((prev) => {
        const next = new Set(prev);
        if (isLiked) next.add(comment.id);
        else next.delete(comment.id);
        return next;
      });
      setComments((cs) =>
        cs.map((c) =>
          c.id === comment.id
            ? { ...c, comment_likes: [{ count: Math.max(0, countOf(c.comment_likes) + (isLiked ? 1 : -1)) }] }
            : c
        )
      );
    }
  }

  async function removeComment(id: string) {
    if (!session) return;
    const { error } = await supabase.from('comments').delete().eq('id', id).eq('user_id', session.user.id);
    if (!error) {
      setComments((cs) => cs.filter((c) => c.id !== id && c.parent_id !== id));
      onCountChange(comments.filter((c) => c.id === id || c.parent_id === id).length);
    }
  }

  const topLevel = comments.filter((c) => !c.parent_id);
  const repliesOf = (id: string) => comments.filter((c) => c.parent_id === id);

  return (
    <div className="border-t border-neutral-100 dark:border-neutral-800 pt-3 space-y-3">
      {loading && <p className="text-sm text-neutral-400">Loading comments…</p>}
      {!loading && topLevel.length === 0 && (
        <p className="text-sm text-neutral-400">No comments yet. Be the first!</p>
      )}

      {topLevel.map((c) => (
        <div key={c.id} className="space-y-2">
          <CommentRow
            comment={c}
            liked={likedIds.has(c.id)}
            onLike={toggleLike}
            onDelete={removeComment}
            onReply={() => setReplyTo(c)}
          />
          {repliesOf(c.id).map((r) => (
            <div key={r.id} className="ml-9">
              <CommentRow
                comment={r}
                liked={likedIds.has(r.id)}
                onLike={toggleLike}
                onDelete={removeComment}
                onReply={() => setReplyTo(r)}
              />
            </div>
          ))}
        </div>
      ))}

      {replyTo && (
        <p className="text-xs text-sky-600 dark:text-sky-400">
          Replying to {replyTo.profiles?.display_name || 'comment'} ·{' '}
          <button onClick={() => setReplyTo(null)} className="underline">cancel</button>
        </p>
      )}

      <form onSubmit={submit} className="flex items-center gap-2 pt-1">
        {profile && (
          <Avatar displayName={profile.display_name} avatarUrl={profile.avatar_url} size={32} />
        )}
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={replyTo ? 'Write a reply…' : 'Write a comment…'}
          className="flex-1 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-full px-4 py-2 text-sm text-neutral-900 dark:text-neutral-100 placeholder-neutral-400 focus:outline-none focus:border-sky-400"
        />
        <button
          type="submit"
          disabled={!text.trim() || sending}
          className="p-2.5 rounded-full bg-sky-500 text-white disabled:opacity-40 hover:bg-sky-400 transition-colors"
        >
          {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
        </button>
      </form>
    </div>
  );
}

function CommentRow({
  comment,
  liked,
  onLike,
  onDelete,
  onReply,
}: {
  comment: Comment;
  liked: boolean;
  onLike: (c: Comment) => void;
  onDelete: (id: string) => void;
  onReply: (c: Comment) => void;
}) {
  const isMine = comment.user_id === useAuth().session?.user.id;
  return (
    <div className="flex items-start gap-2.5">
      <Avatar
        displayName={comment.profiles?.display_name || '?'}
        avatarUrl={comment.profiles?.avatar_url || ''}
        size={32}
      />
      <div className="flex-1 min-w-0">
        <p className="text-sm">
          <span className="font-semibold text-neutral-900 dark:text-neutral-100">
            {comment.profiles?.display_name || 'Someone'}
          </span>{' '}
          <span className="text-neutral-500 text-xs">@{comment.profiles?.username ?? 'unknown'}</span>
        </p>
        <p className="text-sm text-neutral-700 dark:text-neutral-300 whitespace-pre-wrap">{comment.content}</p>
        <div className="flex items-center gap-3 mt-0.5">
          <button
            onClick={() => onLike(comment)}
            className={`flex items-center gap-1 text-xs ${liked ? 'text-rose-500' : 'text-neutral-400 hover:text-rose-500'}`}
          >
            <Heart className={`w-3 h-3 ${liked ? 'fill-rose-500' : ''}`} />
            {countOf(comment.comment_likes) > 0 && countOf(comment.comment_likes)}
          </button>
          <button onClick={() => onReply(comment)} className="text-xs text-neutral-400 hover:text-sky-500">
            Reply
          </button>
          {isMine && (
            <button
              onClick={() => onDelete(comment.id)}
              className="flex items-center gap-1 text-xs text-neutral-400 hover:text-rose-500"
            >
              <Trash2 className="w-3 h-3" /> Delete
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
