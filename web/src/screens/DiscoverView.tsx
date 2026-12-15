import { useCallback, useEffect, useState } from 'react';
import { Bell, Plus, Search, Trash2, X } from 'lucide-react';
import { apiRequest, resolveMediaUrl } from '../api';
import { OrnateHeader } from '../components/OrnateHeader';
import { DailyCheckinModal } from '../components/DailyCheckinModal';
import { AvatarDisplay } from '../components/AvatarDisplay';
import { VipName } from '../components/VipName';
import { BadgeChip } from '../components/badges/BadgeChip';
import { PullToRefresh } from '../components/PullToRefresh';
import { AuraIcon } from '../components/icons/AuraSvgIcons';
import { resizeImageToDataUrl } from '../utils/imageResize';
import { UserProfile } from '../types';

interface TopicItem {
  id: string;
  label: string;
  icon: string;
  count: number;
}

interface PostRow {
  id: string;
  user_id: string;
  author_uid?: string;
  author_name: string;
  author_avatar: string;
  author_gender: string;
  author_age: number;
  author_vip: number;
  author_level?: number;
  author_frame?: string;
  author_badge?: string;
  topic: string;
  content: string;
  image_url?: string;
  likes_count: number;
  comments_count: number;
  liked_by_me: number;
}

interface SearchUserItem {
  id: string;
  uid: string;
  custom_uid?: string;
  name: string;
  avatar_url: string;
  vip_level: number;
  user_level: number;
  equipped_frame?: string;
  equipped_badge?: string;
}

interface DiscoverViewProps {
  user: UserProfile;
  onRefreshUser: () => void;
  onOpenMessages: () => void;
  onOpenProfile?: (userIdOrUid: string) => void;
  onStartChat?: (peer: {
    id: string;
    uid?: string;
    name: string;
    avatarUrl?: string;
    userLevel?: number;
    vipLevel?: number;
  }) => void;
  onToast?: (msg: string) => void;
}

