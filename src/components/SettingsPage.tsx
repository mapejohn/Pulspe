import { useEffect, useState } from 'react';
import { Loader2, Lock, Bell, Link2, LogOut, ShieldCheck, Moon, Gauge, Trash2, Eye, MessageSquare, AtSign, KeyRound, UserX, Video, Info, FileText, Flag } from 'lucide-react';
import Avatar from './Avatar';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { usePrefs, Prefs, cacheUsage, clearCachedMedia } from '@/lib/prefs';

function Toggle({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  description: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div>
        <p className="text-sm font-medium text-neutral-900">{label}</p>
        <p className="text-xs text-neutral-500">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
          checked ? 'bg-sky-500' : 'bg-neutral-300'
        }`}
      >
        <span
          className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${
            checked ? 'translate-x-5' : ''
          }`}
        />
      </button>
    </div>
  );
}

function Section({
  icon: Icon,
  title,
  children,
}: {
  icon: typeof Lock;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 p-5">
      <div className="flex items-center gap-2 mb-2">
        <Icon className="w-4 h-4 text-sky-600 dark:text-sky-400" />
        <h3 className="font-semibold text-neutral-900 dark:text-neutral-100">{title}</h3>
      </div>
      <div className="divide-y divide-neutral-100">{children}</div>
    </div>
  );
}

const THEMES: { id: Prefs['theme']; label: string }[] = [
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
  { id: 'system', label: 'System' },
];

