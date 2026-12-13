import { useState } from 'react';
import { apiRequest } from '../api';
import { OrnateHeader } from '../components/OrnateHeader';
import { AvatarDisplay } from '../components/AvatarDisplay';
import { UserProfile } from '../types';
import { resizeImageToDataUrl } from '../utils/imageResize';

interface ProfileViewProps {
  user: UserProfile;
  onRefreshUser: () => void;
  onOpenWallet: () => void;
  onOpenAdmin: () => void;
  onOpenRankings: (tab: 'gift' | 'cp' | 'family') => void;
  onOpenParty: () => void;
  onLogout: () => void;
  onToast: (msg: string) => void;
}

export function ProfileView({
  user,
  onRefreshUser,
  onOpenWallet,
  onOpenAdmin,
  onOpenRankings,
  onOpenParty,
  onLogout,
  onToast,
}: ProfileViewProps) {
  const [kycModalVisible, setKycModalVisible] = useState(false);
  const [panInput, setPanInput] = useState('');
  const [upiInput, setUpiInput] = useState(user.kycUpiId || '');
  const [bankInput, setBankInput] = useState('');
  const [ifscInput, setIfscInput] = useState('');
  const [kycBusy, setKycBusy] = useState(false);
  const [kycError, setKycError] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [editProfileVisible, setEditProfileVisible] = useState(false);
  const [editName, setEditName] = useState(user.name);
  const [editBio, setEditBio] = useState(user.bio || '');

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const imageDataUrl = await resizeImageToDataUrl(file);
      await apiRequest('/api/auth/avatar', {
        method: 'POST',
        body: { imageDataUrl },
      });
      onRefreshUser();
      onToast('Profile photo updated!');
    } catch (err: any) {
      onToast(err.message || 'Could not upload photo');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/auth/profile', {
        method: 'PATCH',
        body: { name: editName.trim(), bio: editBio.trim() },
      });
      setEditProfileVisible(false);
      onRefreshUser();
      onToast('Profile updated!');
    } catch (err: any) {
      onToast(err.message);
    }
  };

  const submitKyc = async (e: React.FormEvent) => {
    e.preventDefault();
    setKycError('');
    setKycBusy(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/kyc', {
        method: 'POST',
        body: {
          panNumber: panInput.trim(),
          upiId: upiInput.trim(),
          bankAccount: bankInput.trim(),
          ifsc: ifscInput.trim(),
        },
      });
      onRefreshUser();
      setKycModalVisible(false);
      onToast(res.message);
    } catch (err: any) {
      setKycError(err.message || 'KYC submission failed');
    } finally {
      setKycBusy(false);
    }
  };

  const menuItems = [
    {
      icon: '🪪',
      label: 'Creator KYC & Payouts',
      badge: user.kycStatus === 'verified' ? 'Verified ✓' : 'Action Needed',
      onPress: () => setKycModalVisible(true),
    },
    {
      icon: '🏅',
      label: 'Medal of Honor',
      badge: `Lv.${user.userLevel}`,
      onPress: () => onToast(`Current XP: ${user.xp} • Level ${user.userLevel}`),
    },
    {
      icon: '🎨',
      label: 'Customization Center',
      onPress: onOpenParty,
    },
    {
      icon: '🛍️',
      label: 'Shop (Gifts & Coins)',
      onPress: onOpenWallet,
    },
    {
      icon: '⭐',
      label: 'Props (Gems Inventory)',
      badge: `💎 ${user.gemBalance}`,
      onPress: onOpenWallet,
    },
    {
      icon: '🏠',
      label: 'Family Rankings',
      onPress: () => onOpenRankings('family'),
    },
    {
      icon: '💛',
      label: 'CP & BestFriend Rankings',
      onPress: () => onOpenRankings('cp'),
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', background: '#fff' }}>
      <OrnateHeader title="My Profile" />

      <div className="scroll-area" style={{ padding: '14px 14px 86px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 16 }}>
          <label style={{ cursor: 'pointer', position: 'relative', flexShrink: 0 }}>
            <div
              style={{
                width: 72,
                height: 72,
                borderRadius: '50%',
                background: 'var(--sandstone)',
                border: '2px solid var(--gold-primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                overflow: 'hidden',
              }}
            >
              <AvatarDisplay avatarUrl={user.avatarUrl} size={72} />
            </div>
            <span
              style={{
                position: 'absolute',
                bottom: -2,
                right: -2,
                background: 'var(--emerald-bright)',
                color: '#fff',
                borderRadius: '50%',
                width: 24,
                height: 24,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 12,
                border: '1.5px solid #fff',
              }}
            >
              {uploadingPhoto ? '⏳' : '📷'}
            </span>
            <input
              type="file"
              accept="image/*"
              onChange={handlePhotoUpload}
              disabled={uploadingPhoto}
              style={{ display: 'none' }}
            />
          </label>
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <span style={{ fontSize: 20, fontWeight: 900 }}>{user.name} 🇮🇳</span>
              <button
                onClick={() => {
                  setEditName(user.name);
                  setEditBio(user.bio || '');
                  setEditProfileVisible(true);
                }}
                style={{
                  background: 'var(--sandstone)',
                  border: '1px solid var(--gold-border)',
                  borderRadius: 12,
                  padding: '4px 9px',
                  fontSize: 11,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                ✏️ Edit
              </button>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
              <span style={{ fontSize: 13, color: 'var(--text-muted)', fontWeight: 600 }}>
                UID: {user.uid}
              </span>
              <span
                style={{
                  background: '#3a342c',
                  color: '#fff',
                  fontSize: 11,
                  fontWeight: 700,
                  padding: '2px 8px',
                  borderRadius: 10,
                }}
              >
                ▲ Lv.{user.userLevel}
              </span>
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
              Tap photo to upload from gallery
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-around', marginBottom: 16, textAlign: 'center' }}>
          <div>
            <div style={{ fontSize: 19, fontWeight: 900 }}>{user.followCount ?? 0}</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Follow</div>
          </div>
          <div>
            <div style={{ fontSize: 19, fontWeight: 900 }}>{user.fansCount ?? 0}</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Fans</div>
          </div>
          <div>
            <div style={{ fontSize: 19, fontWeight: 900 }}>{user.charmScore.toLocaleString()}</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Charm</div>
          </div>
        </div>

        {/* Admin Control Panel Card (visible only to Admin / Super Admin accounts) */}
        {user.role === 'admin' || user.role === 'super_admin' ? (
          <button
            onClick={onOpenAdmin}
            style={{
              width: '100%',
              borderRadius: 16,
              padding: 14,
              marginBottom: 12,
              display: 'flex',
              alignItems: 'center',
              background: 'linear-gradient(135deg, #27b85c 0%, #12853e 100%)',
              border: '1.5px solid var(--gold-primary)',
              color: '#fff',
              textAlign: 'left',
              cursor: 'pointer',
            }}
          >
            <span style={{ fontSize: 28 }}>🛡️</span>
            <div style={{ flex: 1, marginLeft: 12 }}>
              <div style={{ fontSize: 17, fontWeight: 900, color: 'var(--gold-light)' }}>
                Admin Control Panel
              </div>
              <div style={{ fontSize: 11, color: '#d8f9e6', fontWeight: 700, marginTop: 2 }}>
                Review KYC, Payouts, Cashfree Orders & Rooms
              </div>
            </div>
            <span style={{ fontSize: 24, fontWeight: 800 }}>›</span>
          </button>
        ) : null}

        {/* Big Golden Wallet Banner Card */}
        <button
          onClick={onOpenWallet}
          style={{
            width: '100%',
            borderRadius: 16,
            padding: 14,
            marginBottom: 12,
            border: '1.5px solid var(--gold-dark)',
            background: 'linear-gradient(135deg, #ffdf6d 0%, #f5b82e 55%, #de9310 100%)',
            textAlign: 'left',
            cursor: 'pointer',
          }}
        >
          <div style={{ textAlign: 'center', marginBottom: 8 }}>
            <span
              style={{
                background: '#ffe994',
                color: 'var(--text-dark)',
                fontSize: 11,
                fontWeight: 800,
                padding: '3px 14px',
                borderRadius: 12,
              }}
            >
              First recharge package
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <span style={{ fontSize: 38 }}>💰</span>
            <div style={{ flex: 1, marginLeft: 12 }}>
              <div style={{ fontSize: 22, fontWeight: 900, color: '#fff' }}>Wallet</div>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-dark)' }}>
                🪙 {user.coinBalance.toLocaleString()} Coins • 💎 {user.diamondBalance.toLocaleString()} Diamonds
              </div>
            </div>
            <span style={{ fontSize: 26, color: '#fff', fontWeight: 800 }}>›</span>
          </div>
        </button>

        {/* VIP & User Level Cards */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 16 }}>
          <div
            style={{
              background: 'linear-gradient(135deg,#25c961,#0e853a)',
              borderRadius: 14,
              padding: 12,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              color: '#fff',
            }}
          >
            <div>
              <div style={{ fontSize: 12, fontWeight: 700 }}>VIP</div>
              <div style={{ fontSize: 20, fontWeight: 900 }}>VIP{user.vipLevel}</div>
            </div>
            <span style={{ fontSize: 30 }}>🛡️</span>
          </div>
          <div
            style={{
              background: 'linear-gradient(135deg,#b833ff,#7214bd)',
              borderRadius: 14,
              padding: 12,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              color: '#fff',
            }}
          >
            <div>
              <div style={{ fontSize: 12, fontWeight: 700 }}>User Level</div>
              <div style={{ fontSize: 20, fontWeight: 900 }}>LV.{user.userLevel}</div>
            </div>
            <span style={{ fontSize: 30 }}>🔺</span>
          </div>
        </div>

        {/* Menu List */}
        <div style={{ borderTop: '1px solid var(--divider)' }}>
          {menuItems.map((item) => (
            <button
              key={item.label}
              onClick={item.onPress}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '13px 0',
                background: 'none',
                border: 'none',
                borderBottom: '1px solid var(--divider)',
                cursor: 'pointer',
                textAlign: 'left',
              }}
            >
              <span
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: '50%',
                  background: 'var(--sandstone)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {item.icon}
              </span>
              <span style={{ flex: 1, fontSize: 15, fontWeight: 700 }}>{item.label}</span>
              {item.badge ? (
                <span
                  style={{
                    background: 'var(--sandstone)',
                    border: '1px solid var(--gold-border)',
                    color: 'var(--emerald-mid)',
                    fontSize: 11,
                    fontWeight: 800,
                    padding: '3px 8px',
                    borderRadius: 10,
                  }}
                >
                  {item.badge}
                </span>
              ) : null}
              <span style={{ fontSize: 20, color: 'var(--text-muted)' }}>›</span>
            </button>
          ))}
        </div>

        <button
          onClick={onLogout}
          style={{
            width: '100%',
            marginTop: 20,
            padding: '12px',
            borderRadius: 20,
            border: '1px solid var(--danger)',
            background: '#fff',
            color: 'var(--danger)',
            fontWeight: 800,
            cursor: 'pointer',
          }}
        >
          Sign Out
        </button>
      </div>

      {editProfileVisible ? (
        <div className="modal-backdrop" onClick={() => setEditProfileVisible(false)}>
          <form className="modal-card" onSubmit={handleSaveProfile} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 12px' }}>✏️ Edit Profile</h3>
            <label style={{ fontSize: 12, fontWeight: 700 }}>Display Name</label>
            <input
              className="input-sand"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              style={{ margin: '4px 0 10px' }}
              required
            />
            <label style={{ fontSize: 12, fontWeight: 700 }}>Bio</label>
            <input
              className="input-sand"
              value={editBio}
              onChange={(e) => setEditBio(e.target.value)}
              style={{ margin: '4px 0 12px' }}
            />
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                onClick={() => setEditProfileVisible(false)}
                style={{
                  padding: '10px 18px',
                  borderRadius: 18,
                  border: 'none',
                  background: 'var(--sandstone-muted)',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button type="submit" className="emerald-btn" style={{ flex: 1 }}>
                Save Changes
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {kycModalVisible ? (
        <div className="modal-backdrop" onClick={() => setKycModalVisible(false)}>
          <form className="modal-card" onSubmit={submitKyc} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 4px' }}>🪪 Creator KYC Verification</h3>
            <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '0 0 12px' }}>
              Required before withdrawing Creator Diamonds to your UPI via Cashfree Payouts.
            </p>
            <input
              className="input-sand"
              value={panInput}
              onChange={(e) => setPanInput(e.target.value)}
              placeholder="PAN Number (e.g. ABCDE1234F)"
              style={{ marginBottom: 8 }}
              required
            />
            <input
              className="input-sand"
              value={upiInput}
              onChange={(e) => setUpiInput(e.target.value)}
              placeholder="Payout UPI ID (e.g. name@okicici)"
              style={{ marginBottom: 8 }}
              required
            />
            <input
              className="input-sand"
              value={bankInput}
              onChange={(e) => setBankInput(e.target.value)}
              placeholder="Bank Account (Optional)"
              style={{ marginBottom: 8 }}
            />
            <input
              className="input-sand"
              value={ifscInput}
              onChange={(e) => setIfscInput(e.target.value)}
              placeholder="IFSC Code (Optional)"
              style={{ marginBottom: 8 }}
            />
            {kycError ? (
              <div style={{ color: 'var(--danger)', fontSize: 12, textAlign: 'center', marginBottom: 8 }}>
                {kycError}
              </div>
            ) : null}
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                onClick={() => setKycModalVisible(false)}
                style={{
                  padding: '10px 18px',
                  borderRadius: 18,
                  border: 'none',
                  background: 'var(--sandstone-muted)',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button type="submit" disabled={kycBusy} className="emerald-btn" style={{ flex: 1 }}>
                {kycBusy ? 'Saving...' : 'Verify & Save KYC'}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
