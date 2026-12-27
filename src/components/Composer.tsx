import { useState } from 'react';
import { ImagePlus, Loader2, X, MapPin, Users, SlidersHorizontal } from 'lucide-react';
import Avatar from './Avatar';
import { useAuth } from '@/lib/auth';
import { supabase, Post } from '@/lib/supabase';
import { compressImage } from '@/lib/media';

const MAX_FILE_BYTES = 5 * 1024 * 1024;

export const PHOTO_FILTERS: { name: string; css: string }[] = [
  { name: 'None', css: 'none' },
  { name: 'Vivid', css: 'saturate(1.5) contrast(1.1)' },
  { name: 'Mono', css: 'grayscale(1)' },
  { name: 'Sepia', css: 'sepia(0.7)' },
  { name: 'Cool', css: 'hue-rotate(15deg) saturate(1.2)' },
  { name: 'Warm', css: 'sepia(0.35) saturate(1.3) brightness(1.05)' },
  { name: 'Faded', css: 'contrast(0.85) brightness(1.1) saturate(0.8)' },
  { name: 'Drama', css: 'contrast(1.4) brightness(0.95)' },
  { name: 'Dream', css: 'blur(1px) brightness(1.1) saturate(1.2)' },
  { name: 'Noir', css: 'grayscale(1) contrast(1.5) brightness(0.9)' },
  { name: 'Sunset', css: 'hue-rotate(-15deg) saturate(1.4) contrast(1.05)' },
  { name: 'Mint', css: 'hue-rotate(60deg) saturate(0.9) brightness(1.05)' },
];

type Audience = 'everyone' | 'followers' | 'only_me';

const AUDIENCE_LABELS: { id: Audience; label: string }[] = [
  { id: 'everyone', label: 'Everyone' },
  { id: 'followers', label: 'Followers only' },
  { id: 'only_me', label: 'Only me' },
];

