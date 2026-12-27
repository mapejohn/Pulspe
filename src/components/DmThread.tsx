import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Send } from 'lucide-react';
import Avatar from './Avatar';
import { useAuth } from '@/lib/auth';
import { supabase, Profile } from '@/lib/supabase';

interface MessageRow {
  id: string;
  sender_id: string;
  body: string;
  created_at: string;
}

export default function DmThread({
  partner,
  onBack,
  onUnreadChange,
}: {
  partner: Profile;
  onBack: () => void;
  onUnreadChange: () => void;
}) {
  const { session } = useAuth();
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!session) return;
    (async () => {
      const { data, error: fetchError } = await supabase
        .from('messages')
        .select('id, sender_id, body, created_at')
        .or(
          `and(sender_id.eq.${session.user.id},recipient_id.eq.${partner.id}),and(sender_id.eq.${partner.id},recipient_id.eq.${session.user.id})`
        )
        .order('created_at', { ascending: true })
        .limit(100);
      if (fetchError) {
        setError('Could not load this conversation.');
      } else {
        setMessages((data as MessageRow[]) ?? []);
        await supabase
          .from('messages')
          .update({ read_at: new Date().toISOString() })
          .eq('recipient_id', session.user.id)
          .eq('sender_id', partner.id)
          .is('read_at', null);
        onUnreadChange();
      }
      setLoading(false);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partner.id, session?.user.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!session || !text.trim() || sending) return;
    setSending(true);
    const body = text.trim();
    setText('');
    const { data, error: sendError } = await supabase
      .from('messages')
      .insert({ sender_id: session.user.id, recipient_id: partner.id, body })
      .select('id, sender_id, body, created_at')
      .single();
    if (sendError || !data) {
      setError('Your message could not be sent. Check your connection and try again.');
      setText(body);
    } else {
      setError(null);
      setMessages((m) => [...m, data as MessageRow]);
    }
    setSending(false);
  }

  return (
    <div className="flex flex-col h-[calc(100vh-9rem)]">
      <div className="flex items-center gap-3 pb-3">
        <button onClick={onBack} className="p-2 rounded-full hover:bg-white text-neutral-600">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <Avatar displayName={partner.display_name || partner.username} avatarUrl={partner.avatar_url} size={36} />
        <div>
          <p className="font-semibold text-sm">{partner.display_name || partner.username}</p>
          <p className="text-xs text-neutral-500">@{partner.username}</p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto space-y-2 pb-4">
        {loading && <p className="text-sm text-neutral-400 text-center py-10">Loading…</p>}
        {!loading && messages.length === 0 && !error && (
          <p className="text-sm text-neutral-400 text-center py-10">
            Say hi to {partner.display_name || partner.username} — this conversation is private.
          </p>
        )}
        {messages.map((m) => {
          const mine = m.sender_id === session?.user.id;
          return (
            <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[75%] px-4 py-2.5 rounded-2xl text-sm ${
                  mine ? 'bg-sky-500 text-white rounded-br-md' : 'bg-white border border-neutral-200 text-neutral-800 rounded-bl-md'
                }`}
              >
                {m.body}
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {error && <p className="text-sm text-rose-500 px-1 pb-2">{error}</p>}

      <form onSubmit={send} className="flex items-center gap-2 pb-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Type a message…"
          className="flex-1 bg-white border border-neutral-200 rounded-full px-4 py-2.5 text-sm focus:outline-none focus:border-sky-400"
        />
        <button
          type="submit"
          disabled={!text.trim() || sending}
          className="p-3 rounded-full bg-sky-500 text-white disabled:opacity-40 hover:bg-sky-400 transition-colors"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
