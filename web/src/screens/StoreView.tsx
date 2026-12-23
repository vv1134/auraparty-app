import { useCallback, useEffect, useState } from 'react';
import { Backpack, ChevronLeft, Play } from 'lucide-react';
import { apiRequest } from '../api';
import { StoreItem, UserProfile } from '../types';
import { LiveStageCanvas } from '../components/LiveStageCanvas';
import { ErrorRetryCard, StoreSkeleton } from '../components/AppSkeleton';
import { AuraIcon, AuraIconName } from '../components/icons/AuraSvgIcons';
import { StorePropArtwork } from '../components/StorePropArtwork';
import { playEntranceFanfare } from '../utils/soundFx';
import { formatMillionCoins, hasGopGopCard } from '../utils/sheruUtils';

interface StoreViewProps {
  user: UserProfile;
  initialStoreTab?: 'store' | 'love';
  initialBackpack?: boolean;
  onBack: () => void;
  onRefreshUser: () => void;
  onToast: (msg: string) => void;
}

const CATEGORIES: { id: string; label: string; icon: AuraIconName }[] = [
  { id: 'frames', label: 'Frames', icon: 'crown' },
  { id: 'premium_entry', label: 'Premium Entry', icon: 'sparkles' },
  { id: 'enter_effect', label: 'Enter Effect', icon: 'sportscar' },
  { id: 'chat_card', label: 'Chat Information', icon: 'vip' },
  { id: 'chat_bubble', label: 'Chat Bubble', icon: 'message' },
  { id: 'mic_voice', label: 'Mic Voice', icon: 'party' },
  { id: 'themes', label: 'Themes', icon: 'palace' },
  { id: 'custom_id', label: 'ID', icon: 'gem' },
];

