import { useEffect, useState } from 'react';
import { Heart, MessageCircle, Trash2, Loader2, Pencil, Share2, Check, X, Bookmark, Flag, Send } from 'lucide-react';
import Avatar from './Avatar';
import CommentSection from './CommentSection';
import { useAuth } from '@/lib/auth';
import { supabase, Post as PostType, Profile } from '@/lib/supabase';

function timeAgo(dateStr: string): string {
  const seconds = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(dateStr).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function countOf(field: PostType['likes']): number {
  if (!field) return 0;
  return Array.isArray(field) ? field[0]?.count ?? 0 : field.count;
}

interface PostCardProps {
  post: PostType;
  onUpdate: (updated: PostType) => void;
  onDelete: (id: string) => void;
}

export default function PostCard({ post, onUpdate, onDelete }: PostCardProps) {
  const { session } = useAuth();
  const [liked, setLiked] = useState(false);
  const [likeCount, setLikeCount] = useState(countOf(post.likes));
  const [showComments, setShowComments] = useState(false);
  const [commentCount, setCommentCount] = useState(countOf(post.comments));
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState(post.content);
  const [shared, setShared] = useState(false);
  const [bookmarked, setBookmarked] = useState(false);
  const [bookmarkBusy, setBookmarkBusy] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reportSent, setReportSent] = useState(false);

  const author: Partial<Profile> = post.profiles ?? {};
  const isOwn = session?.user.id === post.user_id;

  async function checkLike() {
    if (!session) return;
    const { data } = await supabase
      .from('likes')
      .select('user_id')
      .eq('post_id', post.id)
      .eq('user_id', session.user.id)
      .maybeSingle();
    setLiked(!!data);
  }

  useEffect(() => {
    void checkLike();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [post.id, session?.user.id]);

  useEffect(() => {
    if (!session || isOwn) return;
    (async () => {
      const { data } = await supabase
        .from('bookmarks')
        .select('post_id')
        .eq('post_id', post.id)
        .eq('user_id', session.user.id)
        .maybeSingle();
      setBookmarked(!!data);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [post.id, session?.user.id]);

  async function toggleLike() {
    if (!session || busy) return;
    setBusy(true);
    const wasLiked = liked;
    setLiked(!wasLiked);
    setLikeCount((c) => c + (wasLiked ? -1 : 1));
    if (!wasLiked) {
      const { data: existing } = await supabase
        .from('likes')
        .select('post_id')
        .eq('post_id', post.id)
        .eq('user_id', session.user.id)
        .maybeSingle();
      if (!existing) {
        const { error } = await supabase
          .from('likes')
          .insert({ post_id: post.id, user_id: session.user.id });
        if (!error) {
          await supabase.from('notifications').insert({
            user_id: post.user_id,
            actor_id: session.user.id,
            type: 'like',
            post_id: post.id,
          });
        }
      }
    } else {
      await supabase.from('likes').delete().eq('post_id', post.id).eq('user_id', session.user.id);
    }
    setBusy(false);
  }

  async function removePost() {
    if (!isOwn || busy) return;
    const { error } = await supabase.from('posts').delete().eq('id', post.id);
    if (!error) onDelete(post.id);
  }

  async function saveEdit() {
    const text = editText.trim();
    if (!isOwn || !text || busy) return;
    setBusy(true);
    const { error } = await supabase
      .from('posts')
      .update({ content: text, edited_at: new Date().toISOString() })
      .eq('id', post.id);
    if (!error) {
      onUpdate({ ...post, content: text, edited_at: new Date().toISOString() });
      setEditing(false);
    }
    setBusy(false);
  }

  async function toggleBookmark() {
    if (!session || bookmarkBusy || isOwn) return;
    setBookmarkBusy(true);
    const next = !bookmarked;
    setBookmarked(next); // optimistic
    const { error } = next
      ? await supabase.from('bookmarks').insert({ post_id: post.id, user_id: session.user.id })
      : await supabase.from('bookmarks').delete().eq('post_id', post.id).eq('user_id', session.user.id);
    if (error) setBookmarked(!next); // rollback
    setBookmarkBusy(false);
  }

  async function submitReport() {
    if (!session || !reportReason) return;
    const { error } = await supabase.from('reports').insert({
      target_post_id: post.id,
      reason: reportReason,
    });
    if (!error) {
      setReportSent(true);
      setShowReport(false);
      setTimeout(() => setReportSent(false), 2500);
    }
  }

  async function sharePost() {
    const url = `${window.location.origin}`;
    const text = `Check out this post on Pulse: "${post.content.slice(0, 80)}"`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Pulse', text, url });
      } else {
        await navigator.clipboard.writeText(`${text} ${url}`);
        setShared(true);
        setTimeout(() => setShared(false), 2000);
      }
    } catch {
      // user dismissed the share sheet
    }
  }

  return (
      <article className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 p-4 sm:p-5 space-y-3 shadow-sm hover:shadow-md transition-shadow duration-200">
      <div className="flex items-start gap-3">
        <Avatar displayName={author.display_name || '?'} avatarUrl={author.avatar_url || ''} size={44} />
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-neutral-900 dark:text-neutral-100 truncate">{author.display_name || 'Someone'}</p>
          <p className="text-sm text-neutral-500">
            @{author.username ?? 'unknown'} · {timeAgo(post.created_at)}
          </p>
        </div>
        <div className="flex items-center gap-0.5">
          <button
            onClick={toggleBookmark}
            title={bookmarked ? 'Remove from saved' : 'Save post'}
            className={`p-2 rounded-full transition-colors ${
              bookmarked ? 'text-sky-600' : 'text-neutral-400 hover:text-sky-500 hover:bg-sky-50'
            }`}
          >
            <Bookmark className={`w-4 h-4 ${bookmarked ? 'fill-sky-600' : ''}`} />
          </button>
          <button
            onClick={sharePost}
            title="Share post"
            className="p-2 rounded-full text-neutral-400 hover:text-sky-500 hover:bg-sky-50 transition-colors"
          >
            {shared ? <Check className="w-4 h-4 text-emerald-500" /> : <Share2 className="w-4 h-4" />}
          </button>
          {!isOwn && (
            <button
              onClick={() => setShowReport(true)}
              title="Report post"
              className="p-2 rounded-full text-neutral-400 hover:text-rose-500 hover:bg-rose-50 transition-colors"
            >
              <Flag className="w-4 h-4" />
            </button>
          )}
          {isOwn && (
            <>
              <button
                onClick={() => {
                  setEditText(post.content);
                  setEditing((v) => !v);
                }}
                title="Edit post"
                className="p-2 rounded-full text-neutral-400 hover:text-sky-500 hover:bg-sky-50 transition-colors"
              >
                <Pencil className="w-4 h-4" />
              </button>
              <button
                onClick={removePost}
                title="Delete post"
                className="p-2 rounded-full text-neutral-400 hover:text-rose-500 hover:bg-rose-50 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </>
          )}
        </div>
      </div>

      {editing ? (
        <div className="space-y-2">
          <textarea
            value={editText}
            onChange={(e) => setEditText(e.target.value)}
            rows={3}
            className="w-full resize-none bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl px-4 py-2.5 text-sm text-neutral-900 dark:text-neutral-100 focus:outline-none focus:border-sky-400"
          />
          <div className="flex gap-2">
            <button
              onClick={saveEdit}
              disabled={!editText.trim() || busy}
              className="bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-white text-sm font-semibold px-4 py-1.5 rounded-full transition-colors"
            >
              Save
            </button>
            <button
              onClick={() => setEditing(false)}
              className="flex items-center gap-1 text-sm text-neutral-500 px-3 py-1.5 rounded-full hover:bg-neutral-100 transition-colors"
            >
              <X className="w-3.5 h-3.5" /> Cancel
            </button>
          </div>
        </div>
      ) : (
        <p className="text-neutral-800 dark:text-neutral-200 whitespace-pre-wrap leading-relaxed">{post.content}</p>
      )}

      {post.edited_at && !editing && (
        <p className="text-xs text-neutral-400 italic">Edited</p>
      )}

      {post.image_url && (
        <img
          src={post.image_url}
          alt="Post attachment"
          className="rounded-xl w-full max-h-96 object-cover"
          loading="lazy"
          decoding="async"
        />
      )}

      <div className="flex items-center gap-1 pt-1">
        <button
          onClick={toggleLike}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
            liked ? 'text-rose-500' : 'text-neutral-500 hover:text-rose-500 hover:bg-rose-50'
          }`}
        >
          <Heart className={`w-4.5 h-4.5 ${liked ? 'fill-rose-500' : ''}`} />
          {likeCount > 0 && likeCount}
        </button>
        <button
          onClick={() => setShowComments((s) => !s)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium text-neutral-500 hover:text-sky-600 hover:bg-sky-50 transition-colors"
        >
          <MessageCircle className="w-4.5 h-4.5" />
          {commentCount > 0 && commentCount}
        </button>
      </div>

      {showComments && (
        <CommentSection
          postId={post.id}
          onCountChange={setCommentCount}
        />
      )}

      {showReport && (
        <div className="fixed inset-0 z-20 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-neutral-900">Report this post</h3>
              <button onClick={() => setShowReport(false)} className="p-1.5 rounded-full hover:bg-neutral-100 text-neutral-500">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2">
              {['Spam or scam', 'Harassment or hate', 'Misinformation', 'Inappropriate content', 'Other'].map((r) => (
                <button
                  key={r}
                  onClick={() => setReportReason(r)}
                  className={`w-full text-left text-sm px-4 py-2.5 rounded-xl border transition-colors ${
                    reportReason === r
                      ? 'border-sky-400 bg-sky-50 text-sky-700 font-medium'
                      : 'border-neutral-200 hover:bg-neutral-50'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
            <button
              onClick={submitReport}
              disabled={!reportReason}
              className="w-full flex items-center justify-center gap-2 bg-rose-500 hover:bg-rose-400 disabled:opacity-40 text-white font-semibold py-2.5 rounded-xl transition-colors"
            >
              <Send className="w-4 h-4" /> Submit report
            </button>
            <p className="text-xs text-neutral-400">Reports are confidential and reviewed by moderation.</p>
          </div>
        </div>
      )}

      {reportSent && (
        <div className="fixed bottom-20 inset-x-0 z-30 flex justify-center pointer-events-none">
          <div className="bg-neutral-900 text-white text-sm px-4 py-2 rounded-full shadow-lg">
            Report sent. Thank you for keeping Pulse safe.
          </div>
        </div>
      )}
    </article>
  );
}
