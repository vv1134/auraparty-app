import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, Lock, Shield, Trash2, Unlock } from 'lucide-react';
import { AvatarDisplay } from './AvatarDisplay';
import { AuraIcon, AuraIconName } from './icons/AuraSvgIcons';
import { resolveMediaUrl } from '../api';
import { resizeImageToDataUrl } from '../utils/imageResize';

export interface RoomSettingsRoom {
  id: string;
  title: string;
  host_id: string;
  theme_id: string;
  logo_url?: string;
  rules?: string;
  announcement: string;
  room_level?: number;
  public_chat_enabled?: number | boolean;
  has_passcode?: boolean;
  passcode?: string;
  mic_mode?: number;
  super_mic_enabled?: number | boolean;
  mic_access?: 'anyone' | 'invite_only' | 'admin_only';
}

export interface ModListUser {
  user_id: string;
  name: string;
  uid: string;
  avatar_url?: string;
  reason?: string;
  created_at?: string;
}

export interface KickHistoryItem {
  id: string;
  user_id: string;
  name: string;
  uid: string;
  avatar_url?: string;
  kicker_name?: string;
  action_type: string;
  reason?: string;
  created_at: string;
}

interface RoomSettingsModalProps {
  visible: boolean;
  room: RoomSettingsRoom;
  roomLevel: number;
  isRoomOwner: boolean;
  logoPresets: Array<{ id: string; label: string; icon: AuraIconName }>;
  roomAdmins: ModListUser[];
  bannedUsers: ModListUser[];
  chatBannedUsers: ModListUser[];
  kickHistory: KickHistoryItem[];
  visitors: Array<{ userId: string; name: string; uid?: string; avatarUrl?: string }>;
  onClose: () => void;
  onUpdateSettings: (patch: Record<string, any>) => Promise<void>;
  onOpenThemePicker: () => void;
  onModerate: (action: string, opts?: { targetUserId?: string; targetUid?: string; historyId?: string; reason?: string }) => Promise<void>;
  onClearRoomChat: () => Promise<void>;
  onToast: (msg: string) => void;
}

type SettingsSubPage = 'main' | 'text' | 'passcode' | 'mic_mode' | 'mic_access' | 'admins' | 'blocklist' | 'kick_history' | 'logo_presets';