export function StoreView({
  user,
  initialStoreTab = 'store',
  initialBackpack = false,
  onBack,
  onRefreshUser,
  onToast,
}: StoreViewProps) {
  const [storeTab, setStoreTab] = useState<'store' | 'love' | 'backpack'>(
    initialBackpack ? 'backpack' : initialStoreTab
  );
  const [category, setCategory] = useState('frames');
  const [catalog, setCatalog] = useState<StoreItem[]>([]);
  const [inventory, setInventory] = useState<any[]>([]);
  const [friends, setFriends] = useState<any[]>([]);
  const [equipped, setEquipped] = useState<Record<string, string>>({});
  const [loadingStore, setLoadingStore] = useState(true);
  const [storeError, setStoreError] = useState('');
  const [previewItem, setPreviewItem] = useState<StoreItem | null>(null);
  const [sendTargetItem, setSendTargetItem] = useState<StoreItem | null>(null);
  const [customUidInput, setCustomUidInput] = useState(user.customUid || '10000001');
  const [busyId, setBusyId] = useState('');

  const loadStore = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent && catalog.length === 0) {
      setLoadingStore(true);
    }
    setStoreError('');
    try {
      const res = await apiRequest<{
        catalog: StoreItem[];
        inventory: any[];
        friends: any[];
        equipped: Record<string, string>;
      }>('/api/store');
      setCatalog(res.catalog);
      setInventory(res.inventory);
      setFriends(res.friends);
      setEquipped(res.equipped);
    } catch (err: any) {
      setStoreError(err?.message || 'Unable to load store');
    } finally {
      setLoadingStore(false);
    }
  }, [catalog.length]);

  useEffect(() => {
    loadStore().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (previewItem?.category === 'enter_effect') {
      playEntranceFanfare(previewItem.id);
    }
  }, [previewItem]);

  const handleBuy = async (item: StoreItem, recipientId?: string, paymentMode: 'coins' | 'gop_card' = 'coins') => {
    setBusyId(item.id);
    try {
      if (item.vipRequired && !recipientId) {
        await apiRequest('/api/wallet/buy-vip', {
          method: 'POST',
          body: { level: item.vipRequired, paymentMode },
        });
        await loadStore({ silent: true });
        onRefreshUser();
        onToast(
          paymentMode === 'gop_card'
            ? `👑 Gop Gop Card unlocked VIP ${item.vipRequired} & ${item.name} (0 🪙)!`
            : `👑 VIP ${item.vipRequired} & ${item.name} unlocked with Coins!`
        );
        return;
      }
      await apiRequest('/api/store/buy', {
        method: 'POST',
        body: { itemId: item.id, recipientId, autoEquip: !recipientId, paymentMode },
      });
      await loadStore({ silent: true });
      onRefreshUser();
      setSendTargetItem(null);
      onToast(
        recipientId
          ? `🎁 Sent ${item.name} to friend${paymentMode === 'gop_card' ? ' (Gop Card 0 🪙)' : ''}!`
          : paymentMode === 'gop_card'
          ? `👑 Gop Gop Card unlocked & equipped ${item.name} (0 🪙)!`
          : `✅ Purchased & equipped ${item.name}!`
      );
    } catch (err: any) {
      onToast(err.message || 'Purchase failed');
    } finally {
      setBusyId('');
    }
  };

  const handleEquip = async (item: StoreItem, unequip: boolean) => {
    setBusyId(item.id);
    try {
      await apiRequest('/api/store/equip', {
        method: 'POST',
        body: { itemId: item.id, unequip },
      });
      await loadStore({ silent: true });
      onRefreshUser();
      onToast(unequip ? `Unequipped ${item.name}` : `✨ Equipped ${item.name}!`);
    } catch (err: any) {
      onToast(err.message);
    } finally {
      setBusyId('');
    }
  };

  const handleCustomId = async (renew: boolean, paymentMode: 'coins' | 'gop_card' = 'coins') => {
    setBusyId('custom_id');
    try {
      await apiRequest('/api/store/custom-id', {
        method: 'POST',
        body: { customUid: customUidInput.trim(), renew, paymentMode },
      });
      await loadStore({ silent: true });
      onRefreshUser();
      onToast(`🆔 Custom VIP ID ${customUidInput.trim()} activated!`);
    } catch (err: any) {
      onToast(err.message);
    } finally {
      setBusyId('');
    }
  };

  const isInfinityOwner = user.role === 'super_admin' || String(user.uid) === '100';
  const isSheruGopHolder = hasGopGopCard(user);
  const ownedSet = new Set(inventory.map((i) => i.item_id));
  const filteredCatalog = catalog.filter((item) => {
    if (storeTab === 'backpack') {
      return (isInfinityOwner || ownedSet.has(item.id)) && (category === 'all' || item.category === category);
    }
    const matchesStore = storeTab === 'love' ? item.storeType === 'love' || category === 'custom_id' : true;
    return matchesStore && item.category === category;
  });

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        background: 'var(--app-bg, var(--bg-light))',
        color: 'var(--text-ink)',
        position: 'relative',
      }}
    >
      <LiveStageCanvas variant="cosmic" density={18} />
      {/* Header: Store / Love Store + Backpack Bag Icon */}
      <div
        className="ornate-header"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: 'calc(10px + env(safe-area-inset-top, 0px)) 14px 8px',
        }}
      >
        <button onClick={onBack} className="back-btn ap-tap" aria-label="Back">
          <ChevronLeft size={21} strokeWidth={2.5} />
        </button>
        <div style={{ display: 'flex', gap: 18 }}>
          {[
            { id: 'store', label: 'Store' },
            { id: 'love', label: 'Love Store' },
            { id: 'backpack', label: 'Backpack' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setStoreTab(t.id as any)}
              className="ap-tap"
              style={{
                background: 'none',
                border: 'none',
                borderBottom: storeTab === t.id ? '2.5px solid var(--accent-royal)' : '2.5px solid transparent',
                color: storeTab === t.id ? 'var(--text-ink)' : 'var(--text-muted)',
                fontSize: 15,
                fontWeight: 800,
                paddingBottom: 4,
                cursor: 'pointer',
              }}
            >
              {t.label}
            </button>
          ))}
        </div>
        <button
          onClick={() => setStoreTab(storeTab === 'backpack' ? 'store' : 'backpack')}
          className="icon-btn-circle"
          title="Prop Warehouse"
        >
          <Backpack size={16} />
        </button>
      </div>

      {/* Category Carousel Tabs */}
      <div className="no-scrollbar" style={{ display: 'flex', gap: 8, overflowX: 'auto', padding: '10px 12px', position: 'relative', zIndex: 2 }}>
        {CATEGORIES.map((c) => {
          const active = category === c.id;
          return (
            <button
              key={c.id}
              onClick={() => setCategory(c.id)}
              style={{
                flexShrink: 0,
                width: 74,
                padding: '8px 6px',
                borderRadius: 14,
                background: active ? 'var(--accent-royal-soft)' : 'var(--surface-card)',
                border: `1.5px solid ${active ? 'var(--accent-royal)' : 'var(--border-subtle)'}`,
                color: active ? 'var(--accent-royal)' : 'var(--text-ink)',
                boxShadow: 'var(--shadow-card)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 4,
                cursor: 'pointer',
              }}
            >
              <AuraIcon name={c.icon} size={24} />
              <span style={{ fontSize: 10.5, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', maxWidth: 66, textOverflow: 'ellipsis' }}>
                {c.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Coin Balance Bar */}
      <div style={{ padding: '0 14px 8px', display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-ink)', fontWeight: 700 }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <AuraIcon name="coin" size={15} />
          <span>Coins: <strong style={{ color: 'var(--accent-gold)' }}>{user.coinBalance.toLocaleString()}</strong></span>
          {isSheruGopHolder ? ' • 👑 Gop Card ∞' : ''}
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--text-secondary)' }}>
          <AuraIcon name="backpack" size={15} />
          Owned Props: {inventory.length}
        </span>
      </div>

      {category === 'premium_entry' ? (
        <div
          style={{
            margin: '0 12px 10px',
            padding: '10px 12px',
            borderRadius: 16,
            background: 'linear-gradient(125deg, #1e3a8a 0%, #0f172a 100%)',
            border: '1px solid rgba(255, 255, 255, 0.16)',
            boxShadow: 'var(--shadow-card)',
            fontSize: 11,
            color: '#fef08a',
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
          }}
        >
          <div style={{ fontWeight: 800, fontSize: 12.5, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <span>🎬 PREMIUM FULL-STAGE VIDEO ENTRIES</span>
            <span style={{ fontSize: 10, color: '#6ee7b7' }}>50M • 100M • 150M 🪙</span>
          </div>
          <div style={{ color: '#e2e8f0', lineHeight: 1.35 }}>
            Full-screen bottom stage video entry with top fade &amp; dialogue audio while room seats stay clearly visible!
            {isSheruGopHolder
              ? ' Choose Earned Coins OR your unlimited Gop Gop Card (0 🪙). Unequip anytime to use default Sheru Dialogue!'
              : ''}
          </div>
          {isSheruGopHolder && equipped.premium_entry ? (
            <button
              type="button"
              onClick={() => {
                const activeItem = catalog.find((x) => x.id === equipped.premium_entry);
                if (activeItem) handleEquip(activeItem, true);
              }}
              style={{
                alignSelf: 'flex-start',
                marginTop: 4,
                padding: '4px 10px',
                borderRadius: 999,
                border: '1px solid #fde047',
                background: 'rgba(15, 23, 42, 0.78)',
                color: '#fde047',
                fontSize: 10,
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              ↩ Switch Back to Sheru Default Dialogue
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="scroll-area" style={{ padding: '4px 12px 24px', position: 'relative', zIndex: 1 }}>
        {loadingStore && catalog.length === 0 ? (
          <StoreSkeleton />
        ) : storeError && catalog.length === 0 ? (
          <ErrorRetryCard
            title="Couldn't load Store"
            message={storeError}
            onRetry={() => loadStore()}
          />
        ) : category === 'custom_id' && storeTab !== 'backpack' ? (
          <div
            style={{
              background: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)',
              borderRadius: 18,
              border: '1.5px solid var(--gold-primary)',
              padding: 18,
              textAlign: 'center',
              color: '#fff',
              boxShadow: 'var(--shadow-card)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#fde047', marginBottom: 14 }}>
              <span>Your custom ID</span>
              <span>{user.customUid ? '30 days active' : 'Not claimed yet'}</span>
            </div>
            <div style={{ fontSize: 26, fontWeight: 900, color: '#fde047', letterSpacing: 1, marginBottom: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
              <img src="/assets/store/id_vip_gold_8.png" alt="VIP ID" style={{ width: 44, height: 44, objectFit: 'contain' }} />
              ID {user.customUid || user.uid}
            </div>
            <input
              className="input-dark"
              value={customUidInput}
              onChange={(e) => setCustomUidInput(e.target.value)}
              placeholder="Enter 6-10 digits (e.g. 10000001)"
              style={{ textAlign: 'center', marginBottom: 12, fontWeight: 800, color: '#fff', background: 'rgba(255,255,255,0.08)' }}
            />
            <div style={{ display: 'grid', gridTemplateColumns: isSheruGopHolder ? '1fr' : '1fr 1fr', gap: 8 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <button
                  disabled={busyId === 'custom_id'}
                  onClick={() => handleCustomId(false, 'coins')}
                  style={{
                    background: '#fff',
                    color: '#111',
                    border: 'none',
                    borderRadius: 999,
                    padding: '10px',
                    fontWeight: 900,
                    cursor: 'pointer',
                    fontSize: 12,
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                    {isInfinityOwner ? 'Change ID (Free ∞)' : <>Change (<AuraIcon name="coin" size={13} />5M)</>}
                  </span>
                </button>
                <button
                  disabled={busyId === 'custom_id'}
                  onClick={() => handleCustomId(true, 'coins')}
                  className="emerald-btn"
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                    {isInfinityOwner ? 'Renew (Free ∞)' : <>Renew (<AuraIcon name="coin" size={13} />3M)</>}
                  </span>
                </button>
              </div>
              {isSheruGopHolder ? (
                <button
                  disabled={busyId === 'custom_id'}
                  onClick={() => handleCustomId(false, 'gop_card')}
                  className="gold-btn"
                  style={{ padding: '10px', fontSize: 12 }}
                >
                  👑 Claim / Change ID with Gop Gop Card (0 🪙 ∞)
                </button>
              ) : null}
            </div>
          </div>
        ) : filteredCatalog.length === 0 ? (
          <div className="card-white" style={{ textAlign: 'center', padding: 36, color: 'var(--text-muted)', fontSize: 13 }}>
            {storeTab === 'backpack'
              ? 'No owned props in this category yet. Buy from the Store to equip!'
              : 'No items in this Love Store category — switch to Store tab for full catalog.'}
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            {filteredCatalog.map((item) => {
              const isOwned = isInfinityOwner || ownedSet.has(item.id);
              const isEquipped = equipped[item.category] === item.id;
              return (
                <div
                  key={item.id}
                  style={{
                    background: 'var(--surface-card)',
                    borderRadius: 16,
                    border: `1.5px solid ${isEquipped ? 'var(--emerald-mid)' : 'var(--border-subtle)'}`,
                    boxShadow: 'var(--shadow-card)',
                    padding: 10,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    color: 'var(--text-ink)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span
                      style={{
                        background: item.tier === 'SS' ? '#7c3aed' : item.tier === 'S' ? '#db2777' : '#2563eb',
                        color: '#ffffff',
                        fontSize: 10,
                        fontWeight: 800,
                        padding: '2px 7px',
                        borderRadius: 8,
                      }}
                    >
                      {item.vipRequired ? `VIP ${item.vipRequired}` : item.tier}
                    </span>
                    <button
                      onClick={() => setPreviewItem(item)}
                      style={{
                        width: 26,
                        height: 26,
                        borderRadius: '50%',
                        border: '1px solid var(--border-subtle)',
                        background: 'var(--surface-muted)',
                        color: 'var(--accent-royal)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                      }}
                    >
                      <Play size={11} />
                    </button>
                  </div>

                  {/* Artwork Preview */}
                  <div
                    onClick={() => setPreviewItem(item)}
                    className="shimmer-card"
                    style={{
                      height: 94,
                      margin: '8px 0',
                      borderRadius: 12,
                      background: `radial-gradient(circle, ${item.primaryColor}38, rgba(9,13,26,0.94))`,
                      border: `1.5px solid ${item.primaryColor}aa`,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                      overflow: 'hidden',
                      position: 'relative',
                    }}
                  >
                    <StorePropArtwork item={item} user={user} />
                  </div>

                  <div style={{ fontSize: 12.5, fontWeight: 700, textAlign: 'center', marginBottom: 4, color: 'var(--text-ink)' }}>
                    {item.name}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--accent-gold)', fontWeight: 800, textAlign: 'center', marginBottom: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                    <AuraIcon name="coin" size={13} />
                    {`${formatMillionCoins(item.coinCost)} / ${item.days}d`}
                  </div>

                  {isOwned ? (
                    <div style={{ display: 'grid', gridTemplateColumns: item.vipRequired ? '1fr' : '1fr 1fr', gap: 6 }}>
                      {!item.vipRequired ? (
                        <button
                          onClick={() => setSendTargetItem(item)}
                          style={{
                            background: 'var(--surface-muted)',
                            border: '1px solid var(--border-subtle)',
                            borderRadius: 999,
                            padding: '7px 4px',
                            color: 'var(--text-ink)',
                            fontSize: 11,
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          Send
                        </button>
                      ) : null}
                      <button
                        disabled={busyId === item.id}
                        onClick={() => handleEquip(item, isEquipped)}
                        style={{
                          background: isEquipped ? '#dc2626' : '#10b981',
                          border: 'none',
                          borderRadius: 999,
                          padding: '7px 4px',
                          color: '#fff',
                          fontSize: 11,
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                      >
                        {isEquipped ? 'Equipped ✓' : 'Equip'}
                      </button>
                    </div>
                  ) : isSheruGopHolder ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5 }}>
                        <button
                          disabled={busyId === item.id}
                          onClick={() => handleBuy(item, undefined, 'coins')}
                          style={{
                            background: 'linear-gradient(135deg, #22c55e, #059669)',
                            border: 'none',
                            borderRadius: 999,
                            padding: '6px 4px',
                            color: '#fff',
                            fontSize: 10,
                            fontWeight: 900,
                            cursor: 'pointer',
                          }}
                        >
                          {busyId === item.id ? '...' : `🪙 ${formatMillionCoins(item.coinCost)}`}
                        </button>
                        <button
                          disabled={busyId === item.id}
                          onClick={() => handleBuy(item, undefined, 'gop_card')}
                          style={{
                            background: 'linear-gradient(135deg, #fde047, #d97706)',
                            border: 'none',
                            borderRadius: 999,
                            padding: '6px 4px',
                            color: '#1c1003',
                            fontSize: 10,
                            fontWeight: 900,
                            cursor: 'pointer',
                          }}
                        >
                          {busyId === item.id ? '...' : '👑 Gop (0 🪙)'}
                        </button>
                      </div>
                      {!item.vipRequired ? (
                        <button
                          onClick={() => setSendTargetItem(item)}
                          style={{
                            background: 'var(--surface-muted)',
                            border: '1px solid var(--border-subtle)',
                            borderRadius: 999,
                            padding: '5px 4px',
                            color: 'var(--text-ink)',
                            fontSize: 10,
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          Send to Friend
                        </button>
                      ) : null}
                    </div>
                  ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: item.vipRequired ? '1fr' : '1fr 1fr', gap: 6 }}>
                      {!item.vipRequired ? (
                        <button
                          onClick={() => setSendTargetItem(item)}
                          style={{
                            background: 'var(--surface-muted)',
                            border: '1px solid var(--border-subtle)',
                            borderRadius: 999,
                            padding: '7px 4px',
                            color: 'var(--text-ink)',
                            fontSize: 11,
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          Send
                        </button>
                      ) : null}
                      <button
                        disabled={busyId === item.id}
                        onClick={() => handleBuy(item, undefined, 'coins')}
                        className="royal-btn"
                        style={{
                          padding: '7px 4px',
                          fontSize: 11,
                        }}
                      >
                        {busyId === item.id ? '...' : 'Buy'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Full Stage Animated Prop Preview Modal (Prop Warehouse Showcase) */}
      {previewItem ? (
        <div className="modal-backdrop" onClick={() => setPreviewItem(null)} style={{ background: 'rgba(4,6,14,0.88)', backdropFilter: 'blur(12px)' }}>
          <div
            className="modal-card"
            style={{
              position: 'relative',
              overflow: 'hidden',
              background: `radial-gradient(circle at center, ${previewItem.primaryColor}88 0%, #070b18 76%)`,
              border: `2px solid ${previewItem.secondaryColor || '#fde047'}`,
              boxShadow: `0 0 42px ${previewItem.primaryColor}88`,
              color: '#fff',
              textAlign: 'center',
              padding: '22px 18px',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Spinning Neon Halo Stage Ring */}
            <div style={{ position: 'relative', height: 158, display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
              <div
                style={{
                  position: 'absolute',
                  bottom: 4,
                  width: 170,
                  height: 170,
                  borderRadius: '50%',
                  border: `3px dashed ${previewItem.secondaryColor || '#38bdf8'}`,
                  boxShadow: `0 0 28px ${previewItem.primaryColor}`,
                  animation: 'haloPedestalSpin 3.5s linear infinite',
                }}
              />
              <StorePropArtwork item={previewItem} user={user} large />
            </div>
            <h3 style={{ margin: '6px 0 4px', fontSize: 18, color: '#fef08a' }}>{previewItem.name}</h3>
            <p style={{ fontSize: 12, color: '#cbd5e1', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4, marginBottom: 14 }}>
              Tier <strong style={{ color: '#fde047' }}>{previewItem.tier}</strong> • {previewItem.days} Days • <AuraIcon name="coin" size={14} />
              <strong>{previewItem.coinCost.toLocaleString()}</strong>
            </p>
            {previewItem.category === 'enter_effect' ? (
              <button
                type="button"
                onClick={() => playEntranceFanfare(previewItem.id)}
                className="emerald-btn"
                style={{ width: '100%', marginBottom: 8 }}
              >
                <Play size={14} style={{ marginRight: 6, verticalAlign: 'middle' }} />
                Replay Welcome Sound &amp; VFX
              </button>
            ) : null}
            <button onClick={() => setPreviewItem(null)} className="gold-btn" style={{ width: '100%' }}>
              Close Stage Preview
            </button>
          </div>
        </div>
      ) : null}

      {/* Send Prop to Friend Modal */}
      {sendTargetItem ? (
        <div className="modal-backdrop bottom" onClick={() => setSendTargetItem(null)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 10px', display: 'flex', alignItems: 'center', gap: 6, color: 'var(--text-ink)' }}>
              <AuraIcon name="gift" size={18} />
              Send {sendTargetItem.name} (<AuraIcon name="coin" size={14} />
              {sendTargetItem.coinCost.toLocaleString()})
            </h3>
            {friends.map((f) => (
              <div
                key={f.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 6,
                  padding: '8px 0',
                  borderBottom: '1px solid var(--divider)',
                  color: 'var(--text-ink)',
                }}
              >
                <span style={{ fontSize: 13, fontWeight: 700, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {f.name} (UID: {f.uid})
                </span>
                <div style={{ display: 'flex', gap: 5, flexShrink: 0 }}>
                  <button
                    onClick={() => handleBuy(sendTargetItem, f.id, 'coins')}
                    className="emerald-btn"
                    style={{ padding: '6px 10px', fontSize: 11 }}
                  >
                    🪙 {formatMillionCoins(sendTargetItem.coinCost)}
                  </button>
                  {isSheruGopHolder ? (
                    <button
                      onClick={() => handleBuy(sendTargetItem, f.id, 'gop_card')}
                      className="gold-btn"
                      style={{ padding: '6px 10px', fontSize: 11 }}
                    >
                      👑 0 🪙
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
