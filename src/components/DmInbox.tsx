import { useEffect, useState } from 'react';
import { Search, MessageSquare, ArrowLeft, Send } from 'lucide-react';
import Avatar from './Avatar';
import { useAuth } from '@/lib/auth';
import { supabase, Profile } from '@/lib/supabase';

interface Conversation {
  partner: Profile;
  lastBody: string;
  lastAt: string;
  unread: number;
}

interface DmInboxProps {
  onBack: () => void;
  onOpenThread: (partner: Profile) => void;
}

export default function DmInbox({ onBack, onOpenThread }: DmInboxProps) {
  const { session } = useAuth();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Profile[]>([]);

  useEffect(() => {
    if (!session) return;
    (async () => {
      const { data, error: msgError } = await supabase
        .from('messages')
        .select('sender_id, recipient_id, body, created_at, read_at')
        .or(`sender_id.eq.${session.user.id},recipient_id.eq.${session.user.id}`)
        .order('created_at', { ascending: false })
        .limit(200);
      if (msgError) {
        setError('Could not load your messages.');
        setLoading(false);
        return;
      }
      const partnerIds = new Set<string>();
      const latest = new Map<string, { body: string; at: string; unread: number }>();
      for (const m of data ?? []) {
        const partner = m.sender_id === session.user.id ? m.recipient_id : m.sender_id;
        if (!latest.has(partner)) latest.set(partner, { body: m.body, at: m.created_at, unread: 0 });
        if (m.recipient_id === session.user.id && !m.read_at) {
          const cur = latest.get(partner)!;
          cur.unread += 1;
        }
        partnerIds.add(partner);
      }
      if (partnerIds.size === 0) {
        setConversations([]);
        setLoading(false);
        return;
      }
      const { data: profiles } = await supabase
        .from('profiles')
        .select('*')
        .in('id', Array.from(partnerIds));
      const list: Conversation[] = (profiles ?? []).map((p) => ({
        partner: p,
        lastBody: latest.get(p.id)!.body,
        lastAt: latest.get(p.id)!.at,
        unread: latest.get(p.id)!.unread,
      }));
      list.sort((a, b) => (a.lastAt < b.lastAt ? 1 : -1));
      setConversations(list);
      setLoading(false);
    })();
  }, [session]);

  useEffect(() => {
    if (!query.trim()) {
      setSearchResults([]);
      return;
    }
    (async () => {
      const { data } = await supabase
        .from('profiles')
        .select('*')
        .or(`username.ilike.%${query.trim()}%,display_name.ilike.%${query.trim()}%`)
        .neq('id', session!.user.id)
        .limit(8);
      setSearchResults((data as Profile[]) ?? []);
    })();
  }, [query, session]);

  async function startThread(partner: Profile) {
    setQuery('');
    setSearchResults([]);
    onOpenThread(partner);
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <button onClick={onBack} className="p-2 rounded-full hover:bg-white text-neutral-600">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h2 className="text-lg font-bold">Messages</h2>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-neutral-400 absolute left-4 top-1/2 -translate-y-1/2" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Start a new conversation…"
          className="w-full bg-white border border-neutral-200 rounded-2xl pl-11 pr-4 py-3 text-sm focus:outline-none focus:border-sky-400"
        />
      </div>

      {searchResults.map((p) => (
        <button
          key={p.id}
          onClick={() => startThread(p)}
          className="w-full bg-white rounded-2xl border border-neutral-200 p-4 flex items-center gap-3 text-left hover:border-sky-300 transition-colors"
        >
          <Avatar displayName={p.display_name || p.username} avatarUrl={p.avatar_url} size={40} />
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-sm truncate">{p.display_name || p.username}</p>
            <p className="text-xs text-neutral-500 truncate">@{p.username}</p>
          </div>
          <Send className="w-4 h-4 text-sky-500" />
        </button>
      ))}

      {loading && <p className="text-sm text-neutral-400 text-center py-10">Loading messages…</p>}

      {!loading && error && (
        <div className="bg-white rounded-2xl border border-neutral-200 p-6 text-center">
          <p className="text-sm text-neutral-700">{error}</p>
        </div>
      )}

      {!loading && !error && conversations.length === 0 && !query.trim() && (
        <div className="bg-white rounded-2xl border border-neutral-200 p-10 text-center">
          <MessageSquare className="w-8 h-8 text-neutral-300 mx-auto mb-3" />
          <p className="text-neutral-500">No messages yet.</p>
          <p className="text-sm text-neutral-400 mt-1">
            Search for someone above to start a private conversation.
          </p>
        </div>
      )}

      {conversations.map((c) => (
        <button
          key={c.partner.id}
          onClick={() => onOpenThread(c.partner)}
          className="w-full bg-white rounded-2xl border border-neutral-200 p-4 flex items-center gap-3 text-left hover:border-neutral-300 transition-colors"
        >
          <Avatar displayName={c.partner.display_name || c.partner.username} avatarUrl={c.partner.avatar_url} size={44} />
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-sm truncate">{c.partner.display_name || c.partner.username}</p>
            <p className="text-sm text-neutral-500 truncate">{c.lastBody}</p>
          </div>
          {c.unread > 0 && (
            <span className="bg-sky-500 text-white text-xs font-bold rounded-full min-w-5 h-5 px-1.5 flex items-center justify-center">
              {c.unread}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
