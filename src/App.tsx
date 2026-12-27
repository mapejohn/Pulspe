import { useCallback, useEffect, useState } from 'react';
import {
  Heart,
  Home,
  Search,
  User as UserIcon,
  Clapperboard,
  Bell,
  MessageCircle,
  Plus,
  X,
  UserPlus,
} from 'lucide-react';
import { AuthProvider, useAuth } from '@/lib/auth';
import { PrefsProvider } from '@/lib/prefs';
import { supabase, Profile } from '@/lib/supabase';
import AuthScreen from '@/components/AuthScreen';
import Feed from '@/components/Feed';
import ReelsPage from '@/components/ReelsPage';
import ExplorePage from '@/components/ExplorePage';
import Composer from '@/components/Composer';
import ProfileView from '@/components/ProfileView';
import SettingsPage from '@/components/SettingsPage';
import SavedPage from '@/components/SavedPage';
import DmInbox from '@/components/DmInbox';
import DmThread from '@/components/DmThread';
import Avatar from '@/components/Avatar';

type Tab = 'feed' | 'explore' | 'reels' | 'profile' | 'settings';
type Overlay = null | 'notifications' | 'dms' | 'saved' | 'create';

export default function App() {
  return (
    <PrefsProvider>
      <AuthProvider>
        <Shell />
      </AuthProvider>
    </PrefsProvider>
  );
}

