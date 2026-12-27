import { useEffect, useRef, useState } from 'react';
import { Heart, Upload, X, Loader2, Play } from 'lucide-react';
import Avatar from './Avatar';
import { useAuth } from '@/lib/auth';
import { supabase, Reel, Profile } from '@/lib/supabase';

const MAX_VIDEO_BYTES = 50 * 1024 * 1024;

function countOf(field: Reel['reel_likes']): number {
  if (!field) return 0;
  return Array.isArray(field) ? field[0]?.count ?? 0 : field.count;
}

export default function ReelsPage({ forceUpload = false }: { forceUpload?: boolean }) {
  const { session, profile } = useAuth();
  const [reels, setReels] = useState<Reel[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [likedIds, setLikedIds] = useState<Set<string>>(new Set());
  const [showUpload, setShowUpload] = useState(forceUpload);
  const [muted, setMuted] = useState(true);

  const videoRefs = useRef<(HTMLVideoElement | null)[]>([]);

  useEffect(() => {
    (async () => {
      const [reelsRes, likesRes] = await Promise.all([
        supabase
          .from('reels')
          .select('*, profiles(id, username, display_name, avatar_url), reel_likes(count)')
          .order('created_at', { ascending: false })
          .limit(20),
        supabase.from('reel_likes').select('reel_id').eq('user_id', session!.user.id),
      ]);
      if (reelsRes.error) {
        setError('Could not load reels. Please refresh.');
      } else {
        setReels((reelsRes.data as Reel[]) ?? []);
      }
      if (likesRes.data) {
        setLikedIds(new Set(likesRes.data.map((l) => l.reel_id)));
      }
      setLoading(false);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const video = entry.target as HTMLVideoElement;
          if (entry.isIntersecting && entry.intersectionRatio > 0.6) {
            video.play().catch(() => {});
          } else {
            video.pause();
          }
        });
      },
      { threshold: [0, 0.6, 1] }
    );
    videoRefs.current.forEach((v) => v && observer.observe(v));
    return () => observer.disconnect();
  }, [reels]);

  async function toggleLike(reel: Reel) {
    if (!session) return;
    const isLiked = likedIds.has(reel.id);
    if (isLiked) {
      await supabase
        .from('reel_likes')
        .delete()
        .eq('reel_id', reel.id)
        .eq('user_id', session.user.id);
      setLikedIds((prev) => {
        const next = new Set(prev);
        next.delete(reel.id);
        return next;
      });
      setReels((rs) =>
        rs.map((r) =>
          r.id === reel.id
            ? { ...r, reel_likes: [{ count: Math.max(0, countOf(r.reel_likes) - 1) }] }
            : r
        )
      );
    } else {
      await supabase.from('reel_likes').insert({ reel_id: reel.id, user_id: session.user.id });
      setLikedIds((prev) => new Set(prev).add(reel.id));
      setReels((rs) =>
        rs.map((r) =>
          r.id === reel.id ? { ...r, reel_likes: [{ count: countOf(r.reel_likes) + 1 }] } : r
        )
      );
    }
  }

  if (!session) return null;

  return (
    <div className="space-y-4">
      <button
        onClick={() => setShowUpload(true)}
        className="w-full flex items-center justify-center gap-2 bg-sky-500 hover:bg-sky-400 text-white font-semibold py-3 rounded-2xl transition-colors"
      >
        <Upload className="w-4 h-4" /> Share a reel
      </button>

      {error && (
        <p className="text-sm text-rose-500 bg-rose-50 border border-rose-200 rounded-xl px-4 py-3">{error}</p>
      )}

      {loading && (
        <div className="flex justify-center py-20">
          <Loader2 className="w-6 h-6 animate-spin text-sky-500" />
        </div>
      )}

      {!loading && reels.length === 0 && !error && (
        <div className="bg-white rounded-2xl border border-neutral-200 p-10 text-center">
          <Play className="w-8 h-8 text-neutral-300 mx-auto mb-3" />
          <p className="text-neutral-500">No reels yet. Be the first to share one!</p>
        </div>
      )}

      <div className="space-y-6">
        {reels.map((reel, i) => {
          const author: Partial<Profile> = reel.profiles ?? {};
          return (
            <div
              key={reel.id}
              className="relative rounded-2xl overflow-hidden bg-neutral-950 aspect-[9/16] max-h-[70vh]"
            >
              <video
                ref={(el) => { videoRefs.current[i] = el; }}
                src={reel.video_url}
                loop
                muted={muted}
                playsInline
                className="absolute inset-0 w-full h-full object-cover"
                onClick={(e) => {
                  const v = e.currentTarget;
                  if (v.paused) v.play().catch(() => {});
                  else v.pause();
                }}
              />
              <button
                onClick={() => setMuted((m) => !m)}
                className="absolute top-3 right-3 px-3 py-1.5 rounded-full bg-black/50 text-white text-xs font-medium backdrop-blur"
              >
                {muted ? 'Sound on' : 'Mute'}
              </button>

              <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/80 to-transparent p-4 flex items-end justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar displayName={author.display_name || '?'} avatarUrl={author.avatar_url || ''} size={36} />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">
                      {author.display_name || 'Someone'}
                    </p>
                    {reel.caption && (
                      <p className="text-sm text-neutral-200 truncate">{reel.caption}</p>
                    )}
                  </div>
                </div>
                <button
                  onClick={() => toggleLike(reel)}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-full text-sm font-semibold backdrop-blur transition-colors ${
                    likedIds.has(reel.id) ? 'bg-rose-500 text-white' : 'bg-white/20 text-white hover:bg-white/30'
                  }`}
                >
                  <Heart className={`w-4 h-4 ${likedIds.has(reel.id) ? 'fill-white' : ''}`} />
                  {countOf(reel.reel_likes)}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {showUpload && profile && (
        <UploadReelModal
          onClose={() => setShowUpload(false)}
          onUploaded={(reel) => {
            setReels((rs) => [reel, ...rs]);
            setShowUpload(false);
          }}
        />
      )}
    </div>
  );
}

function UploadReelModal({
  onClose,
  onUploaded,
}: {
  onClose: () => void;
  onUploaded: (reel: Reel) => void;
}) {
  const { session } = useAuth();
  const [caption, setCaption] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState('');

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    if (!file.type.startsWith('video/')) {
      setError('Please choose a video file.');
      return;
    }
    if (file.size > MAX_VIDEO_BYTES) {
      setError('Video must be smaller than 50 MB.');
      return;
    }
    setUploading(true);
    const ext = file.name.split('.').pop()?.toLowerCase() || 'mp4';
    const path = `${session!.user.id}/${Date.now()}.${ext}`;
    const { error: uploadError } = await supabase.storage.from('reel-videos').upload(path, file);
    if (uploadError) {
      setError('Could not upload the video. Please try again.');
    } else {
      const { data } = supabase.storage.from('reel-videos').getPublicUrl(path);
      setVideoUrl(data.publicUrl);
    }
    setUploading(false);
  }

  async function publish() {
    if (!videoUrl) return;
    setPublishing(true);
    const { data, error: insertError } = await supabase
      .from('reels')
      .insert({ video_url: videoUrl, caption: caption.trim(), user_id: session!.user.id })
      .select('*, profiles(id, username, display_name, avatar_url), reel_likes(count)')
      .single();
    if (insertError || !data) {
      setError('Could not publish your reel. Please try again.');
    } else {
      onUploaded(data as Reel);
    }
    setPublishing(false);
  }

  return (
    <div className="fixed inset-0 z-20 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-sm p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-neutral-900">New reel</h3>
          <button onClick={onClose} className="p-1.5 rounded-full hover:bg-neutral-100 text-neutral-500">
            <X className="w-4 h-4" />
          </button>
        </div>

        {videoUrl ? (
          <video src={videoUrl} controls className="rounded-xl w-full aspect-[9/16] object-cover bg-neutral-950" />
        ) : (
          <label className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-neutral-300 rounded-xl py-10 cursor-pointer hover:border-sky-400 transition-colors">
            {uploading ? (
              <Loader2 className="w-6 h-6 animate-spin text-sky-500" />
            ) : (
              <Upload className="w-6 h-6 text-neutral-400" />
            )}
            <span className="text-sm text-neutral-500">
              {uploading ? 'Uploading…' : 'Choose a vertical video'}
            </span>
            <span className="text-xs text-neutral-400">Up to 50 MB</span>
            <input type="file" accept="video/*" className="hidden" onChange={handleFile} />
          </label>
        )}

        <input
          type="text"
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          placeholder="Add a caption…"
          className="w-full bg-neutral-100 border border-neutral-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-sky-400"
        />

        {error && <p className="text-sm text-rose-500">{error}</p>}

        <button
          onClick={publish}
          disabled={!videoUrl || publishing}
          className="w-full bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-white font-semibold py-2.5 rounded-xl transition-colors"
        >
          {publishing ? 'Publishing…' : 'Publish reel'}
        </button>
      </div>
    </div>
  );
}