export default function Composer({
  onPost,
  onClose,
}: {
  onPost: (post: Post) => void;
  onClose?: () => void;
}) {
  const { session, profile } = useAuth();
  const [content, setContent] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [filterCss, setFilterCss] = useState('none');
  const [location, setLocation] = useState('');
  const [audience, setAudience] = useState<Audience>('everyone');
  const [showExtras, setShowExtras] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState('');

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    if (file.size > MAX_FILE_BYTES) {
      setError('Image must be smaller than 5 MB.');
      return;
    }
    setUploading(true);
    const compressed = await compressImage(file);
    const ext = compressed.type === 'image/webp' ? 'webp' : (file.name.split('.').pop()?.toLowerCase() || 'jpg');
    const path = `${session!.user.id}/${Date.now()}.${ext}`;
    const { error: uploadError } = await supabase.storage
      .from('post-images')
      .upload(path, compressed, { upsert: false, contentType: compressed.type });
    if (uploadError) {
      setError(uploadError.message.includes('storage')
        ? 'Image upload failed — check your connection and try again.'
        : 'Image upload failed. Please try a different photo.');
    } else {
      const { data } = supabase.storage.from('post-images').getPublicUrl(path);
      setImageUrl(data.publicUrl);
    }
    setUploading(false);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!session || posting) return;
    if (!content.trim() && !imageUrl) {
      setError('Write something or add a photo first.');
      return;
    }
    setPosting(true);
    setError('');

    // Apply the chosen CSS filter onto the image itself so every viewer sees it.
    let finalUrl = imageUrl;
    if (imageUrl && filterCss !== 'none') {
      try {
        const blob = await applyFilterToImage(imageUrl, filterCss);
        if (blob) {
          const path = `${session.user.id}/${Date.now()}-f.webp`;
          const { error: upErr } = await supabase.storage
            .from('post-images')
            .upload(path, blob, { upsert: false, contentType: 'image/webp' });
          if (!upErr) {
            const { data } = supabase.storage.from('post-images').getPublicUrl(path);
            finalUrl = data.publicUrl;
          }
        }
      } catch {
        // fall back to unfiltered image rather than failing the post
      }
    }

    const { data, error: insertError } = await supabase
      .from('posts')
      .insert({
        content: content.trim(),
        image_url: finalUrl,
        location: location.trim(),
        audience,
        user_id: session.user.id,
      })
      .select('*, profiles(id, username, display_name, avatar_url), likes(count), comments(count)')
      .single();

    if (insertError) {
      const msg = insertError.message || '';
      setError(
        msg.includes('row-level security')
          ? 'Your session expired — please sign in again and try posting once more.'
          : `Could not publish your post (${msg.slice(0, 80)}). Please try again.`
      );
      setPosting(false);
      return;
    }
    if (data) {
      onPost(data as Post);
      setContent('');
      setImageUrl('');
      setFilterCss('none');
      setLocation('');
      setAudience('everyone');
      setShowExtras(false);
    }
    setPosting(false);
  }

  return (
    <form
      onSubmit={submit}
      className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 p-4 sm:p-5 space-y-3"
    >
      <div className="flex items-start gap-3">
        {profile && (
          <Avatar displayName={profile.display_name} avatarUrl={profile.avatar_url} size={44} />
        )}
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="What's happening? Use #hashtags to join trends"
          rows={3}
          className="flex-1 resize-none text-neutral-800 dark:text-neutral-100 placeholder-neutral-400 dark:placeholder-neutral-500 focus:outline-none text-base pt-2.5 bg-transparent"
        />
        {onClose && (
          <button type="button" onClick={onClose} className="p-1.5 rounded-full text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800">
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {imageUrl && (
        <div className="relative">
          <img
            src={imageUrl}
            alt="Upload preview"
            style={{ filter: filterCss }}
            className="rounded-xl w-full max-h-72 object-cover"
          />
          <button
            type="button"
            onClick={() => { setImageUrl(''); setFilterCss('none'); }}
            className="absolute top-2 right-2 p-1.5 rounded-full bg-black/60 text-white hover:bg-black/80"
          >
            <X className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setShowExtras((v) => !v)}
            className="absolute bottom-2 left-2 flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-black/60 text-white text-xs font-medium"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" /> Filters
          </button>
          {showExtras && (
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-black/60 p-3 flex gap-2 overflow-x-auto">
              {PHOTO_FILTERS.map((f) => (
                <button
                  key={f.name}
                  type="button"
                  onClick={() => setFilterCss(f.css)}
                  className={`shrink-0 rounded-lg overflow-hidden border-2 ${
                    filterCss === f.css ? 'border-sky-400' : 'border-transparent'
                  }`}
                >
                  <img
                    src={imageUrl}
                    alt={f.name}
                    style={{ filter: f.css }}
                    className="w-14 h-14 object-cover"
                  />
                  <span className="block text-[10px] text-white text-center py-0.5">{f.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {error && (
        <p className="text-sm text-rose-500 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20 rounded-lg px-3 py-2">{error}</p>
      )}

      <div className="flex items-center justify-between border-t border-neutral-100 dark:border-neutral-800 pt-3">
        <div className="flex items-center gap-1">
          <label className="flex items-center gap-1.5 text-sm text-sky-600 dark:text-sky-400 font-medium cursor-pointer hover:text-sky-500 px-2 py-1.5 rounded-full hover:bg-sky-50 dark:hover:bg-sky-500/10 transition-colors">
            {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-4 h-4" />}
            Photo
            <input type="file" accept="image/*" capture="environment" className="hidden" onChange={handleFile} />
          </label>
          <div className="relative">
            <select
              value={audience}
              onChange={(e) => setAudience(e.target.value as Audience)}
              className="appearance-none flex items-center gap-1 text-sm text-neutral-600 dark:text-neutral-300 font-medium pl-2 pr-6 py-1.5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer bg-transparent"
              title="Who can see this post"
            >
              {AUDIENCE_LABELS.map((a) => (
                <option key={a.id} value={a.id}>{a.label}</option>
              ))}
            </select>
            <Users className="w-3.5 h-3.5 absolute left-0 top-1/2 -translate-y-1/2 pointer-events-none text-neutral-400" />
          </div>
          <div className="relative flex items-center">
            <MapPin className="w-3.5 h-3.5 absolute left-1 text-neutral-400 pointer-events-none" />
            <input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Location"
              className="w-24 text-sm bg-transparent text-neutral-600 dark:text-neutral-300 placeholder-neutral-400 pl-5 py-1.5 focus:outline-none"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={posting || uploading || (!content.trim() && !imageUrl)}
          className="bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-white font-semibold px-5 py-2 rounded-full text-sm transition-colors"
        >
          {posting ? 'Posting…' : 'Post'}
        </button>
      </div>
    </form>
  );
}

async function applyFilterToImage(url: string, cssFilter: string): Promise<Blob | null> {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('load'));
    img.src = url;
  });
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.filter = cssFilter;
  ctx.drawImage(img, 0, 0);
  return new Promise<Blob | null>((resolve) => canvas.toBlob((b) => resolve(b), 'image/webp', 0.85));
}