function Shell() {
  const { session, profile, loading } = useAuth();
  const [tab, setTab] = useState<Tab>('feed');
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [viewedProfileId, setViewedProfileId] = useState<string | null>(null);
  const [dmPartner, setDmPartner] = useState<Profile | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [unreadDms, setUnreadDms] = useState(0);
  const [createMode, setCreateMode] = useState<'post' | 'reel'>('post');

  useEffect(() => {
    if (!session) return;
    const channel = supabase
      .channel('badge-notifications')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${session.user.id}` },
        () => setUnreadNotifications((n) => n + 1)
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `recipient_id=eq.${session.user.id}` },
        () => setUnreadDms((n) => n + 1)
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [session]);

  const refreshBadges = useCallback(async () => {
    if (!session) return;
    const { count: notifCount } = await supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', session.user.id)
      .eq('read', false);
    setUnreadNotifications(notifCount ?? 0);
    const { count: dmCount } = await supabase
      .from('messages')
      .select('id', { count: 'exact', head: true })
      .eq('recipient_id', session.user.id)
      .is('read_at', null);
    setUnreadDms(dmCount ?? 0);
  }, [session]);

  useEffect(() => {
    if (session) void refreshBadges();
  }, [session, refreshBadges]);

  if (loading) {
    return (
      <div className="min-h-screen bg-neutral-100 flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-sky-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!session) return <AuthScreen />;

  async function signOut() {
    await supabase.auth.signOut();
    setTab('feed');
    setOverlay(null);
    setViewedProfileId(null);
  }

  function openProfile(id: string) {
    setViewedProfileId(id);
    setTab('profile');
    setOverlay(null);
  }

  const bottomNav: { id: Tab | 'create'; label: string; icon: typeof Home; center?: boolean }[] = [
    { id: 'feed', label: 'Feed', icon: Home },
    { id: 'explore', label: 'Explore', icon: Search },
    { id: 'create', label: 'Create', icon: Plus, center: true },
    { id: 'reels', label: 'Reels', icon: Clapperboard },
    { id: 'profile', label: 'Profile', icon: UserIcon },
  ];

  const activeProfileId = viewedProfileId ?? session.user.id;

  return (
    <div className="min-h-screen bg-gradient-to-b from-sky-50 via-neutral-100 to-neutral-100 text-neutral-900 dark:from-neutral-950 dark:via-neutral-900 dark:to-neutral-950 dark:text-neutral-100">
      <header className="sticky top-0 z-10 bg-white/80 dark:bg-neutral-900/80 backdrop-blur-md border-b border-neutral-200/80 dark:border-neutral-800">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center justify-between">
          <button
            onClick={() => { setTab('feed'); setViewedProfileId(null); setOverlay(null); }}
            className="flex items-center gap-2"
          >
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-400 to-blue-600 flex items-center justify-center">
              <Heart className="w-4 h-4 text-white fill-white" />
            </div>
            <span className="font-bold text-lg tracking-tight">Pulse</span>
          </button>

          <div className="flex items-center gap-1">
            <button
              onClick={() => { setOverlay('dms'); setDmPartner(null); setUnreadDms(0); }}
              title="Messages"
              className="relative p-2.5 rounded-full text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
            >
              <MessageCircle className="w-5 h-5" />
              {unreadDms > 0 && (
                <span className="absolute top-1 right-1 bg-rose-500 text-white text-[10px] font-bold rounded-full min-w-4 h-4 px-1 flex items-center justify-center">
                  {unreadDms > 9 ? '9+' : unreadDms}
                </span>
              )}
            </button>
            <button
              onClick={() => { setOverlay('notifications'); setUnreadNotifications(0); }}
              title="Notifications"
              className="relative p-2.5 rounded-full text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
            >
              <Bell className="w-5 h-5" />
              {unreadNotifications > 0 && (
                <span className="absolute top-1 right-1 bg-rose-500 text-white text-[10px] font-bold rounded-full min-w-4 h-4 px-1 flex items-center justify-center">
                  {unreadNotifications > 9 ? '9+' : unreadNotifications}
                </span>
              )}
            </button>
            {profile && (
              <button onClick={() => { setTab('profile'); setViewedProfileId(null); setOverlay(null); }} className="ml-1 rounded-full">
                <Avatar displayName={profile.display_name} avatarUrl={profile.avatar_url} size={32} />
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 py-5 pb-28">
        {overlay === 'notifications' ? (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <button onClick={() => setOverlay(null)} className="p-2 rounded-full hover:bg-white text-neutral-600">
                <Bell className="w-5 h-5" />
              </button>
              <h2 className="text-lg font-bold">Notifications</h2>
            </div>
            <NotificationsPanel onOpenProfile={openProfile} />
          </div>
        ) : overlay === 'dms' ? (
          dmPartner ? (
            <DmThread
              partner={dmPartner}
              onBack={() => setDmPartner(null)}
              onUnreadChange={refreshBadges}
            />
          ) : (
            <DmInbox onBack={() => setOverlay(null)} onOpenThread={(p) => setDmPartner(p)} />
          )
        ) : overlay === 'saved' ? (
          <SavedPage onBack={() => setOverlay(null)} />
        ) : overlay === 'create' ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">Create</h2>
              <button onClick={() => setOverlay(null)} className="p-2 rounded-full hover:bg-white text-neutral-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex rounded-xl bg-white border border-neutral-200 p-1">
              {([['post', 'Post'], ['reel', 'Reel']] as const).map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => setCreateMode(id)}
                  className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors ${
                    createMode === id ? 'bg-sky-500 text-white' : 'text-neutral-500 hover:text-neutral-800'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {createMode === 'post' ? (
              <Composer onPost={() => setOverlay(null)} />
            ) : (
              <ReelsPage forceUpload />
            )}
          </div>
        ) : tab === 'feed' ? (
          <Feed />
        ) : tab === 'explore' ? (
          <ExplorePage onOpenProfile={openProfile} />
        ) : tab === 'reels' ? (
          <ReelsPage />
        ) : tab === 'profile' ? (
          <ProfileView profileId={activeProfileId} onOpenSaved={() => setOverlay('saved')} />
        ) : (
          <SettingsPage onSignOut={signOut} />
        )}
      </main>

      <nav className="fixed bottom-0 inset-x-0 z-10 bg-white/90 dark:bg-neutral-900/90 backdrop-blur-md border-t border-neutral-200/80 dark:border-neutral-800 pb-[env(safe-area-inset-bottom)]">
        <div className="max-w-2xl mx-auto flex">
          {bottomNav.map(({ id, label, icon: Icon, center }) => {
            const active = tab === id && overlay === null;
            if (center) {
              return (
                <button
                  key={id}
                  onClick={() => { setCreateMode('post'); setOverlay('create'); }}
                  className="flex-1 flex flex-col items-center py-2"
                >
                  <span className="-mt-4 w-12 h-12 rounded-2xl bg-gradient-to-br from-sky-400 to-blue-600 text-white flex items-center justify-center shadow-lg shadow-sky-500/30 active:scale-95 transition-transform">
                    <Icon className="w-6 h-6" />
                  </span>
                </button>
              );
            }
            return (
              <button
                key={id}
                onClick={() => {
                  setTab(id as Tab);
                  setOverlay(null);
                  if (id === 'profile') setViewedProfileId(null);
                }}
                className={`flex-1 flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-medium transition-colors relative ${
                  active ? 'text-sky-600 dark:text-sky-400' : 'text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
                }`}
              >
                <span
                  className={`absolute top-0 w-8 h-0.5 rounded-full transition-opacity ${
                    active ? 'bg-sky-500 opacity-100' : 'opacity-100 opacity-0'
                  }`}
                />
                <Icon className="w-5 h-5" />
                {label}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

function NotificationsPanel({ onOpenProfile }: { onOpenProfile: (id: string) => void }) {
  const [notifications, setNotifications] = useState<
    {
      id: string;
      actor_id: string;
      type: 'like' | 'comment' | 'follow';
      read: boolean;
      created_at: string;
      actor?: Pick<Profile, 'id' | 'username' | 'display_name' | 'avatar_url'> | null;
      post?: { id: string; content: string } | null;
    }[]
  >([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const { data, error } = await supabase
        .from('notifications')
        .select(
          '*, actor:profiles!notifications_actor_id_fkey(id, username, display_name, avatar_url), post:posts(id, content)'
        )
        .order('created_at', { ascending: false })
        .limit(50);
      if (!error && data) {
        setNotifications(data as NotificationsRow[]);
        await supabase
          .from('notifications')
          .update({ read: true })
          .eq('read', false)
          .match({ user_id: (await supabase.auth.getSession()).data.session!.user.id });
      }
      setLoading(false);
    })();
  }, []);

  const icons = {
    like: <Heart className="w-4 h-4 text-rose-500 fill-rose-500" />,
    comment: <MessageCircle className="w-4 h-4 text-sky-500" />,
    follow: <UserPlus className="w-4 h-4 text-emerald-500" />,
  };
  const verb = {
    like: 'liked your post',
    comment: 'commented on your post',
    follow: 'started following you',
  };

  if (loading) return <p className="text-sm text-neutral-400 text-center py-10">Loading notifications…</p>;

  return (
    <div className="space-y-3">
      {notifications.length === 0 && (
        <div className="bg-white rounded-2xl border border-neutral-200 p-10 text-center">
          <p className="text-neutral-500">No notifications yet.</p>
        </div>
      )}
      {notifications.map((n) => (
        <button
          key={n.id}
          onClick={() => onOpenProfile(n.actor_id)}
          className={`w-full flex items-center gap-3 bg-white rounded-2xl border p-4 text-left transition-colors hover:border-neutral-300 ${
            n.read ? 'border-neutral-200' : 'border-sky-200 bg-sky-50/50'
          }`}
        >
          {icons[n.type]}
          <Avatar displayName={n.actor?.display_name || '?'} avatarUrl={n.actor?.avatar_url || ''} size={36} />
          <div className="flex-1 min-w-0">
            <p className="text-sm text-neutral-800">
              <span className="font-semibold">{n.actor?.display_name || 'Someone'}</span> {verb[n.type]}
              {n.post?.content && (
                <span className="text-neutral-500">
                  {' '}"{n.post.content.slice(0, 60)}{n.post.content.length > 60 ? '…' : ''}"
                </span>
              )}
            </p>
            <p className="text-xs text-neutral-400">
              {new Date(n.created_at).toLocaleString(undefined, {
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </p>
          </div>
        </button>
      ))}
    </div>
  );
}

type NotificationsRow = {
  id: string;
  actor_id: string;
  type: 'like' | 'comment' | 'follow';
  read: boolean;
  created_at: string;
  actor?: Pick<Profile, 'id' | 'username' | 'display_name' | 'avatar_url'> | null;
  post?: { id: string; content: string } | null;
};
