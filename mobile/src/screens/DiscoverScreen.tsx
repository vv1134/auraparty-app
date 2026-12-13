import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  TextInput,
  RefreshControl,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { OrnateHeader } from '../components/OrnateHeader';
import { DailyCheckinModal } from '../components/DailyCheckinModal';
import { COLORS, GRADIENTS } from '../theme/tokens';

interface TopicItem {
  id: string;
  label: string;
  icon: string;
  count: number;
}

interface PostRow {
  id: string;
  user_id: string;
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
  created_at: string;
}

export function DiscoverScreen({ navigation }: { navigation: any }) {
  const { user, refreshUser } = useAuth();
  const [tab, setTab] = useState<'following' | 'popular' | 'latest'>('popular');
  const [selectedTopic, setSelectedTopic] = useState<string>('');
  const [topics, setTopics] = useState<TopicItem[]>([]);
  const [posts, setPosts] = useState<PostRow[]>([]);
  const [refreshing, setRefreshing] = useState(false);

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

  const onRefresh = async () => {
    setRefreshing(true);
    await loadFeed().catch(() => {});
    setRefreshing(false);
  };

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

  const handleCreatePost = async () => {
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
    <View style={styles.root}>
      {/* Screenshot 8 Top Header: Following | Popular | Latest */}
      <OrnateHeader
        tabs={[
          { key: 'following', label: 'Following' },
          { key: 'popular', label: 'Popular' },
          { key: 'latest', label: 'Latest' },
        ]}
        activeTab={tab}
        onTabChange={(k) => setTab(k as any)}
        rightElement={
          <TouchableOpacity onPress={() => navigation.navigate('Message')}>
            <Text style={{ fontSize: 18 }}>🔔</Text>
          </TouchableOpacity>
        }
      />

      <ScrollView
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        contentContainerStyle={styles.scroll}
      >
        {/* Featured Topics 2x2 Grid matching Screenshot 8 */}
        <View style={styles.topicsHeader}>
          <Text style={styles.sectionTitle}>Featured Topics</Text>
          {selectedTopic ? (
            <TouchableOpacity onPress={() => setSelectedTopic('')}>
              <Text style={styles.clearFilter}>Show all</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        <View style={styles.topicsGrid}>
          {topics.map((t) => {
            const active = selectedTopic === t.id;
            return (
              <TouchableOpacity
                key={t.id}
                onPress={() => setSelectedTopic(active ? '' : t.id)}
                style={[styles.topicCard, active && styles.topicCardActive]}
              >
                <View style={styles.topicIconBox}>
                  <Text style={{ fontSize: 22 }}>{t.icon}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.topicTitle}>{t.label}</Text>
                  <Text style={styles.topicCount}>{t.count} posts</Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Feed Posts matching Screenshot 8 */}
        {posts.map((post) => (
          <View key={post.id} style={styles.postCard}>
            <View style={styles.postAuthorRow}>
              <View style={styles.avatarRing}>
                <Text style={{ fontSize: 24 }}>{post.author_avatar || '🌟'}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.authorName}>{post.author_name}</Text>
                <View style={styles.agePill}>
                  <Text style={styles.ageText}>
                    {post.author_gender === 'female' ? '♀' : '♂'} {post.author_age}
                  </Text>
                </View>
              </View>
              {post.author_vip > 0 ? (
                <LinearGradient colors={GRADIENTS.vipCard} style={styles.vipMini}>
                  <Text style={styles.vipMiniText}>VIP {post.author_vip}</Text>
                </LinearGradient>
              ) : null}
            </View>

            <Text style={styles.postText}>{post.content}</Text>

            <LinearGradient colors={['#104d36', '#062c1e']} style={styles.topicBanner}>
              <Text style={styles.topicBannerText}>✨ #{post.topic} Community Moment</Text>
            </LinearGradient>

            <View style={styles.postFooter}>
              <TouchableOpacity
                onPress={() => toggleLike(post.id)}
                style={styles.actionItem}
              >
                <Text style={{ fontSize: 16 }}>{post.liked_by_me ? '❤️' : '🤍'}</Text>
                <Text style={styles.actionCount}>{post.likes_count}</Text>
              </TouchableOpacity>

              <View style={styles.actionItem}>
                <Text style={{ fontSize: 16 }}>💬</Text>
                <Text style={styles.actionCount}>{post.comments_count}</Text>
              </View>

              <TouchableOpacity
                onPress={() => navigation.navigate('Message')}
                style={styles.chatPillBtn}
              >
                <Text style={styles.chatPillText}>💬 Chat</Text>
              </TouchableOpacity>
            </View>
          </View>
        ))}
      </ScrollView>

      {/* Floating Daily Check-in + Create Post Green/Gold "+" FAB */}
      <TouchableOpacity
        onPress={() => setCheckinVisible(true)}
        style={styles.floatingCheckin}
      >
        <Text style={{ fontSize: 26 }}>🎁</Text>
      </TouchableOpacity>

      <TouchableOpacity
        onPress={() => setCreateVisible(true)}
        style={styles.fabWrap}
        activeOpacity={0.85}
      >
        <LinearGradient colors={GRADIENTS.emeraldButton} style={styles.fab}>
          <Text style={styles.fabPlus}>＋</Text>
        </LinearGradient>
      </TouchableOpacity>

      <Modal
        visible={createVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setCreateVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Share Moment</Text>
            <View style={styles.topicPickRow}>
              {(['Party', 'Family', 'CP Life', 'Game'] as const).map((t) => (
                <TouchableOpacity
                  key={t}
                  onPress={() => setPostTopic(t)}
                  style={[styles.topicPickChip, postTopic === t && styles.topicPickActive]}
                >
                  <Text
                    style={[
                      styles.topicPickText,
                      postTopic === t && { color: COLORS.textDark },
                    ]}
                  >
                    #{t}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              value={postContent}
              onChangeText={setPostContent}
              multiline
              numberOfLines={4}
              placeholder="Write something for the community..."
              placeholderTextColor={COLORS.textMuted}
              style={styles.postInput}
            />
            <View style={styles.modalBtns}>
              <TouchableOpacity
                onPress={() => setCreateVisible(false)}
                style={styles.cancelBtn}
              >
                <Text style={{ fontWeight: '700', color: COLORS.textDark }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleCreatePost} style={{ flex: 1 }}>
                <LinearGradient colors={GRADIENTS.emeraldButton} style={styles.publishBtn}>
                  <Text style={{ color: '#fff', fontWeight: '800' }}>Post</Text>
                </LinearGradient>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <DailyCheckinModal
        visible={checkinVisible}
        onClose={() => setCheckinVisible(false)}
        streak={user?.checkinStreak || 0}
        checkedInToday={false}
        onSuccess={() => refreshUser().catch(() => {})}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bgLight },
  scroll: { padding: 12, paddingBottom: 100 },
  topicsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: COLORS.textDark },
  clearFilter: { fontSize: 12, color: COLORS.emeraldMid, fontWeight: '700' },
  topicsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  topicCard: {
    width: '48.5%',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.cardWhite,
    borderRadius: 12,
    padding: 8,
    borderWidth: 1,
    borderColor: COLORS.divider,
    gap: 8,
  },
  topicCardActive: {
    borderColor: COLORS.goldPrimary,
    backgroundColor: COLORS.sandstone,
  },
  topicIconBox: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: COLORS.sandstone,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topicTitle: { fontSize: 13, fontWeight: '800', color: COLORS.textDark },
  topicCount: { fontSize: 11, color: COLORS.textMuted },
  postCard: {
    backgroundColor: COLORS.cardWhite,
    borderRadius: 16,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.divider,
  },
  postAuthorRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  avatarRing: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: COLORS.sandstone,
    borderWidth: 2,
    borderColor: COLORS.goldPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  authorName: { fontSize: 15, fontWeight: '800', color: COLORS.textDark },
  agePill: {
    alignSelf: 'flex-start',
    backgroundColor: '#d9ecff',
    paddingHorizontal: 7,
    paddingVertical: 1,
    borderRadius: 8,
    marginTop: 2,
  },
  ageText: { fontSize: 10, color: '#1b5fa8', fontWeight: '700' },
  vipMini: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
  vipMiniText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  postText: { fontSize: 14, color: COLORS.textDark, lineHeight: 20, marginBottom: 10 },
  topicBanner: {
    borderRadius: 12,
    paddingVertical: 16,
    paddingHorizontal: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: COLORS.goldBorder,
  },
  topicBannerText: { color: COLORS.goldLight, fontWeight: '800', fontSize: 13 },
  postFooter: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  actionItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  actionCount: { fontSize: 13, color: COLORS.textMuted, fontWeight: '700' },
  chatPillBtn: {
    marginLeft: 'auto',
    backgroundColor: COLORS.goldLight,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.goldRich,
  },
  chatPillText: { fontSize: 12, fontWeight: '800', color: COLORS.textDark },
  floatingCheckin: {
    position: 'absolute',
    right: 18,
    bottom: 84,
    backgroundColor: COLORS.cardWhite,
    borderRadius: 24,
    padding: 8,
    borderWidth: 1.5,
    borderColor: COLORS.goldPrimary,
  },
  fabWrap: { position: 'absolute', right: 16, bottom: 20 },
  fab: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2.5,
    borderColor: COLORS.goldPrimary,
  },
  fabPlus: { color: '#fff', fontSize: 28, fontWeight: '800', lineHeight: 30 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 16,
    borderWidth: 2,
    borderColor: COLORS.goldPrimary,
  },
  modalTitle: { fontSize: 17, fontWeight: '800', color: COLORS.textDark, marginBottom: 10 },
  topicPickRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginBottom: 10 },
  topicPickChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: COLORS.sandstoneMuted,
  },
  topicPickActive: { backgroundColor: COLORS.goldPrimary },
  topicPickText: { fontSize: 12, fontWeight: '700', color: COLORS.textMuted },
  postInput: {
    backgroundColor: COLORS.sandstone,
    borderRadius: 12,
    padding: 12,
    minHeight: 90,
    textAlignVertical: 'top',
    color: COLORS.textDark,
    borderWidth: 1,
    borderColor: COLORS.goldBorder,
  },
  modalBtns: { flexDirection: 'row', gap: 10, marginTop: 12 },
  cancelBtn: {
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 18,
    backgroundColor: COLORS.sandstoneMuted,
  },
  publishBtn: { borderRadius: 18, paddingVertical: 11, alignItems: 'center' },
});
