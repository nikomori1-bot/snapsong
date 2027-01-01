import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View, type ListViewToken } from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAudio } from '../lib/audio';
import { showNotice } from '../lib/dialogs';
import { formatDay } from '../lib/israelTime';
import {
  errorMessage,
  fetchCommentCounts,
  fetchPostLikes,
  fetchProfileStats,
  supabase,
  togglePostLike,
  withPhotoUrls,
  type Post,
  type ProfileStats,
} from '../lib/supabase';
import { useTheme } from '../lib/theme';
import { CommentButton, CommentsSheet } from '../components/CommentsSheet';
import { ExpandableCaption } from '../components/ExpandableCaption';
import { LikeButton } from '../components/LikeButton';
import { MonthlyRecapModal } from '../components/MonthlyRecapModal';
import { PhotoViewerModal } from '../components/PhotoViewerModal';
import { SongRow } from '../components/SongRow';
import { StreakCalendarCard } from '../components/StreakCalendarCard';
import { Empty } from '../components/ui';
import { TAB_BAR_CLEARANCE, radius, space } from '../theme';

type Item = Post & { photoUrl?: string };

export function HistoryScreen({
  active,
  userId,
  refreshKey,
  onFriendAdded,
  onManagePost,
  onRefresh,
}: {
  active: boolean;
  userId: string;
  refreshKey: number;
  onFriendAdded?: () => void;
  onManagePost?: (post: Post & { photoUrl?: string }) => void;
  onRefresh?: () => Promise<void>;
}) {
  const { colors } = useTheme();
  const { play, stop } = useAudio();
  const insets = useSafeAreaInsets();
  const listRef = useRef<FlatList<Item>>(null);
  const [posts, setPosts] = useState<Item[]>([]);
  const [stats, setStats] = useState<ProfileStats | null>(null);
  const [commentCounts, setCommentCounts] = useState<Record<string, number>>({});
  const [likeCounts, setLikeCounts] = useState<Record<string, number>>({});
  const [likedIds, setLikedIds] = useState<Set<string>>(new Set());
  const [activeCommentPost, setActiveCommentPost] = useState<Item | null>(null);
  const [recapOpen, setRecapOpen] = useState(false);
  const [visibleIndex, setVisibleIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [{ data, error: qErr }, profileStats] = await Promise.all([
        supabase
          .from('posts')
          .select('*')
          .eq('user_id', userId)
          .order('post_date', { ascending: false })
          .limit(366),
        fetchProfileStats(userId),
      ]);
      if (qErr) throw qErr;
      const raw = (data ?? []) as Post[];
      const ids = raw.map((p) => p.id);
      const [hydrated, counts, likes] = await Promise.all([
        withPhotoUrls(raw),
        fetchCommentCounts(ids),
        fetchPostLikes(ids, userId),
      ]);
      setPosts(hydrated);
      setStats(profileStats);
      setCommentCounts(counts);
      setLikeCounts(likes.counts);
      setLikedIds(likes.likedIds);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    if (active) load();
  }, [active, load, refreshKey]);

  // Auto-play the song preview for whichever history post is currently in view.
  useEffect(() => {
    const p = posts[visibleIndex];
    if (active && p) play(`history-${p.id}`, p.preview_url);
    else if (!active) stop();
  }, [active, visibleIndex, posts, play, stop]);

  const onViewable = useRef(({ viewableItems }: { viewableItems: ListViewToken[] }) => {
    const first = viewableItems.find((v) => v.isViewable);
    if (first?.index != null) setVisibleIndex(first.index);
  }).current;

  const handleCountChange = useCallback((postId: string, count: number) => {
    setCommentCounts((prev) => ({ ...prev, [postId]: count }));
  }, []);

  const handleToggleLike = useCallback(
    async (postId: string) => {
      const wasLiked = likedIds.has(postId);
      setLikedIds((prev) => {
        const next = new Set(prev);
        if (wasLiked) next.delete(postId);
        else next.add(postId);
        return next;
      });
      setLikeCounts((prev) => ({
        ...prev,
        [postId]: Math.max(0, (prev[postId] ?? 0) + (wasLiked ? -1 : 1)),
      }));
      try {
        await togglePostLike(postId, userId, wasLiked);
      } catch (e) {
        // Revert optimistic update if the request fails
        setLikedIds((prev) => {
          const next = new Set(prev);
          if (wasLiked) next.add(postId);
          else next.delete(postId);
          return next;
        });
        setLikeCounts((prev) => ({
          ...prev,
          [postId]: Math.max(0, (prev[postId] ?? 0) + (wasLiked ? 1 : -1)),
        }));
        showNotice("Couldn't update like", errorMessage(e));
      }
    },
    [likedIds, userId],
  );

  const streak = stats?.current_streak ?? 0;
  const postedDates = useMemo(() => new Set(posts.map((p) => p.post_date)), [posts]);

  const handleSelectDate = useCallback(
    (isoDate: string) => {
      const idx = posts.findIndex((p) => p.post_date === isoDate);
      if (idx >= 0) {
        listRef.current?.scrollToIndex({ index: idx, animated: true, viewPosition: 0.1 });
        setVisibleIndex(idx);
      }
    },
    [posts],
  );

  return (
    <View style={[styles.screen, { paddingTop: insets.top + space(3), backgroundColor: colors.bg }]}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.text }]}>History</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(2) }}>
          <Pressable
            onPress={() => setRecapOpen(true)}
            style={({ pressed }) => [
              styles.countPill,
              { backgroundColor: colors.accentSoft, borderColor: colors.borderStrong },
              pressed && { opacity: 0.78 },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Open monthly recap"
          >
            <Text style={[styles.countPillText, { color: colors.accent }]}>Recap</Text>
          </Pressable>
          <View style={[styles.countPill, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.countPillText, { color: colors.text }]}>
              {posts.length} {posts.length === 1 ? 'post' : 'posts'}
            </Text>
          </View>
        </View>
      </View>
      <FlatList
        ref={listRef}
        data={posts}
        keyExtractor={(p) => p.id}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={{ itemVisiblePercentThreshold: 55 }}
        onScrollToIndexFailed={({ index, averageItemLength }) => {
          listRef.current?.scrollToOffset({ offset: index * averageItemLength + 280, animated: true });
        }}
        contentContainerStyle={{
          padding: space(4),
          paddingBottom: insets.bottom + TAB_BAR_CLEARANCE,
          gap: space(5),
          flexGrow: 1,
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              try {
                await Promise.all([load(), onRefresh?.()]);
              } finally {
                setRefreshing(false);
              }
            }}
            tintColor={colors.accent}
            colors={[colors.accent]}
          />
        }
        ListHeaderComponent={
          !loading ? (
            <StreakCalendarCard
              postedDates={postedDates}
              freezeDates={new Set(stats?.freeze_dates ?? [])}
              streak={streak}
              daysInApp={stats?.days_in_app ?? 1}
              totalPosts={stats?.total_posts ?? posts.length}
              onSelectDate={handleSelectDate}
            />
          ) : undefined
        }
        ListEmptyComponent={
          loading ? undefined : (
            <Empty
              title={error ? "Couldn't load your history" : 'No posts yet'}
              body={error ?? 'Every photo and song you share shows up here.'}
            />
          )
        }
        renderItem={({ item }) => (
          <HistoryCard
            post={item}
            commentCount={commentCounts[item.id] ?? 0}
            liked={likedIds.has(item.id)}
            likeCount={likeCounts[item.id] ?? 0}
            onToggleLike={() => handleToggleLike(item.id)}
            onOpenComments={() => setActiveCommentPost(item)}
            onManage={onManagePost ? () => onManagePost(item) : undefined}
          />
        )}
      />

      <MonthlyRecapModal
        visible={recapOpen}
        posts={posts}
        streak={streak}
        onClose={() => setRecapOpen(false)}
      />

      <CommentsSheet
        visible={!!activeCommentPost}
        postId={activeCommentPost?.id ?? null}
        postOwnerId={activeCommentPost?.user_id ?? null}
        currentUserId={userId}
        onClose={() => setActiveCommentPost(null)}
        onCountChange={handleCountChange}
        onFriendAdded={onFriendAdded}
      />
    </View>
  );
}