export function RoomSettingsModal({
  visible,
  room,
  roomLevel,
  isRoomOwner,
  logoPresets,
  roomAdmins,
  bannedUsers,
  chatBannedUsers,
  kickHistory,
  visitors,
  onClose,
  onUpdateSettings,
  onOpenThemePicker,
  onModerate,
  onClearRoomChat,
  onToast,
}: RoomSettingsModalProps) {
  const [subPage, setSubPage] = useState<SettingsSubPage>('main');
  const [editField, setEditField] = useState<'title' | 'announcement' | 'rules'>('title');
  const [textDraft, setTextDraft] = useState('');
  const [passcodeDraft, setPasscodeDraft] = useState('');
  const [adminUidDraft, setAdminUidDraft] = useState('');
  const [blockUidDraft, setBlockUidDraft] = useState('');
  const [busy, setBusy] = useState(false);

  if (!visible) return null;

  const publicChatOn = room.public_chat_enabled !== 0 && room.public_chat_enabled !== false;
  const superMicOn = Boolean(room.super_mic_enabled);
  const micModeVal = Number(room.mic_mode || 8);
  const micAccessVal = room.mic_access || 'anyone';
  const hasPhotoLogo = Boolean(
    room.logo_url &&
      (room.logo_url.startsWith('/uploads/') ||
        room.logo_url.startsWith('/assets/') ||
        room.logo_url.startsWith('http') ||
        room.logo_url.startsWith('data:image/'))
  );

  const micAccessLabel =
    micAccessVal === 'invite_only'
      ? 'Invite Only'
      : micAccessVal === 'admin_only'
      ? 'Admin Approved'
      : 'Anyone';

  const openTextEditor = (field: 'title' | 'announcement' | 'rules') => {
    setEditField(field);
    setTextDraft(field === 'title' ? room.title : field === 'announcement' ? room.announcement : room.rules || '');
    setSubPage('text');
  };

  const handlePhotoUpload = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const f = ev.target.files?.[0];
    ev.target.value = '';
    if (!f) return;
    if (roomLevel < 4) {
      onToast('Custom Cover Photo unlocks at Room Level 4!');
      return;
    }
    try {
      setBusy(true);
      const dataUrl = await resizeImageToDataUrl(f);
      await onUpdateSettings({ logoUrl: dataUrl });
      onToast('Room photo updated!');
    } catch (err: any) {
      onToast(err.message || 'Could not upload room photo');
    } finally {
      setBusy(false);
    }
  };

  const pageTitle =
    subPage === 'main'
      ? 'Room Settings'
      : subPage === 'text'
      ? editField === 'title'
        ? 'Room Name'
        : editField === 'announcement'
        ? 'Room Announcement'
        : 'Room Rules'
      : subPage === 'passcode'
      ? 'Room Password'
      : subPage === 'mic_mode'
      ? 'Mic Mode'
      : subPage === 'mic_access'
      ? 'Who Can Take the Mic'
      : subPage === 'admins'
      ? 'Room Admins'
      : subPage === 'blocklist'
      ? 'Blocklist & Chat Bans'
      : subPage === 'logo_presets'
      ? 'Room Avatar'
      : 'Kick History';

  return (
    <div
      className="modal-backdrop"
      style={{ zIndex: 120, background: 'rgba(6, 2, 16, 0.78)', alignItems: 'stretch', padding: 0 }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: 440,
          margin: '0 auto',
          height: '100%',
          background: 'linear-gradient(180deg, #1d0936 0%, #110622 48%, #090314 100%)',
          color: '#f8fafc',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        {/* Top Navigation Header (Matches Screenshot Back + Centered Title) */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '14px 14px 10px',
            borderBottom: '1px solid rgba(255,255,255,0.08)',
            flexShrink: 0,
          }}
        >
          <button
            type="button"
            onClick={() => (subPage === 'main' ? onClose() : setSubPage('main'))}
            style={{
              width: 34,
              height: 34,
              borderRadius: '50%',
              border: '1px solid rgba(255,255,255,0.14)',
              background: 'rgba(255,255,255,0.07)',
              color: '#fff',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
            aria-label="Back"
          >
            <ChevronLeft size={18} />
          </button>
          <strong style={{ fontSize: 16.5, fontWeight: 700, letterSpacing: '-0.01em' }}>{pageTitle}</strong>
          <span style={{ width: 34 }} />
        </div>

        <div className="scroll-area" style={{ padding: '14px 14px 32px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          {subPage === 'main' ? (
            <>
              {/* Centered Square Rounded Room Photo + Camera Overlay */}
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                <button
                  type="button"
                  onClick={() => setSubPage('logo_presets')}
                  style={{
                    position: 'relative',
                    width: 84,
                    height: 84,
                    borderRadius: 18,
                    overflow: 'hidden',
                    border: '2px solid rgba(216, 180, 254, 0.45)',
                    background: 'linear-gradient(145deg, #be185d, #7e22ce)',
                    padding: 0,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: '0 10px 24px rgba(0,0,0,0.45)',
                  }}
                >
                  {hasPhotoLogo ? (
                    <img
                      src={resolveMediaUrl(room.logo_url)}
                      alt={room.title}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  ) : (
                    <AuraIcon
                      name={logoPresets.find((p) => p.id === room.logo_url)?.icon || 'crown'}
                      size={44}
                    />
                  )}
                  <span
                    style={{
                      position: 'absolute',
                      bottom: 4,
                      left: '50%',
                      transform: 'translateX(-50%)',
                      width: 26,
                      height: 20,
                      borderRadius: 999,
                      background: 'rgba(10, 4, 22, 0.72)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <AuraIcon name="camera" size={14} />
                  </span>
                </button>
              </div>

              {/* Group 1: Name, Announcement, Rules, Public Chat, Room Password */}
              <div style={groupCard}>
                <SettingRow
                  label="Room Name"
                  value={room.title}
                  onClick={() => openTextEditor('title')}
                />
                <SettingRow
                  label="Room Announcement"
                  value={room.announcement || 'Welcome everyone!'}
                  onClick={() => openTextEditor('announcement')}
                />
                <SettingRow
                  label="Room Rules"
                  value="Edit"
                  onClick={() => openTextEditor('rules')}
                />
                <ToggleRow
                  label="Public Chat"
                  checked={publicChatOn}
                  disabled={busy}
                  onToggle={async () => {
                    setBusy(true);
                    try {
                      await onUpdateSettings({ publicChatEnabled: !publicChatOn });
                    } finally {
                      setBusy(false);
                    }
                  }}
                />
                <SettingRow
                  label="Room Password"
                  value={
                    room.has_passcode ? (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#fde047' }}>
                        <Lock size={13} /> Locked
                      </span>
                    ) : (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#94a3b8' }}>
                        <Unlock size={13} /> Open
                      </span>
                    )
                  }
                  last
                  onClick={() => {
                    setPasscodeDraft(room.passcode || '');
                    setSubPage('passcode');
                  }}
                />
              </div>

              {/* Group 2: Mic Mode, Room Theme, Super Mic, Who Can Take the Mic */}
              <div style={groupCard}>
                <SettingRow
                  label="Mic Mode"
                  value={`${micModeVal} Mics`}
                  onClick={() => setSubPage('mic_mode')}
                />
                <SettingRow
                  label="Room Theme"
                  value="Customize"
                  onClick={() => {
                    onClose();
                    onOpenThemePicker();
                  }}
                />
                <ToggleRow
                  label="Super Mic"
                  checked={superMicOn}
                  disabled={busy}
                  onToggle={async () => {
                    setBusy(true);
                    try {
                      await onUpdateSettings({ superMicEnabled: !superMicOn });
                    } finally {
                      setBusy(false);
                    }
                  }}
                />
                <SettingRow
                  label="Who Can Take the Mic"
                  value={micAccessLabel}
                  last
                  onClick={() => setSubPage('mic_access')}
                />
              </div>

              {/* Group 3: Admin, Blocklist */}
              <div style={groupCard}>
                <SettingRow
                  label="Admin"
                  value={`${roomAdmins.length}`}
                  onClick={() => setSubPage('admins')}
                />
                <SettingRow
                  label="Blocklist"
                  value={`${bannedUsers.length + chatBannedUsers.length}`}
                  last
                  onClick={() => setSubPage('blocklist')}
                />
              </div>

              {/* Group 4: Kick History & Privacy Clear Chat */}
              <div style={groupCard}>
                <SettingRow
                  label="Kick History"
                  value={`${kickHistory.length}`}
                  onClick={() => setSubPage('kick_history')}
                />
                <SettingRow
                  label="Clear Public Chat"
                  value={<Trash2 size={14} color="#f87171" />}
                  last
                  onClick={onClearRoomChat}
                />
              </div>
            </>
          ) : null}

          {/* Logo Presets & Upload Subpage */}
          {subPage === 'logo_presets' ? (
            <div style={groupCardPad}>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 10 }}>Upload Photo or Pick Crest</div>
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  padding: '10px 14px',
                  borderRadius: 12,
                  background: roomLevel >= 4 ? 'linear-gradient(90deg, #db2777, #9333ea)' : 'rgba(255,255,255,0.08)',
                  border: roomLevel >= 4 ? 'none' : '1px dashed rgba(255,255,255,0.28)',
                  color: '#fff',
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: 'pointer',
                  marginBottom: 12,
                }}
              >
                <AuraIcon name="camera" size={16} />
                <span>{roomLevel >= 4 ? 'Upload Custom Photo' : 'Custom Photo Unlocks at Room Lv.4'}</span>
                <input type="file" accept="image/*" style={{ display: 'none' }} onChange={handlePhotoUpload} />
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
                {logoPresets.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={async () => {
                      await onUpdateSettings({ logoUrl: p.id });
                      setSubPage('main');
                    }}
                    style={{
                      padding: 10,
                      borderRadius: 12,
                      background: room.logo_url === p.id ? 'rgba(147,51,234,0.38)' : 'rgba(255,255,255,0.06)',
                      border: room.logo_url === p.id ? '1.5px solid #e879f9' : '1px solid rgba(255,255,255,0.1)',
                      color: '#fff',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: 5,
                      cursor: 'pointer',
                    }}
                  >
                    <AuraIcon name={p.icon} size={30} />
                    <span style={{ fontSize: 11, fontWeight: 600 }}>{p.label}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {/* Text Editor Subpage */}
          {subPage === 'text' ? (
            <form
              style={groupCardPad}
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                try {
                  await onUpdateSettings({ [editField]: textDraft.trim() });
                  setSubPage('main');
                } finally {
                  setBusy(false);
                }
              }}
            >
              <textarea
                className="input-sand"
                rows={editField === 'title' ? 2 : 4}
                value={textDraft}
                onChange={(e) => setTextDraft(e.target.value)}
                required
                style={{ width: '100%', marginBottom: 12 }}
              />
              <button type="submit" disabled={busy} className="emerald-btn" style={{ width: '100%' }}>
                {busy ? 'Saving...' : 'Save Changes'}
              </button>
            </form>
          ) : null}

          {/* Room Password Subpage */}
          {subPage === 'passcode' ? (
            <form
              style={groupCardPad}
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                try {
                  await onUpdateSettings({ passcode: passcodeDraft.trim() });
                  setSubPage('main');
                } finally {
                  setBusy(false);
                }
              }}
            >
              <div style={{ fontSize: 12, color: '#cbd5e1', marginBottom: 8 }}>
                Set a passcode so only guests with the password can enter. Leave blank to open room.
              </div>
              <input
                className="input-sand"
                value={passcodeDraft}
                maxLength={12}
                placeholder="Enter 4-8 digit passcode (or blank)"
                onChange={(e) => setPasscodeDraft(e.target.value)}
                style={{ width: '100%', marginBottom: 12 }}
              />
              <div style={{ display: 'flex', gap: 8 }}>
                {room.has_passcode ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await onUpdateSettings({ passcode: '' });
                        setSubPage('main');
                      } finally {
                        setBusy(false);
                      }
                    }}
                    style={{
                      flex: 1,
                      borderRadius: 12,
                      padding: '10px',
                      border: '1px solid rgba(248,113,113,0.45)',
                      background: 'rgba(220,38,38,0.2)',
                      color: '#fecaca',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Remove Password
                  </button>
                ) : null}
                <button type="submit" disabled={busy} className="emerald-btn" style={{ flex: 1 }}>
                  Save Password
                </button>
              </div>
            </form>
          ) : null}

          {/* Mic Mode Selector Subpage */}
          {subPage === 'mic_mode' ? (
            <div style={groupCard}>
              {[
                { mode: 2, desc: 'Private 1v1 Audio Duo (2 Seats)' },
                { mode: 8, desc: '1 Owner + 7 Guest Seats (Classic)' },
                { mode: 9, desc: '1 Owner + 8 Guest Seats' },
                { mode: 10, desc: '1 Owner + 9 Guest Seats' },
                { mode: 12, desc: '1 Owner + 11 Guest Seats (Party Grid)' },
              ].map((opt, idx, arr) => (
                <button
                  key={opt.mode}
                  type="button"
                  onClick={async () => {
                    await onUpdateSettings({ micMode: opt.mode });
                    setSubPage('main');
                  }}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '13px 14px',
                    background: 'none',
                    border: 'none',
                    borderBottom: idx === arr.length - 1 ? 'none' : '1px solid rgba(255,255,255,0.08)',
                    color: '#fff',
                    cursor: 'pointer',
                    textAlign: 'left',
                  }}
                >
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 600 }}>{opt.mode} Mics</div>
                    <div style={{ fontSize: 11, color: '#94a3b8' }}>{opt.desc}</div>
                  </div>
                  {micModeVal === opt.mode ? (
                    <span style={{ color: '#34d399', fontWeight: 800, fontSize: 12 }}>Selected ✓</span>
                  ) : null}
                </button>
              ))}
            </div>
          ) : null}

          {/* Who Can Take Mic Subpage */}
          {subPage === 'mic_access' ? (
            <div style={groupCard}>
              {[
                { id: 'anyone', title: 'Anyone', desc: 'Any room guest can tap an open seat freely' },
                { id: 'invite_only', title: 'Invite Only', desc: 'Only Owner/Admin assigned guests take mic' },
                { id: 'admin_only', title: 'Admin Approved', desc: 'Guests must Raise Hand for Admin approval' },
              ].map((opt, idx, arr) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={async () => {
                    await onUpdateSettings({ micAccess: opt.id });
                    setSubPage('main');
                  }}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '13px 14px',
                    background: 'none',
                    border: 'none',
                    borderBottom: idx === arr.length - 1 ? 'none' : '1px solid rgba(255,255,255,0.08)',
                    color: '#fff',
                    cursor: 'pointer',
                    textAlign: 'left',
                  }}
                >
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 600 }}>{opt.title}</div>
                    <div style={{ fontSize: 11, color: '#94a3b8' }}>{opt.desc}</div>
                  </div>
                  {micAccessVal === opt.id ? (
                    <span style={{ color: '#34d399', fontWeight: 800, fontSize: 12 }}>Active ✓</span>
                  ) : null}
                </button>
              ))}
            </div>
          ) : null}

          {/* Room Admins Subpage */}
          {subPage === 'admins' ? (
            <>
              {isRoomOwner ? (
                <form
                  style={groupCardPad}
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!adminUidDraft.trim()) return;
                    await onModerate('promote_admin', { targetUid: adminUidDraft.trim() });
                    setAdminUidDraft('');
                  }}
                >
                  <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>Add Room Admin by UID</div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      className="input-sand"
                      placeholder="Enter User UID..."
                      value={adminUidDraft}
                      onChange={(e) => setAdminUidDraft(e.target.value)}
                      style={{ flex: 1 }}
                    />
                    <button type="submit" className="emerald-btn" style={{ padding: '0 14px', fontSize: 12 }}>
                      Add
                    </button>
                  </div>
                </form>
              ) : null}

              <div style={groupCardPad}>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#d8b4fe', marginBottom: 8 }}>
                  Appointed Room Admins ({roomAdmins.length})
                </div>
                {roomAdmins.length === 0 ? (
                  <div style={{ fontSize: 12, color: '#94a3b8', padding: '10px 0' }}>
                    No room admins yet. Owner can appoint admins above or by tapping any guest.
                  </div>
                ) : (
                  roomAdmins.map((adm) => (
                    <div key={adm.user_id} style={listRow}>
                      <AvatarDisplay avatarUrl={adm.avatar_url} size={34} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 600 }}>{adm.name}</div>
                        <div style={{ fontSize: 10.5, color: '#94a3b8' }}>UID: {adm.uid}</div>
                      </div>
                      {isRoomOwner ? (
                        <button
                          type="button"
                          onClick={() => onModerate('demote_admin', { targetUserId: adm.user_id })}
                          style={dangerSmallBtn}
                        >
                          Remove
                        </button>
                      ) : (
                        <Shield size={14} color="#38bdf8" />
                      )}
                    </div>
                  ))
                )}
              </div>

              {isRoomOwner && visitors.length > 0 ? (
                <div style={groupCardPad}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#d8b4fe', marginBottom: 8 }}>
                    Quick Promote Online Visitors
                  </div>
                  {visitors
                    .filter((v) => v.userId !== room.host_id && !roomAdmins.some((a) => a.user_id === v.userId))
                    .map((v) => (
                      <div key={v.userId} style={listRow}>
                        <AvatarDisplay avatarUrl={v.avatarUrl} size={32} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 13, fontWeight: 600 }}>{v.name}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onModerate('promote_admin', { targetUserId: v.userId })}
                          style={actionSmallBtn}
                        >
                          + Admin
                        </button>
                      </div>
                    ))}
                </div>
              ) : null}
            </>
          ) : null}

          {/* Blocklist (Room Banned + Chat Banned Users with Unban) */}
          {subPage === 'blocklist' ? (
            <>
              <form
                style={groupCardPad}
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!blockUidDraft.trim()) return;
                  await onModerate('ban_chat', { targetUid: blockUidDraft.trim(), reason: 'Chat muted via Settings' });
                  setBlockUidDraft('');
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>Chat-Ban User by UID</div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    className="input-sand"
                    placeholder="Enter UID to ban chat..."
                    value={blockUidDraft}
                    onChange={(e) => setBlockUidDraft(e.target.value)}
                    style={{ flex: 1 }}
                  />
                  <button type="submit" style={dangerSmallBtn}>
                    Ban Chat
                  </button>
                </div>
              </form>

              <div style={groupCardPad}>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#fca5a5', marginBottom: 8 }}>
                  Room Banned Users ({bannedUsers.length})
                </div>
                {bannedUsers.length === 0 ? (
                  <div style={{ fontSize: 12, color: '#94a3b8', padding: '6px 0' }}>No permanently banned users.</div>
                ) : (
                  bannedUsers.map((b) => (
                    <div key={b.user_id} style={listRow}>
                      <AvatarDisplay avatarUrl={b.avatar_url} size={34} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 600 }}>{b.name}</div>
                        <div style={{ fontSize: 10.5, color: '#94a3b8' }}>
                          UID: {b.uid} {b.reason ? `• ${b.reason}` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onModerate('unban_room', { targetUserId: b.user_id })}
                        style={actionSmallBtn}
                      >
                        Unban
                      </button>
                    </div>
                  ))
                )}
              </div>

              <div style={groupCardPad}>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#fde047', marginBottom: 8 }}>
                  Chat-Banned Users ({chatBannedUsers.length})
                </div>
                {chatBannedUsers.length === 0 ? (
                  <div style={{ fontSize: 12, color: '#94a3b8', padding: '6px 0' }}>No chat-muted users.</div>
                ) : (
                  chatBannedUsers.map((c) => (
                    <div key={c.user_id} style={listRow}>
                      <AvatarDisplay avatarUrl={c.avatar_url} size={34} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 600 }}>{c.name}</div>
                        <div style={{ fontSize: 10.5, color: '#94a3b8' }}>
                          UID: {c.uid} {c.reason ? `• ${c.reason}` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onModerate('unban_chat', { targetUserId: c.user_id })}
                        style={actionSmallBtn}
                      >
                        Allow Chat
                      </button>
                    </div>
                  ))
                )}
              </div>
            </>
          ) : null}

          {/* Kick History Subpage */}
          {subPage === 'kick_history' ? (
            <div style={groupCardPad}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#d8b4fe' }}>
                  Kick & Removal Log ({kickHistory.length})
                </div>
                {kickHistory.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => onModerate('clear_kick_history')}
                    style={dangerSmallBtn}
                  >
                    Clear All
                  </button>
                ) : null}
              </div>
              {kickHistory.length === 0 ? (
                <div style={{ fontSize: 12, color: '#94a3b8', padding: '12px 0' }}>No kicks or bans recorded yet.</div>
              ) : (
                kickHistory.map((kh) => {
                  const isCurrentlyBanned = bannedUsers.some((b) => b.user_id === kh.user_id);
                  return (
                    <div key={kh.id} style={listRow}>
                      <AvatarDisplay avatarUrl={kh.avatar_url} size={34} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 600 }}>
                          {kh.name}{' '}
                          <span
                            style={{
                              fontSize: 9.5,
                              padding: '1px 6px',
                              borderRadius: 6,
                              background: kh.action_type === 'ban' ? 'rgba(220,38,38,0.28)' : 'rgba(245,158,11,0.24)',
                              color: kh.action_type === 'ban' ? '#fca5a5' : '#fde047',
                            }}
                          >
                            {kh.action_type === 'ban' ? 'BANNED' : 'KICKED'}
                          </span>
                        </div>
                        <div style={{ fontSize: 10.5, color: '#94a3b8' }}>
                          UID: {kh.uid} • By: {kh.kicker_name || 'Admin'} • {new Date(kh.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </div>
                      {isCurrentlyBanned ? (
                        <button
                          type="button"
                          onClick={() => onModerate('unban_room', { targetUserId: kh.user_id })}
                          style={actionSmallBtn}
                        >
                          Unban
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onModerate('clear_kick_history', { historyId: kh.id })}
                          style={mutedSmallBtn}
                        >
                          Dismiss
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function SettingRow({
  label,
  value,
  last = false,
  onClick,
}: {
  label: string;
  value?: React.ReactNode;
  last?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        width: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
        padding: '14px 14px',
        background: 'none',
        border: 'none',
        borderBottom: last ? 'none' : '1px solid rgba(255,255,255,0.08)',
        color: '#f8fafc',
        cursor: 'pointer',
        textAlign: 'left',
      }}
    >
      <span style={{ fontSize: 14, fontWeight: 500 }}>{label}</span>
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          color: '#c4b5fd',
          fontSize: 13,
          maxWidth: '55%',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}
      >
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{value}</span>
        <ChevronRight size={15} color="#94a3b8" style={{ flexShrink: 0 }} />
      </span>
    </button>
  );
}

function ToggleRow({
  label,
  checked,
  disabled,
  onToggle,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onToggle: () => void;
}) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '12px 14px',
        borderBottom: '1px solid rgba(255,255,255,0.08)',
      }}
    >
      <span style={{ fontSize: 14, fontWeight: 500, color: '#f8fafc' }}>{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={onToggle}
        style={{
          width: 46,
          height: 26,
          borderRadius: 999,
          border: 'none',
          padding: 3,
          background: checked ? 'linear-gradient(90deg, #10b981, #34d399)' : 'rgba(255,255,255,0.18)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: checked ? 'flex-end' : 'flex-start',
          cursor: 'pointer',
          transition: 'all 0.2s ease',
        }}
      >
        <span
          style={{
            width: 20,
            height: 20,
            borderRadius: '50%',
            background: '#ffffff',
            boxShadow: '0 2px 5px rgba(0,0,0,0.35)',
          }}
        />
      </button>
    </div>
  );
}

