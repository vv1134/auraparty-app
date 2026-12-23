import { useCallback, useEffect, useState } from 'react';
import { Bell, CheckSquare, MessageCircle, Plus, Search, Trash2, X } from 'lucide-react';
import { apiRequest, resolveMediaUrl } from '../api';
import { OrnateHeader } from '../components/OrnateHeader';
import { DailyCheckinModal } from '../components/DailyCheckinModal';
import { AvatarDisplay } from '../components/AvatarDisplay';
import { VipName } from '../components/VipName';
import { BadgeChip } from '../components/badges/BadgeChip';
import { PullToRefresh } from '../components/PullToRefresh';
import { LiveStageCanvas } from '../components/LiveStageCanvas';
import { DiscoverSkeleton, ErrorRetryCard, SmartImage } from '../components/AppSkeleton';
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
  const [loadingFeed, setLoadingFeed] = useState(true);
  const [feedError, setFeedError] = useState('');
  const [createVisible, setCreateVisible] = useState(false);
  const [postContent, setPostContent] = useState('');
  const [postTopic, setPostTopic] = useState<'Party' | 'Family' | 'CP Life' | 'Game'>('Party');
  const [postImageDataUrl, setPostImageDataUrl] = useState('');
  const [posting, setPosting] = useState(false);
  const [checkinVisible, setCheckinVisible] = useState(false);
  const [checkedInToday, setCheckedInToday] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchUsers, setSearchUsers] = useState<SearchUserItem[]>([]);
  const [commentPost, setCommentPost] = useState<PostRow | null>(null);
  const [commentsList, setCommentsList] = useState<any[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentInput, setCommentInput] = useState('');
  const [commentBusy, setCommentBusy] = useState(false);

  const loadCheckinStatus = useCallback(async () => {
    try {
      const res = await apiRequest<{ checkedInToday: boolean }>('/api/rewards/summary');
      setCheckedInToday(Boolean(res.checkedInToday));
    } catch {
      // ignore transient error
    }
  }, []);

  useEffect(() => {
    loadCheckinStatus().catch(() => {});
  }, [loadCheckinStatus, user.checkinStreak]);

  const openCommentsForPost = async (post: PostRow) => {
    setCommentPost(post);
    setCommentsLoading(true);
    setCommentInput('');
    try {
      const res = await apiRequest<{ comments: any[] }>(`/api/discover/posts/${post.id}/comments`);
      setCommentsList(res.comments || []);
    } catch {
      setCommentsList([]);
    } finally {
      setCommentsLoading(false);
    }
  };

  const submitPostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentPost || !commentInput.trim() || commentBusy) return;
    setCommentBusy(true);
    try {
      const res = await apiRequest<{ comment: any }>(`/api/discover/posts/${commentPost.id}/comments`, {
        method: 'POST',
        body: { content: commentInput.trim() },
      });
      setCommentsList((prev) => [...prev, res.comment]);
      setPosts((prev) =>
        prev.map((p) => (p.id === commentPost.id ? { ...p, comments_count: (p.comments_count || 0) + 1 } : p))
      );
      setCommentInput('');
    } catch (err: any) {
      onToast?.(err.message || 'Could not post comment');
    } finally {
      setCommentBusy(false);
    }
  };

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

  const loadFeed = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) {
      setLoadingFeed((prev) => prev || (posts.length === 0 && topics.length === 0));
    }
    setFeedError('');
    try {
      const topicParam = selectedTopic ? `&topic=${encodeURIComponent(selectedTopic)}` : '';
      const [topicsRes, postsRes] = await Promise.all([
        apiRequest<{ topics: TopicItem[] }>('/api/discover/topics'),
        apiRequest<{ posts: PostRow[] }>(`/api/discover/posts?tab=${tab}${topicParam}`),
      ]);
      setTopics(topicsRes.topics);
      setPosts(postsRes.posts);
    } catch (err: any) {
      setFeedError(err?.message || 'Could not load moments');
    } finally {
      setLoadingFeed(false);
    }
  }, [tab, selectedTopic, posts.length, topics.length]);

  useEffect(() => {
    setLoadingFeed(true);
    loadFeed().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, selectedTopic]);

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
      await loadFeed({ silent: true });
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
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', position: 'relative', background: 'var(--app-bg, var(--bg-light))' }}>
      <LiveStageCanvas variant="cosmic" density={16} />
      <OrnateHeader
        tabs={[
          { key: 'following', label: 'Following' },
          { key: 'popular', label: 'Popular' },
          { key: 'latest', label: 'Latest' },
        ]}
        activeTab={tab}
        onTabChange={(k) => setTab(k as any)}
        rightElement={
          <>
            <button className="icon-btn-circle" onClick={() => setCheckinVisible(true)} title="Daily Check-In">
              <CheckSquare size={15} />
            </button>
            <button className="icon-btn-circle" onClick={() => setCreateVisible(true)} title="Share Moment">
              <Plus size={16} />
            </button>
            <button className="icon-btn-circle" onClick={onOpenMessages} title="Notifications">
              <Bell size={15} />
            </button>
          </>
        }
      />

      <PullToRefresh
        onRefresh={async () => {
          await loadFeed({ silent: true });
          onToast?.('Moments refreshed');
        }}
        style={{ padding: '12px 12px 86px', position: 'relative', zIndex: 1 }}
      >
        {loadingFeed && posts.length === 0 && topics.length === 0 ? (
          <DiscoverSkeleton />
        ) : feedError && posts.length === 0 ? (
          <ErrorRetryCard
            title="Couldn't load Moments"
            message={feedError}
            onRetry={() => {
              setLoadingFeed(true);
              loadFeed();
            }}
          />
        ) : (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <strong style={{ fontSize: 16, color: 'var(--text-ink)' }}>Featured Topics</strong>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                {selectedTopic ? (
                  <button
                    onClick={() => setSelectedTopic('')}
                    style={{ background: 'none', border: 'none', color: 'var(--accent-royal)', fontWeight: 700, cursor: 'pointer', fontSize: 12 }}
                  >
                    Show all
                  </button>
                ) : null}
                <button
                  onClick={() => setCreateVisible(true)}
                  className="ap-tap"
                  style={{
                    background: 'linear-gradient(135deg, var(--accent-royal), var(--accent-royal-deep))',
                    border: 'none',
                    borderRadius: 999,
                    padding: '5px 12px',
                    color: '#fff',
                    fontSize: 11.5,
                    fontWeight: 700,
                    cursor: 'pointer',
                    boxShadow: '0 4px 10px rgba(37, 99, 235, 0.25)',
                  }}
                >
                  + Post
                </button>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 14 }}>
              {topics.map((t) => {
                const active = selectedTopic === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => setSelectedTopic(active ? '' : t.id)}
                    className="card-white ap-tap"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      padding: 9,
                      borderColor: active ? 'var(--accent-royal)' : 'var(--border-subtle)',
                      background: active ? 'var(--accent-royal-soft)' : 'var(--surface-card)',
                      color: 'var(--text-ink)',
                      textAlign: 'left',
                      cursor: 'pointer',
                    }}
                  >
                    <div
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: 11,
                        background: active ? 'var(--surface-card)' : 'var(--surface-muted)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 20,
                      }}
                    >
                      {t.icon}
                    </div>
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 700 }}>{t.label}</div>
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
                background: 'var(--surface-card)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 16,
                padding: '8px 12px',
                marginBottom: 12,
                boxShadow: 'var(--shadow-card)',
              }}
            >
              <Search size={15} color="var(--accent-royal)" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search user by UID or name..."
                style={{
                  flex: 1,
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-ink)',
                  fontSize: 13,
                  outline: 'none',
                }}
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 0 }}
                >
                  <X size={14} />
                </button>
              ) : null}
            </div>

            {searchQuery.trim() && searchUsers.length > 0 ? (
              <div className="no-scrollbar" style={{ display: 'flex', gap: 8, overflowX: 'auto', marginBottom: 12, padding: '8px 4px' }}>
                {searchUsers.map((su) => (
                  <button
                    key={su.id}
                    onClick={() => onOpenProfile?.(su.id)}
                    className="ap-tap"
                    style={{
                      flexShrink: 0,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      padding: '6px 10px',
                      borderRadius: 14,
                      background: 'var(--surface-card)',
                      border: '1px solid var(--accent-royal-border)',
                      color: 'var(--text-ink)',
                      boxShadow: 'var(--shadow-card)',
                      cursor: 'pointer',
                    }}
                  >
                    <AvatarDisplay avatarUrl={su.avatar_url} size={32} frameId={su.equipped_frame} userLevel={su.user_level} />
                    <div style={{ textAlign: 'left' }}>
                      <div style={{ fontSize: 12, fontWeight: 800 }}>
                        <VipName name={su.name} vipLevel={su.vip_level} uid={su.uid} />
                      </div>
                      <div style={{ fontSize: 10.5, color: 'var(--accent-royal)', fontWeight: 600 }}>UID: {su.custom_uid || su.uid}</div>
                    </div>
                  </button>
                ))}
              </div>
            ) : null}

            {posts.length === 0 ? (
              <div className="card-white ap-page-enter" style={{ textAlign: 'center', padding: 24, marginTop: 4 }}>
                <AuraIcon name="sparkles" size={38} />
                <div style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--text-ink)', marginTop: 8 }}>
                  No Moments Here Yet
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', margin: '4px 0 12px' }}>
                  Be the first to share a photo or party update with the community!
                </div>
                <button type="button" onClick={() => setCreateVisible(true)} className="royal-btn ap-tap" style={{ padding: '8px 18px', fontSize: 12.5 }}>
                  + Share First Moment
                </button>
              </div>
            ) : (
              posts.map((post) => (
                <div key={post.id} className="card-white" style={{ marginBottom: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: post.author_frame ? 16 : 10, marginBottom: 8 }}>
                    <button
                      type="button"
                      onClick={() => onOpenProfile?.(post.user_id)}
                      style={{ background: 'none', border: 'none', padding: post.author_frame ? '4px 6px 4px 6px' : 0, cursor: 'pointer', flexShrink: 0 }}
                    >
                      <AvatarDisplay
                        avatarUrl={post.author_avatar}
                        size={38}
                        fallback="🌟"
                        frameId={post.author_frame}
                        userLevel={post.author_level}
                        reserveFrameSpace
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenProfile?.(post.user_id)}
                      style={{ flex: 1, minWidth: 0, background: 'none', border: 'none', textAlign: 'left', padding: 0, color: 'inherit', cursor: 'pointer' }}
                    >
                      <div style={{ fontSize: 15, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap', color: 'var(--text-ink)' }}>
                        <VipName name={post.author_name} vipLevel={post.author_vip} uid={post.author_uid} />
                        {post.author_badge ? <BadgeChip badgeId={post.author_badge} compact /> : null}
                      </div>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 2 }}>
                        <span
                          style={{
                            display: 'inline-block',
                            background: 'var(--accent-royal-soft)',
                            color: 'var(--accent-royal)',
                            fontSize: 10,
                            fontWeight: 700,
                            padding: '1px 7px',
                            borderRadius: 8,
                          }}
                        >
                          {post.author_gender === 'female' ? '♀' : '♂'} {post.author_age}
                        </span>
                        {post.author_uid ? (
                          <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>UID: {post.author_uid}</span>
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
                          background: 'var(--danger-soft)',
                          border: '1px solid var(--danger)',
                          color: 'var(--danger)',
                          borderRadius: 10,
                          padding: '4px 6px',
                          cursor: 'pointer',
                        }}
                      >
                        <Trash2 size={13} />
                      </button>
                    ) : null}
                  </div>

                  <div style={{ fontSize: 14, lineHeight: 1.5, marginBottom: 10, color: 'var(--text-ink)' }}>{post.content}</div>

                  {post.image_url ? (
                    <div
                      style={{
                        borderRadius: 14,
                        overflow: 'hidden',
                        border: '1px solid var(--border-subtle)',
                        marginBottom: 10,
                        minHeight: 160,
                      }}
                    >
                      <SmartImage
                        src={resolveMediaUrl(post.image_url)}
                        alt="Moment"
                        skeletonRadius={14}
                        style={{ width: '100%', maxHeight: 260, objectFit: 'cover', display: 'block' }}
                      />
                    </div>
                  ) : (
                    <div
                      style={{
                        background: 'var(--accent-royal-soft)',
                        borderRadius: 12,
                        padding: '12px 14px',
                        border: '1px solid var(--accent-royal-border)',
                        color: 'var(--accent-royal)',
                        fontWeight: 700,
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
                      className="ap-tap"
                      style={{
                        background: 'none',
                        border: 'none',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 4,
                        fontSize: 13,
                        fontWeight: 700,
                        color: post.liked_by_me ? '#e11d48' : 'var(--text-muted)',
                        cursor: 'pointer',
                      }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', opacity: post.liked_by_me ? 1 : 0.45 }}>
                        <AuraIcon name="heart" size={15} />
                      </span>
                      <span>{post.likes_count}</span>
                    </button>
                    <button
                      onClick={() => openCommentsForPost(post)}
                      style={{
                        background: 'none',
                        border: 'none',
                        fontSize: 12,
                        fontWeight: 700,
                        color: 'var(--text-secondary)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 4,
                        cursor: 'pointer',
                      }}
                    >
                      <MessageCircle size={14} />
                      <span>{post.comments_count || 0}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenProfile?.(post.user_id)}
                      style={{
                        background: 'none',
                        border: 'none',
                        fontSize: 12,
                        fontWeight: 700,
                        color: 'var(--accent-royal)',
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
                        className="ap-tap"
                        style={{
                          marginLeft: 'auto',
                          background: 'linear-gradient(135deg, var(--accent-royal), var(--accent-royal-deep))',
                          border: 'none',
                          borderRadius: 16,
                          padding: '5px 13px',
                          fontSize: 12,
                          fontWeight: 700,
                          color: '#ffffff',
                          cursor: 'pointer',
                        }}
                      >
                        Chat
                      </button>
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </>
        )}
      </PullToRefresh>

      {createVisible ? (
        <div className="modal-backdrop" onClick={() => setCreateVisible(false)}>
          <form className="modal-card" onSubmit={handleCreatePost} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 10px', color: 'var(--text-ink)' }}>Share Moment</h3>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
              {(['Party', 'Family', 'CP Life', 'Game'] as const).map((t) => (
                <button
                  type="button"
                  key={t}
                  onClick={() => setPostTopic(t)}
                  style={{
                    padding: '5px 10px',
                    borderRadius: 14,
                    border: postTopic === t ? '1px solid transparent' : '1px solid var(--border-subtle)',
                    background: postTopic === t ? 'var(--accent-royal)' : 'var(--surface-muted)',
                    color: postTopic === t ? '#ffffff' : 'var(--text-secondary)',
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
                  background: 'var(--accent-royal-soft)',
                  border: '1px dashed var(--accent-royal)',
                  color: 'var(--accent-royal)',
                  borderRadius: 12,
                  padding: '8px 12px',
                  fontSize: 12,
                  fontWeight: 700,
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
                    style={{ width: 52, height: 52, objectFit: 'cover', borderRadius: 10, border: '1px solid var(--accent-royal)' }}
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
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--surface-muted)',
                  color: 'var(--text-ink)',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button type="submit" disabled={posting} className="royal-btn" style={{ flex: 1 }}>
                {posting ? 'Posting...' : 'Post Moment'}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {commentPost ? (
        <div className="modal-backdrop bottom" onClick={() => setCommentPost(null)}>
          <div
            className="modal-sheet"
            onClick={(e) => e.stopPropagation()}
            style={{ maxHeight: '76vh', display: 'flex', flexDirection: 'column', gap: 10 }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: 15, color: 'var(--text-ink)' }}>
                💬 Comments ({commentPost.comments_count || commentsList.length})
              </strong>
              <button
                type="button"
                onClick={() => setCommentPost(null)}
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: 18, cursor: 'pointer' }}
              >
                ×
              </button>
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', padding: '6px 10px', borderRadius: 10, background: 'var(--surface-muted)' }}>
              <strong>{commentPost.author_name}:</strong> {commentPost.content}
            </div>
            <div style={{ flex: 1, overflowY: 'auto', minHeight: 90, maxHeight: 260, display: 'flex', flexDirection: 'column', gap: 8 }}>
              {commentsLoading ? (
                <div style={{ fontSize: 12, color: 'var(--text-muted)', textAlign: 'center', padding: 16 }}>Loading comments...</div>
              ) : commentsList.length === 0 ? (
                <div style={{ fontSize: 12, color: 'var(--text-muted)', textAlign: 'center', padding: 16 }}>No comments yet. Say hello!</div>
              ) : (
                commentsList.map((c) => (
                  <div
                    key={c.id}
                    style={{
                      display: 'flex',
                      gap: 8,
                      alignItems: 'flex-start',
                      padding: '8px 10px',
                      borderRadius: 12,
                      background: 'var(--surface-muted)',
                    }}
                  >
                    <AvatarDisplay avatarUrl={c.author_avatar} size={28} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-ink)' }}>{c.author_name}</div>
                      <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', wordBreak: 'break-word' }}>{c.content}</div>
                    </div>
                  </div>
                ))
              )}
            </div>
            <form onSubmit={submitPostComment} style={{ display: 'flex', gap: 8 }}>
              <input
                className="input-sand"
                value={commentInput}
                onChange={(e) => setCommentInput(e.target.value)}
                placeholder="Write a comment..."
                style={{ flex: 1 }}
              />
              <button type="submit" disabled={commentBusy || !commentInput.trim()} className="royal-btn" style={{ padding: '8px 14px', fontSize: 12 }}>
                {commentBusy ? '...' : 'Send'}
              </button>
            </form>
          </div>
        </div>
      ) : null}

      <DailyCheckinModal
        visible={checkinVisible}
        onClose={() => setCheckinVisible(false)}
        streak={user.checkinStreak}
        checkedInToday={checkedInToday}
        onSuccess={() => {
          loadCheckinStatus();
          onRefreshUser();
        }}
      />
    </div>
  );
}
