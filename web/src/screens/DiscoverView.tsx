import { useCallback, useEffect, useState } from 'react';
import { Bell, Plus } from 'lucide-react';
import { apiRequest } from '../api';
import { OrnateHeader } from '../components/OrnateHeader';
import { DailyCheckinModal } from '../components/DailyCheckinModal';
import { AvatarDisplay } from '../components/AvatarDisplay';
import { UserProfile } from '../types';

interface TopicItem {
  id: string;
  label: string;
  icon: string;
  count: number;
}

interface PostRow {
  id: string;
  author_name: string;
  author_avatar: string;
  author_gender: string;
  author_age: number;
  author_vip: number;
  topic: string;
  content: string;
  likes_count: number;
  comments_count: number;
  liked_by_me: number;
}

interface DiscoverViewProps {
  user: UserProfile;
  onRefreshUser: () => void;
  onOpenMessages: () => void;
}

export function DiscoverView({ user, onRefreshUser, onOpenMessages }: DiscoverViewProps) {
  const [tab, setTab] = useState<'following' | 'popular' | 'latest'>('popular');
  const [selectedTopic, setSelectedTopic] = useState('');
  const [topics, setTopics] = useState<TopicItem[]>([]);
  const [posts, setPosts] = useState<PostRow[]>([]);
  const [createVisible, setCreateVisible] = useState(false);
  const [postContent, setPostContent] = useState('');
  const [postTopic, setPostTopic] = useState<'Party' | 'Family' | 'CP Life' | 'Game'>('Party');
  const [checkinVisible, setCheckinVisible] = useState(false);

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
    if (!postContent.trim()) return;
    await apiRequest('/api/discover/posts', {
      method: 'POST',
      body: { topic: postTopic, content: postContent.trim() },
    });
    setCreateVisible(false);
    setPostContent('');
    await loadFeed();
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

      <div className="scroll-area" style={{ padding: '12px 12px 96px' }}>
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
                  borderColor: active ? 'var(--gold-primary)' : 'var(--divider)',
                  background: active ? 'rgba(245,194,66,0.18)' : 'rgba(20, 26, 52, 0.85)',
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

        {posts.map((post) => (
          <div key={post.id} className="card-white" style={{ marginBottom: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
              <div
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: '50%',
                  background: 'var(--sandstone)',
                  border: '2px solid var(--gold-primary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                }}
              >
                <AvatarDisplay avatarUrl={post.author_avatar} size={44} fallback="🌟" />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 15, fontWeight: 800 }}>{post.author_name}</div>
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
              </div>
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
            </div>

            <div style={{ fontSize: 14, lineHeight: 1.45, marginBottom: 10 }}>{post.content}</div>

            <div
              style={{
                background: 'linear-gradient(135deg, #104d36 0%, #062c1e 100%)',
                borderRadius: 12,
                padding: '14px',
                border: '1px solid var(--gold-border)',
                color: 'var(--gold-light)',
                fontWeight: 800,
                fontSize: 13,
                marginBottom: 10,
              }}
            >
              ✨ #{post.topic} Community Moment
            </div>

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
                <span>{post.liked_by_me ? '❤️' : '🤍'}</span>
                <span>{post.likes_count}</span>
              </button>
              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-muted)' }}>
                💬 {post.comments_count}
              </div>
              <button
                onClick={onOpenMessages}
                style={{
                  marginLeft: 'auto',
                  background: 'var(--gold-light)',
                  border: '1px solid var(--gold-rich)',
                  borderRadius: 16,
                  padding: '5px 12px',
                  fontSize: 12,
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                💬 Chat
              </button>
            </div>
          </div>
        ))}
      </div>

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
          fontSize: 22,
          cursor: 'pointer',
        }}
      >
        🎁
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
              rows={4}
              value={postContent}
              onChange={(e) => setPostContent(e.target.value)}
              placeholder="Write something for the community..."
              required
            />
            <div style={{ display: 'flex', gap: 10, marginTop: 12 }}>
              <button
                type="button"
                onClick={() => setCreateVisible(false)}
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
                Post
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