const groupCard: React.CSSProperties = {
  background: 'rgba(255, 255, 255, 0.06)',
  borderRadius: 16,
  border: '1px solid rgba(216, 180, 254, 0.14)',
  overflow: 'hidden',
};

const groupCardPad: React.CSSProperties = {
  ...groupCard,
  padding: 14,
};

const listRow: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  padding: '8px 0',
  borderBottom: '1px solid rgba(255,255,255,0.08)',
};

const actionSmallBtn: React.CSSProperties = {
  padding: '5px 10px',
  borderRadius: 999,
  border: '1px solid #34d399',
  background: 'rgba(16,185,129,0.2)',
  color: '#6ee7b7',
  fontSize: 11,
  fontWeight: 700,
  cursor: 'pointer',
  flexShrink: 0,
};

const dangerSmallBtn: React.CSSProperties = {
  padding: '5px 10px',
  borderRadius: 999,
  border: '1px solid rgba(248,113,113,0.45)',
  background: 'rgba(220,38,38,0.22)',
  color: '#fecaca',
  fontSize: 11,
  fontWeight: 700,
  cursor: 'pointer',
  flexShrink: 0,
};

const mutedSmallBtn: React.CSSProperties = {
  padding: '5px 10px',
  borderRadius: 999,
  border: '1px solid rgba(255,255,255,0.16)',
  background: 'rgba(255,255,255,0.08)',
  color: '#cbd5e1',
  fontSize: 11,
  fontWeight: 600,
  cursor: 'pointer',
  flexShrink: 0,
};
