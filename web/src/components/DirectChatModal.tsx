import { useCallback, useEffect, useRef, useState } from 'react';
import { Send, X } from 'lucide-react';
import { apiRequest } from '../api';
import { AvatarDisplay } from './AvatarDisplay';
import { BadgeChip } from './badges/BadgeChip';

export interface ChatPeer {
  id: string;
  uid?: string;
  name: string;
  avatar_url?: string;
  vip_level?: number;
  user_level?: number;
  equipped_frame?: string;
  equipped_badge?: string;
}

interface DirectChatModalProps {
  peer: ChatPeer | null;
  currentUserId: string;
  onClose: () => void;
  onOpenProfile?: (peerId: string) => void;
  onToast?: (msg: string) => void;
}

interface DmRow {
  id: string;
  sender_id: string;
  receiver_id?: string;
  content: string;
  created_at: string;
}

export function DirectChatModal({ peer, currentUserId, onClose, onOpenProfile, onToast }: DirectChatModalProps) {
  const [messages, setMessages] = useState<DmRow[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);

  const loadThread = useCallback(async () => {
    if (!peer?.id) return;
    const res = await apiRequest<{ messages: DmRow[] }>(`/api/messages/dm/${peer.id}`);
    setMessages(res.messages || []);
  }, [peer?.id]);

  useEffect(() => {
    loadThread().catch(() => {});
  }, [loadThread]);

  useEffect(() => {
    if (!peer?.id) return;
    const onIncoming = (ev: Event) => {
      const detail = (ev as CustomEvent).detail;
      if (detail?.sender_id === peer.id || detail?.receiver_id === peer.id) {
        setMessages((prev) => (prev.some((m) => m.id === detail.id) ? prev : [...prev, detail]));
      }
    };
    window.addEventListener('auraparty-dm', onIncoming);
    return () => window.removeEventListener('auraparty-dm', onIncoming);
  }, [peer?.id]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  if (!peer) return null;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const content = text.trim();
    if (!content || sending) return;
    setSending(true);
    try {
      const res = await apiRequest<{ message: DmRow }>('/api/messages/dm', {
        method: 'POST',
        body: { receiverId: peer.id, content },
      });
      setMessages((prev) => [...prev, res.message]);
      setText('');
    } catch (err: any) {
      onToast?.(err.message || 'Could not send message');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="modal-backdrop bottom" style={{ zIndex: 120 }} onClick={onClose}>
      <div
        className="modal-sheet"
        style={{
          height: '76vh',
          display: 'flex',
          flexDirection: 'column',
          background: 'linear-gradient(180deg, #131836 0%, #090d1e 100%)',
          color: '#fff',
          borderTop: '2px solid var(--gold-primary)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            paddingBottom: 10,
            borderBottom: '1px solid rgba(255,255,255,0.1)',
          }}
        >
          <button
            onClick={() => onOpenProfile?.(peer.id)}
            style={{
              background: 'none',
              border: 'none',
              padding: 0,
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              color: '#fff',
              cursor: 'pointer',
              flex: 1,
              textAlign: 'left',
            }}
          >
            <AvatarDisplay
              avatarUrl={peer.avatar_url}
              size={42}
              frameId={peer.equipped_frame}
              userLevel={peer.user_level}
            />
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <strong style={{ fontSize: 15 }}>{peer.name}</strong>
                {peer.equipped_badge ? <BadgeChip badgeId={peer.equipped_badge} compact /> : null}
              </div>
              {peer.uid ? <div style={{ fontSize: 11, color: '#94a3b8' }}>UID: {peer.uid} • Tap to view profile</div> : null}
            </div>
          </button>
          <button
            onClick={onClose}
            style={{
              background: 'rgba(255,255,255,0.12)',
              border: 'none',
              borderRadius: '50%',
              width: 30,
              height: 30,
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <X size={16} />
          </button>
        </div>

        <div className="scroll-area" style={{ flex: 1, padding: '12px 4px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          {messages.length === 0 ? (
            <div style={{ textAlign: 'center', color: '#94a3b8', fontSize: 12, marginTop: 32 }}>
              Start a private conversation with {peer.name}!
            </div>
          ) : (
            messages.map((m) => {
              const mine = m.sender_id === currentUserId;
              return (
                <div
                  key={m.id}
                  style={{
                    alignSelf: mine ? 'flex-end' : 'flex-start',
                    maxWidth: '78%',
                    background: mine
                      ? 'linear-gradient(135deg, #27b85c, #0f766e)'
                      : 'rgba(255,255,255,0.1)',
                    border: mine ? '1px solid #6ee7b7' : '1px solid rgba(255,255,255,0.14)',
                    borderRadius: 14,
                    padding: '8px 12px',
                    fontSize: 13,
                    color: '#fff',
                  }}
                >
                  <div>{m.content}</div>
                  <div style={{ fontSize: 9, opacity: 0.7, marginTop: 3, textAlign: mine ? 'right' : 'left' }}>
                    {new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </div>
                </div>
              );
            })
          )}
          <div ref={endRef} />
        </div>

        <form onSubmit={handleSend} style={{ display: 'flex', gap: 8, paddingTop: 8 }}>
          <input
            className="input-sand"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={`Message ${peer.name}...`}
            style={{ flex: 1 }}
          />
          <button
            type="submit"
            disabled={sending}
            className="gold-btn"
            style={{ padding: '0 16px', display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            <Send size={15} /> Send
          </button>
        </form>
      </div>
    </div>
  );
}