const DM_OPTIONS: { id: 'everyone' | 'following' | 'nobody'; label: string; desc: string }[] = [
  { id: 'everyone', label: 'Everyone', desc: 'Anyone can message you' },
  { id: 'following', label: 'People you follow', desc: 'Only accounts you follow' },
  { id: 'nobody', label: 'Nobody', desc: 'Turn off direct messages' },
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function SettingsPage({ onSignOut }: { onSignOut: () => void }) {
  const { session, profile } = useAuth();
  const { prefs, setPrefs } = usePrefs();
  const [isPrivate, setIsPrivate] = useState(false);
  const [showOnline, setShowOnline] = useState(true);
  const [dmPermissions, setDmPermissions] = useState<'everyone' | 'following' | 'nobody'>('everyone');
  const [notifyLikes, setNotifyLikes] = useState(true);
  const [notifyComments, setNotifyComments] = useState(true);
  const [notifyFollows, setNotifyFollows] = useState(true);
  const [website, setWebsite] = useState('');
  const [commentPermissions, setCommentPermissions] = useState<'everyone' | 'following' | 'nobody'>('everyone');
  const [username, setUsername] = useState('');
  const [usernameError, setUsernameError] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordMsg, setPasswordMsg] = useState('');
  const [blocked, setBlocked] = useState<{ blocked_id: string; profiles?: { username: string; display_name: string } | null }[]>([]);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [usage, setUsage] = useState(0);

  useEffect(() => {
    if (!profile) return;
    setIsPrivate(profile.is_private);
    setShowOnline(profile.show_online_status);
    setDmPermissions(profile.dm_permissions);
    setNotifyLikes(profile.notify_likes);
    setNotifyComments(profile.notify_comments);
    setNotifyFollows(profile.notify_follows);
    setWebsite(profile.website || '');
    setCommentPermissions(profile.comment_permissions);
    setUsername(profile.username);
  }, [profile]);

  useEffect(() => {
    setUsage(cacheUsage());
  }, []);

  useEffect(() => {
    if (!session) return;
    (async () => {
      const { data } = await supabase
        .from('blocks')
        .select('blocked_id, profiles!blocks_blocked_id_fkey(username, display_name)')
        .eq('blocker_id', session.user.id);
      if (data) setBlocked(data as never);
    })();
  }, [session]);

  async function changeUsername() {
    const clean = username.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
    if (clean.length < 3) {
      setUsernameError('Usernames need at least 3 letters, numbers, or underscores.');
      return;
    }
    setUsernameError('');
    const { error } = await save({ username: clean });
    if (error?.code === '23505') {
      setUsernameError('That username is taken. Try another.');
    } else if (error) {
      setUsernameError('Could not change the username. Try again.');
    } else {
      setUsername(clean);
    }
  }

  async function changePassword() {
    setPasswordMsg('');
    if (newPassword.length < 6) {
      setPasswordMsg('New password needs at least 6 characters.');
      return;
    }
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: session!.user.email!,
      password: currentPassword,
    });
    if (signInError) {
      setPasswordMsg('Your current password is not correct.');
      return;
    }
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setPasswordMsg(error ? 'Could not update the password. Try again.' : 'Password updated.');
    if (!error) {
      setCurrentPassword('');
      setNewPassword('');
    }
  }

  async function unblock(blockedId: string) {
    await supabase.from('blocks').delete().eq('blocker_id', session!.user.id).eq('blocked_id', blockedId);
    setBlocked((b) => b.filter((x) => x.blocked_id !== blockedId));
  }

  async function toggleAutoplay(v: boolean) {
    setPrefs({ ...prefs, dataSaver: prefs.dataSaver });
    await save({ autoplay_videos: v });
  }

  async function save(patch: Record<string, unknown>): Promise<{ error: { code?: string; message: string } | null }> {
    if (!session) return { error: { message: 'no session' } };
    setSaving(true);
    setSaved(false);
    const { error } = await supabase.from('profiles').update(patch).eq('id', session.user.id);
    if (!error) {
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    }
    setSaving(false);
    return { error: error ? { code: (error as { code?: string }).code, message: error.message } : null };
  }

  if (!profile) return null;

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 p-5 flex items-center gap-3">
        <Avatar displayName={profile.display_name} avatarUrl={profile.avatar_url} size={48} />
        <div className="min-w-0">
          <p className="font-semibold text-neutral-900 dark:text-neutral-100 truncate">{profile.display_name || profile.username}</p>
          <p className="text-sm text-neutral-500">
            @{profile.username}
            {profile.is_private && (
              <span className="ml-2 inline-flex items-center gap-1 text-xs text-amber-600">
                <Lock className="w-3 h-3" /> Private
              </span>
            )}
          </p>
        </div>
        {saving && <Loader2 className="w-4 h-4 animate-spin text-sky-500 ml-auto" />}
        {saved && !saving && (
          <span className="ml-auto text-xs font-medium text-emerald-600 flex items-center gap-1">
            <ShieldCheck className="w-4 h-4" /> Saved
          </span>
        )}
      </div>

      <Section icon={Eye} title="Appearance & performance">
        <div className="py-3">
          <p className="text-sm font-medium text-neutral-900 mb-2 flex items-center gap-2">
            <Moon className="w-3.5 h-3.5 text-neutral-400" /> Theme
          </p>
          <div className="flex rounded-xl bg-neutral-100 p-1">
            {THEMES.map((t) => (
              <button
                key={t.id}
                onClick={() => setPrefs({ ...prefs, theme: t.id })}
                className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors ${
                  prefs.theme === t.id ? 'bg-white text-sky-600 shadow-sm' : 'text-neutral-500'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
        <Toggle
          checked={prefs.dataSaver}
          onChange={(v) => setPrefs({ ...prefs, dataSaver: v })}
          label="Data saver"
          description="Lower-quality images and less data on slow connections."
        />
        <AutoplayToggle
          value={profile.autoplay_videos}
          onChange={(v) => void toggleAutoplay(v)}
        />
        <div className="py-3 flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-neutral-900">Cached data</p>
            <p className="text-xs text-neutral-500">{formatBytes(usage)} stored for offline viewing.</p>
          </div>
          <button
            onClick={() => {
              clearCachedMedia();
              setUsage(0);
            }}
            className="flex items-center gap-1.5 text-sm font-medium text-rose-500 hover:bg-rose-50 px-3 py-2 rounded-xl transition-colors shrink-0"
          >
            <Trash2 className="w-4 h-4" /> Clear
          </button>
        </div>
      </Section>

      <Section icon={AtSign} title="Account">
        <div className="py-3 space-y-2">
          <label className="block text-sm font-medium text-neutral-700">Username</label>
          <div className="flex gap-2">
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="flex-1 bg-neutral-100 border border-neutral-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-sky-400"
            />
            <button
              type="button"
              onClick={changeUsername}
              className="bg-sky-500 hover:bg-sky-400 text-white text-sm font-semibold px-4 rounded-xl transition-colors"
            >
              Save
            </button>
          </div>
          {usernameError && <p className="text-xs text-rose-500">{usernameError}</p>}
          <p className="text-xs text-neutral-500">
            Name, bio, photo, and website are edited from your Profile page.
          </p>
        </div>
        <div className="py-3 space-y-2">
          <label className="block text-sm font-medium text-neutral-700 flex items-center gap-2">
            <KeyRound className="w-3.5 h-3.5 text-neutral-400" /> Change password
          </label>
          <input
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder="Current password"
            className="w-full bg-neutral-100 border border-neutral-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-sky-400"
          />
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="New password (6+ characters)"
            className="w-full bg-neutral-100 border border-neutral-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-sky-400"
          />
          {passwordMsg && <p className="text-xs text-neutral-600">{passwordMsg}</p>}
          <button
            type="button"
            onClick={changePassword}
            className="text-sm font-medium text-sky-600 hover:underline"
          >
            Update password
          </button>
        </div>
        <div className="py-3">
          <button
            type="button"
            onClick={async () => {
              await supabase.auth.signOut({ scope: 'global' });
            }}
            className="flex items-center gap-2 text-sm font-medium text-neutral-700 hover:text-rose-500 transition-colors"
          >
            <LogOut className="w-4 h-4" /> Log out from all devices
          </button>
          <p className="text-xs text-neutral-500 mt-1">Signs out every phone and computer signed into this account.</p>
        </div>
      </Section>

      <Section icon={Lock} title="Privacy">
        <Toggle
          checked={isPrivate}
          onChange={(v) => {
            setIsPrivate(v);
            void save({ is_private: v });
          }}
          label="Private account"
          description="Only people who follow you can see your posts."
        />
        <Toggle
          checked={showOnline}
          onChange={(v) => {
            setShowOnline(v);
            void save({ show_online_status: v });
          }}
          label="Activity status"
          description="Show others when you're active."
        />
        <div className="py-3">
          <p className="text-sm font-medium text-neutral-900 mb-2 flex items-center gap-2">
            <MessageSquare className="w-3.5 h-3.5 text-neutral-400" /> Who can message me
          </p>
          <div className="space-y-2">
            {DM_OPTIONS.map((o) => (
              <button
                key={o.id}
                onClick={() => {
                  setDmPermissions(o.id);
                  void save({ dm_permissions: o.id });
                }}
                className={`w-full text-left px-4 py-2.5 rounded-xl border transition-colors ${
                  dmPermissions === o.id
                    ? 'border-sky-400 bg-sky-50'
                    : 'border-neutral-200 hover:bg-neutral-50'
                }`}
              >
                <p className="text-sm font-medium text-neutral-900">{o.label}</p>
                <p className="text-xs text-neutral-500">{o.desc}</p>
              </button>
            ))}
          </div>
        </div>
        <div className="py-3">
          <p className="text-sm font-medium text-neutral-900 mb-2 flex items-center gap-2">
            <MessageSquare className="w-3.5 h-3.5 text-neutral-400" /> Who can comment on my posts
          </p>
          <div className="space-y-2">
            {DM_OPTIONS.map((o) => (
              <button
                key={o.id}
                onClick={() => {
                  setCommentPermissions(o.id);
                  void save({ comment_permissions: o.id });
                }}
                className={`w-full text-left px-4 py-2.5 rounded-xl border transition-colors ${
                  commentPermissions === o.id
                    ? 'border-sky-400 bg-sky-50'
                    : 'border-neutral-200 hover:bg-neutral-50'
                }`}
              >
                <p className="text-sm font-medium text-neutral-900">{o.label}</p>
                <p className="text-xs text-neutral-500">{o.desc}</p>
              </button>
            ))}
          </div>
        </div>
        <div className="py-3">
          <p className="text-sm font-medium text-neutral-900 mb-2 flex items-center gap-2">
            <UserX className="w-3.5 h-3.5 text-neutral-400" /> Blocked users ({blocked.length})
          </p>
          {blocked.length === 0 ? (
            <p className="text-xs text-neutral-500">You haven't blocked anyone. Block someone from the flag menu on their profile area or post.</p>
          ) : (
            <div className="space-y-2">
              {blocked.map((b) => (
                <div key={b.blocked_id} className="flex items-center justify-between bg-neutral-50 rounded-xl px-3 py-2">
                  <span className="text-sm text-neutral-700">@{b.profiles?.username ?? 'unknown'}</span>
                  <button
                    onClick={() => void unblock(b.blocked_id)}
                    className="text-xs font-medium text-sky-600 hover:underline"
                  >
                    Unblock
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </Section>

      <Section icon={Bell} title="Notifications">
        <Toggle
          checked={notifyLikes}
          onChange={(v) => {
            setNotifyLikes(v);
            void save({ notify_likes: v });
          }}
          label="Likes"
          description="When someone likes your post."
        />
        <Toggle
          checked={notifyComments}
          onChange={(v) => {
            setNotifyComments(v);
            void save({ notify_comments: v });
          }}
          label="Comments"
          description="When someone comments on your post."
        />
        <Toggle
          checked={notifyFollows}
          onChange={(v) => {
            setNotifyFollows(v);
            void save({ notify_follows: v });
          }}
          label="New followers"
          description="When someone follows you."
        />
      </Section>

      <Section icon={Link2} title="Website">
        <div className="py-3 space-y-2">
          <input
            type="url"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
            onBlur={() => {
              if (website !== (profile.website || '')) void save({ website });
            }}
            placeholder="https://your-website.com"
            className="w-full bg-neutral-100 border border-neutral-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-sky-400"
          />
          <p className="text-xs text-neutral-500">Shown on your profile so people can find you across the web.</p>
        </div>
      </Section>

      <Section icon={Info} title="Support">
        <SupportRow icon={Flag} label="Report a problem" hint="Opens a report to the Pulse team" />
        <SupportRow icon={FileText} label="Terms of Service" hint="pulse.app/terms" />
        <SupportRow icon={FileText} label="Privacy Policy" hint="pulse.app/privacy" />
        <SupportRow icon={Info} label="About Pulse" hint="Version 2.0 — connecting people worldwide" />
      </Section>

      <button
        onClick={onSignOut}
        className="w-full flex items-center justify-center gap-2 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-rose-500 font-semibold py-3 rounded-2xl hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors"
      >
        <LogOut className="w-4 h-4" /> Log out
      </button>

      <p className="text-center text-xs text-neutral-400 flex items-center justify-center gap-1">
        <Gauge className="w-3 h-3" /> Pulse · connecting people all over the world
      </p>
    </div>
  );
}

function AutoplayToggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Toggle
      checked={value}
      onChange={onChange}
      label="Autoplay videos"
      description="Play reels automatically as you scroll."
    />
  );
}

function SupportRow({ icon: Icon, label, hint }: { icon: typeof Flag; label: string; hint: string }) {
  return (
    <div className="flex items-center gap-3 py-3">
      <Icon className="w-4 h-4 text-neutral-400" />
      <div>
        <p className="text-sm font-medium text-neutral-900">{label}</p>
        <p className="text-xs text-neutral-500">{hint}</p>
      </div>
    </div>
  );
}