export function HistoryCard({
  post,
  commentCount = 0,
  liked = false,
  likeCount = 0,
  onToggleLike,
  onOpenComments,
  onManage,
}: {
  post: Item;
  commentCount?: number;
  liked?: boolean;
  likeCount?: number;
  onToggleLike?: () => void;
  onOpenComments?: () => void;
  onManage?: () => void;
}) {
  const { colors } = useTheme();
  const [viewerOpen, setViewerOpen] = useState(false);

  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={styles.cardHeader}>
        <Text style={[styles.date, { color: colors.textDim }]}>{formatDay(post.post_date)}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(2) }}>
          {onManage ? (
            <Pressable
              onPress={onManage}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel="Edit or delete post"
              style={({ pressed }) => [
                styles.manageBtn,
                { backgroundColor: colors.surfaceHigh, borderColor: colors.border },
                pressed && { opacity: 0.75 },
              ]}
            >
              <Text style={{ color: colors.text, fontSize: 12, fontWeight: '600' }}>Edit</Text>
            </Pressable>
          ) : null}
          {onToggleLike ? (
            <LikeButton liked={liked} count={likeCount} onPress={onToggleLike} />
          ) : null}
          {onOpenComments ? (
            <CommentButton count={commentCount} onPress={onOpenComments} compact />
          ) : null}
        </View>
      </View>
      <Pressable
        onPress={() => {
          if (post.photoUrl) setViewerOpen(true);
        }}
        style={[styles.photo, { backgroundColor: colors.bg, borderColor: colors.border }]}
        accessibilityRole="button"
        accessibilityLabel="Open photo"
      >
        {post.photoUrl ? (
          <Image
            source={{ uri: post.photoUrl, cacheKey: post.photo_path }}
            cachePolicy="memory-disk"
            style={StyleSheet.absoluteFill}
            contentFit="contain"
            transition={120}
          />
        ) : null}
      </Pressable>
      <SongRow
        playKey={`history-${post.id}`}
        trackName={post.track_name}
        artistName={post.artist_name}
        artworkUrl={post.artwork_url}
        previewUrl={post.preview_url}
        trackViewUrl={post.track_view_url}
      />
      <ExpandableCaption caption={post.caption} />

      <PhotoViewerModal
        visible={viewerOpen}
        photoUrl={post.photoUrl}
        cacheKey={post.photo_path}
        label={formatDay(post.post_date)}
        onClose={() => setViewerOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space(4),
    paddingBottom: space(2),
  },
  title: { fontSize: 32, fontWeight: '700', letterSpacing: -0.9 },
  countPill: {
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  countPillText: { fontSize: 12, fontWeight: '700' },
  manageBtn: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  card: {
    gap: space(3),
    borderRadius: 26,
    borderWidth: StyleSheet.hairlineWidth,
    padding: space(3),
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  date: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    paddingHorizontal: space(1),
  },
  photo: {
    width: '100%',
    aspectRatio: 4 / 5,
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
  },
});