export function DiscoverView({
  user,
  onRefreshUser,
  onOpenMessages,
  onOpenProfile,
  onStartChat,
  onToast,
}: DiscoverViewProps) {
  const [tab, setTab] = useState<'following' | 'popular' | 'latest'>('popular');
  const [selectedTopic, setSelectedTopic] = useState('');
  const [topics, setTopics] = useState<TopicItem[]>([]);
  const [posts, setPosts] = useState<PostRow[]>([]);
  const [createVisible, setCreateVisible] = useState(false);
  const [postContent, setPostContent] = useState('');
  const [postTopic, setPostTopic] = useState<'Party' | 'Family' | 'CP Life' | 'Game'>('Party');
  const [postImageDataUrl, setPostImageDataUrl] = useState('');
  const [posting, setPosting] = useState(false);
  const [checkinVisible, setCheckinVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchUsers, setSearchUsers] = useState<SearchUserItem[]>([]);

  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setSearchUsers([]);
      return;
    }
    const timer = window.setTimeout(() => {
      apiRequest<{ users: SearchUserItem[] }>(`/api/auth/search?q=${encodeURIComponent(q)}`)
        .then((res) => setSearchUsers(res.users || []))
        .catch(() => setSearchUsers([]));
    }, 240);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  const loadFeed = useCallback(async () => {
    const topicParam = selectedTopic ? `&topic=${encodeURIComponent(selectedTopic)}` : '';
    const [topicsRes, postsRes] = await Promise.all([
      apiRequest<{ topics: TopicItem[] }>('/api/discover/topics'),
      apiRequest<{ posts: PostRow[] }>(`/api/discover/posts?tab=${tab}${topicParam}`),
    ]);
    setTopics(topicsRes.topics);
    setPosts(postsRes.posts);
  }, [tab, selectedTopic]);

  useEffect(() => {
    loadFeed().catch(() => {});
  }, [loadFeed]);

  const toggleLike = async (postId: string) => {
    const res = await apiRequest<{ liked: boolean; likesCount: number }>(
      `/api/discover/posts/${postId}/like`,
      { method: 'POST' }
    );
    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId ? { ...p, liked_by_me: res.liked ? 1 : 0, likes_count: res.likesCount } : p
      )
    );
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!postContent.trim() && !postImageDataUrl) return;
    setPosting(true);
    try {
      await apiRequest('/api/discover/posts', {
        method: 'POST',
        body: {
          topic: postTopic,
          content: postContent.trim() || 'Shared a photo moment!',
          imageDataUrl: postImageDataUrl,
        },
      });
      setCreateVisible(false);
      setPostContent('');
      setPostImageDataUrl('');
      await loadFeed();
      onToast?.('Moment published!');
    } catch (err: any) {
      onToast?.(err.message || 'Could not publish moment');
    } finally {
      setPosting(false);
    }
  };

  const handleDeletePost = async (postId: string) => {
    try {
      await apiRequest(`/api/discover/posts/${postId}`, { method: 'DELETE' });
      setPosts((prev) => prev.filter((p) => p.id !== postId));
      onToast?.('Moment deleted');
    } catch (err: any) {
      onToast?.(err.message || 'Could not delete post');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', position: 'relative' }}>
      <OrnateHeader
        tabs={[
          { key: 'following', label: 'Following' },
          { key: 'popular', label: 'Popular' },
          { key: 'latest', label: 'Latest' },
        ]}
        activeTab={tab}
        onTabChange={(k) => setTab(k as any)}
        rightElement={
          <button className="icon-btn-circle" onClick={onOpenMessages}>
            <Bell size={15} />
          </button>
        }
      />

      <PullToRefresh
        onRefresh={async () => {
          await loadFeed();
          onToast?.('Moments refreshed');
        }}
        style={{ padding: '12px 12px 96px' }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <strong style={{ fontSize: 16 }}>Featured Topics</strong>
          {selectedTopic ? (
            <button
              onClick={() => setSelectedTopic('')}
              style={{ background: 'none', border: 'none', color: 'var(--emerald-mid)', fontWeight: 700, cursor: 'pointer' }}
            >
              Show all
            </button>
          ) : null}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 14 }}>
          {topics.map((t) => {
            const active = selectedTopic === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setSelectedTopic(active ? '' : t.id)}
                className="card-white"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: 8,
                  borderColor: active ? 'rgba(232,121,249,0.75)' : 'var(--divider)',
                  background: active ? 'rgba(147,51,234,0.28)' : 'rgba(32, 12, 62, 0.72)',
                  color: '#fff',
                  textAlign: 'left',
                  cursor: 'pointer',
                }}
              >
                <div
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 10,
                    background: 'rgba(255,255,255,0.08)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 20,
                  }}
                >
                  {t.icon}
                </div>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 800 }}>{t.label}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{t.count} posts</div>
                </div>
              </button>
            );
          })}
        </div>

        {/* User Search Bar by UID or Name */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            background: 'rgba(255,255,255,0.08)',
            border: '1px solid rgba(192,132,252,0.38)',
            borderRadius: 16,
            padding: '7px 12px',
            marginBottom: 10,
          }}
        >
          <Search size={15} color="#d8b4fe" />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search user by UID or name..."
            style={{
              flex: 1,
              background: 'none',
              border: 'none',
              color: '#fff',
              fontSize: 13,
              outline: 'none',
            }}
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: 0 }}
            >
              <X size={14} />
            </button>
          ) : null}
        </div>

        {searchQuery.trim() && searchUsers.length > 0 ? (
          <div style={{ display: 'flex', gap: 8, overflowX: 'auto', marginBottom: 12, paddingBottom: 4 }}>
            {searchUsers.map((su) => (
              <button
                key={su.id}
                onClick={() => onOpenProfile?.(su.id)}
                style={{
                  flexShrink: 0,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '6px 10px',
                  borderRadius: 14,
                  background: 'rgba(38,16,74,0.85)',
                  border: '1px solid rgba(192,132,252,0.55)',
                  color: '#fff',
                  cursor: 'pointer',
                }}
              >
                <AvatarDisplay avatarUrl={su.avatar_url} size={32} frameId={su.equipped_frame} userLevel={su.user_level} />
                <div style={{ textAlign: 'left' }}>
                  <div style={{ fontSize: 12, fontWeight: 800 }}>
                    <VipName name={su.name} vipLevel={su.vip_level} uid={su.uid} />
                  </div>
                  <div style={{ fontSize: 10, color: '#a6dec1' }}>UID: {su.custom_uid || su.uid}</div>
                </div>
              </button>
            ))}
          </div>
        ) : null}

        {posts.map((post) => (
          <div key={post.id} className="card-white" style={{ marginBottom: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
              <button
                type="button"
                onClick={() => onOpenProfile?.(post.user_id)}
                style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}
              >
                <AvatarDisplay
                  avatarUrl={post.author_avatar}
                  size={44}
                  fallback="🌟"
                  frameId={post.author_frame}
                  userLevel={post.author_level}
                />
              </button>
              <button
                type="button"
                onClick={() => onOpenProfile?.(post.user_id)}
                style={{ flex: 1, background: 'none', border: 'none', textAlign: 'left', padding: 0, color: 'inherit', cursor: 'pointer' }}
              >
                <div style={{ fontSize: 15, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                  <VipName name={post.author_name} vipLevel={post.author_vip} uid={post.author_uid} />
                  {post.author_badge ? <BadgeChip badgeId={post.author_badge} compact /> : null}
                </div>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 2 }}>
                  <span
                    style={{
                      display: 'inline-block',
                      background: '#d9ecff',
                      color: '#1b5fa8',
                      fontSize: 10,
                      fontWeight: 700,
                      padding: '1px 7px',
                      borderRadius: 8,
                    }}
                  >
                    {post.author_gender === 'female' ? '♀' : '♂'} {post.author_age}
                  </span>
                  {post.author_uid ? (
                    <span style={{ fontSize: 10, color: '#94a3b8' }}>UID: {post.author_uid}</span>
                  ) : null}
                </div>
              </button>
              {post.author_vip > 0 ? (
                <span
                  style={{
                    background: 'linear-gradient(135deg,#25c961,#0e853a)',
                    color: '#fff',
                    fontSize: 10,
                    fontWeight: 800,
                    padding: '3px 8px',
                    borderRadius: 10,
                  }}
                >
                  VIP {post.author_vip}
                </span>
              ) : null}
              {post.user_id === user.id ? (
                <button
                  type="button"
                  onClick={() => handleDeletePost(post.id)}
                  title="Delete post"
                  style={{
                    background: 'rgba(239,68,68,0.16)',
                    border: '1px solid rgba(239,68,68,0.45)',
                    color: '#fca5a5',
                    borderRadius: 10,
                    padding: '4px 6px',
                    cursor: 'pointer',
                  }}
                >
                  <Trash2 size={13} />
                </button>
              ) : null}
            </div>

            <div style={{ fontSize: 14, lineHeight: 1.45, marginBottom: 10 }}>{post.content}</div>

            {post.image_url ? (
              <div
                style={{
                  borderRadius: 14,
                  overflow: 'hidden',
                  border: '1px solid rgba(245,194,66,0.4)',
                  marginBottom: 10,
                }}
              >
                <img
                  src={resolveMediaUrl(post.image_url)}
                  alt="Moment"
                  style={{ width: '100%', maxHeight: 260, objectFit: 'cover', display: 'block' }}
                />
              </div>
            ) : (
              <div
                style={{
                  background: 'linear-gradient(135deg, #104d36 0%, #062c1e 100%)',
                  borderRadius: 12,
                  padding: '12px 14px',
                  border: '1px solid var(--gold-border)',
                  color: 'var(--gold-light)',
                  fontWeight: 800,
                  fontSize: 12,
                  marginBottom: 10,
                }}
              >
                #{post.topic} Community Moment
              </div>
            )}

            <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              <button
                onClick={() => toggleLike(post.id)}
                style={{
                  background: 'none',
                  border: 'none',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                  fontSize: 13,
                  fontWeight: 700,
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', opacity: post.liked_by_me ? 1 : 0.45 }}>
                  <AuraIcon name="heart" size={15} />
                </span>
                <span>{post.likes_count}</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenProfile?.(post.user_id)}
                style={{
                  background: 'none',
                  border: 'none',
                  fontSize: 12,
                  fontWeight: 700,
                  color: '#a6dec1',
                  cursor: 'pointer',
                }}
              >
                View Profile ›
              </button>
              {post.user_id !== user.id ? (
                <button
                  onClick={() =>
                    onStartChat
                      ? onStartChat({
                          id: post.user_id,
                          uid: post.author_uid,
                          name: post.author_name,
                          avatarUrl: post.author_avatar,
                          userLevel: post.author_level,
                          vipLevel: post.author_vip,
                        })
                      : onOpenMessages()
                  }
                  style={{
                    marginLeft: 'auto',
                    background: 'var(--gold-light)',
                    border: '1px solid var(--gold-rich)',
                    borderRadius: 16,
                    padding: '5px 12px',
                    fontSize: 12,
                    fontWeight: 800,
                    color: '#2b1b06',
                    cursor: 'pointer',
                  }}
                >
                  Chat
                </button>
              ) : null}
            </div>
          </div>
        ))}
      </PullToRefresh>

      <button
        onClick={() => setCheckinVisible(true)}
        style={{
          position: 'absolute',
          right: 16,
          bottom: 142,
          width: 44,
          height: 44,
          borderRadius: '50%',
          background: '#161b36',
          border: '1.5px solid var(--gold-primary)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
        }}
      >
        <AuraIcon name="gift" size={24} />
      </button>

      <button
        onClick={() => setCreateVisible(true)}
        style={{
          position: 'absolute',
          right: 14,
          bottom: 80,
          width: 52,
          height: 52,
          borderRadius: '50%',
          background: 'linear-gradient(135deg, #27b85c 0%, #12853e 100%)',
          border: '2.5px solid var(--gold-primary)',
          color: '#fff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
          boxShadow: '0 6px 16px rgba(0,0,0,0.28)',
        }}
      >
        <Plus size={26} />
      </button>

      {createVisible ? (
        <div className="modal-backdrop" onClick={() => setCreateVisible(false)}>
          <form className="modal-card" onSubmit={handleCreatePost} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 10px' }}>Share Moment</h3>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
              {(['Party', 'Family', 'CP Life', 'Game'] as const).map((t) => (
                <button
                  type="button"
                  key={t}
                  onClick={() => setPostTopic(t)}
                  style={{
                    padding: '5px 10px',
                    borderRadius: 14,
                    border: 'none',
                    background: postTopic === t ? 'var(--gold-primary)' : 'var(--sandstone-muted)',
                    color: postTopic === t ? 'var(--text-dark)' : '#cbd5e1',
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  #{t}
                </button>
              ))}
            </div>
            <textarea
              className="input-sand"
              rows={3}
              value={postContent}
              onChange={(e) => setPostContent(e.target.value)}
              placeholder="Write something for the community..."
            />

            <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 10 }}>
              <label
                style={{
                  background: 'rgba(245,194,66,0.16)',
                  border: '1px dashed var(--gold-primary)',
                  color: '#fde047',
                  borderRadius: 12,
                  padding: '8px 12px',
                  fontSize: 12,
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                {postImageDataUrl ? 'Change Photo' : 'Add Photo'}
                <input
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={async (ev) => {
                    const f = ev.target.files?.[0];
                    if (f) {
                      try {
                        setPostImageDataUrl(await resizeImageToDataUrl(f));
                      } catch (err: any) {
                        onToast?.(err.message || 'Invalid image');
                      }
                    }
                  }}
                />
              </label>
              {postImageDataUrl ? (
                <div style={{ position: 'relative' }}>
                  <img
                    src={postImageDataUrl}
                    alt="Preview"
                    style={{ width: 52, height: 52, objectFit: 'cover', borderRadius: 10, border: '1px solid var(--gold-primary)' }}
                  />
                  <button
                    type="button"
                    onClick={() => setPostImageDataUrl('')}
                    style={{
                      position: 'absolute',
                      top: -6,
                      right: -6,
                      width: 18,
                      height: 18,
                      borderRadius: '50%',
                      border: 'none',
                      background: '#ef4444',
                      color: '#fff',
                      fontSize: 11,
                      cursor: 'pointer',
                    }}
                  >
                    ×
                  </button>
                </div>
              ) : null}
            </div>

            <div style={{ display: 'flex', gap: 10, marginTop: 12 }}>
              <button
                type="button"
                onClick={() => setCreateVisible(false)}
                style={{
                  padding: '10px 18px',
                  borderRadius: 18,
                  border: 'none',
                  background: 'var(--sandstone-muted)',
                  color: '#fff',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button type="submit" disabled={posting} className="emerald-btn" style={{ flex: 1 }}>
                {posting ? 'Posting...' : 'Post Moment'}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      <DailyCheckinModal
        visible={checkinVisible}
        onClose={() => setCheckinVisible(false)}
        streak={user.checkinStreak}
        checkedInToday={false}
        onSuccess={onRefreshUser}
      />
    </div>
  );
}
