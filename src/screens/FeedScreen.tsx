import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type ListViewToken,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { BlurTargetView } from 'expo-blur';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useAudio } from '../lib/audio';
import { formatDay, israelDate, israelHourOn } from '../lib/israelTime';
import {
  errorMessage,
  fetchCommentCounts,
  fetchPostLikes,
  supabase,
  togglePostLike,
  withPhotoUrls,
  type PostWithAuthor,
  type Profile,
} from '../lib/supabase';
import { useTheme } from '../lib/theme';
import { BlurTargetContextProvider, GlassView } from '../components/GlassView';
import { CommentsSheet } from '../components/CommentsSheet';
import { DirectMessageSheet, SendIcon } from '../components/DirectMessageSheet';
import { ExpandableCaption } from '../components/ExpandableCaption';
import { FriendHistorySheet } from '../components/FriendHistorySheet';
import { LikeButton } from '../components/LikeButton';
import { PhotoViewerModal } from '../components/PhotoViewerModal';
import { SongRow } from '../components/SongRow';
import { Avatar, Button, Empty } from '../components/ui';
import { TAB_BAR_CLEARANCE, radius, space } from '../theme';

type DayGroup = { date: string; posts: PostWithAuthor[] };
type SlideEntry =
  | { id: string; sentinel?: false; post: PostWithAuthor }
  | { id: string; sentinel: true };

function daysAgoIso(n: number): string {
  return israelDate(israelHourOn(-n, 12));
}

function dayLabel(iso: string, todayIso: string): string {
  if (iso === todayIso) return 'Today';
  const [ty, tm, td] = todayIso.split('-').map(Number);
  const [y, m, d] = iso.split('-').map(Number);
  const diffDays = Math.round(
    (Date.UTC(ty, tm - 1, td) - Date.UTC(y, m - 1, d)) / 86_400_000,
  );
  if (diffDays === 1) return 'Yesterday';
  if (diffDays >= 2 && diffDays <= 6) return `${diffDays} days ago`;
  return formatDay(iso);
}

function FeedSlide({
  item,
  width,
  height,
  topInset,
  bottomInset,
  hasProgressBars,
  dateBadge,
  postedToday,
  isMine,
  isCurrent,
  commentCount,
  liked,
  likeCount,
  onToggleLike,
  onOpenComments,
  onReplyPrivately,
  onOpenPhoto,
  onOpenProfile,
  onEditMyPost,
  onGoPost,
}: {
  item: PostWithAuthor;
  width: number;
  height: number;
  topInset: number;
  bottomInset: number;
  hasProgressBars: boolean;
  dateBadge?: string | null;
  postedToday: boolean;
  isMine: boolean;
  isCurrent: boolean;
  commentCount: number;
  liked: boolean;
  likeCount: number;
  onToggleLike: () => void;
  onOpenComments: () => void;
  onReplyPrivately?: () => void;
  onOpenPhoto: () => void;
  onOpenProfile?: () => void;
  onEditMyPost?: () => void;
  onGoPost: () => void;
}) {
  const { colors } = useTheme();
  const slideTargetRef = useRef<ComponentRef<typeof View> | null>(null);
  const [imgLoaded, setImgLoaded] = useState(false);
  const lastTapRef = useRef(0);
  const singleTapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const heartScale = useRef(new Animated.Value(0)).current;
  const heartOpacity = useRef(new Animated.Value(0)).current;

  function triggerHeartPop() {
    heartScale.setValue(0.35);
    heartOpacity.setValue(1);
    Animated.sequence([
      Animated.spring(heartScale, {
        toValue: 1.15,
        friction: 4,
        tension: 120,
        useNativeDriver: true,
      }),
      Animated.parallel([
        Animated.timing(heartOpacity, {
          toValue: 0,
          duration: 320,
          useNativeDriver: true,
        }),
        Animated.timing(heartScale, {
          toValue: 1.35,
          duration: 320,
          useNativeDriver: true,
        }),
      ]),
    ]).start();
  }

  function handlePhotoPress() {
    const now = Date.now();
    if (now - lastTapRef.current < 260) {
      if (singleTapTimer.current) {
        clearTimeout(singleTapTimer.current);
        singleTapTimer.current = null;
      }
      lastTapRef.current = 0;
      triggerHeartPop();
      if (!liked) onToggleLike();
      return;
    }
    lastTapRef.current = now;
    singleTapTimer.current = setTimeout(() => {
      singleTapTimer.current = null;
      onOpenPhoto();
    }, 260);
  }

  const onAccent = colors.accentText;

  return (
    <View style={{ width, height, backgroundColor: '#000000' }}>
      {/* Per-slide BlurTargetView so capsules blur this exact photo smoothly. */}
      <BlurTargetView ref={slideTargetRef} style={StyleSheet.absoluteFill}>
        {!imgLoaded ? (
          <View style={styles.loader}>
            <ActivityIndicator color={colors.accent} size="small" />
          </View>
        ) : null}

        {item.photoUrl ? (
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={handlePhotoPress}
            accessibilityRole="button"
            accessibilityLabel="Open photo or double-tap to like"
          >
            <Image
              source={{ uri: item.photoUrl, cacheKey: item.photo_path }}
              cachePolicy="memory-disk"
              priority={isCurrent ? 'high' : 'normal'}
              style={StyleSheet.absoluteFill}
              contentFit="contain"
              transition={120}
              onLoad={() => setImgLoaded(true)}
            />
          </Pressable>
        ) : null}

        <Animated.View
          pointerEvents="none"
          style={[
            styles.heartPopWrap,
            { opacity: heartOpacity, transform: [{ scale: heartScale }] },
          ]}
        >
          <Svg width={92} height={92} viewBox="0 0 24 24" fill="none">
            <Path
              d="M12 20.5S4 15.2 4 9.5A4.6 4.6 0 0 1 8.6 5c1.5 0 2.7.7 3.4 1.9A3.9 3.9 0 0 1 15.4 5 4.6 4.6 0 0 1 20 9.5c0 5.7-8 11-8 11Z"
              fill="#FF375F"
              stroke="#FFFFFF"
              strokeWidth={1.2}
            />
          </Svg>
        </Animated.View>

        <View pointerEvents="none" style={styles.topScrim}>
          <Svg width="100%" height={140} viewBox="0 0 100 140" preserveAspectRatio="none">
            <Defs>
              <LinearGradient id="topGrad" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor="#000000" stopOpacity="0.56" />
                <Stop offset="1" stopColor="#000000" stopOpacity="0" />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100" height="140" fill="url(#topGrad)" />
          </Svg>
        </View>
        <View pointerEvents="none" style={styles.bottomScrim}>
          <Svg width="100%" height={240} viewBox="0 0 100 240" preserveAspectRatio="none">
            <Defs>
              <LinearGradient id="botGrad" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor="#000000" stopOpacity="0" />
                <Stop offset="1" stopColor="#000000" stopOpacity="0.72" />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100" height="240" fill="url(#botGrad)" />
          </Svg>
        </View>
      </BlurTargetView>

      <BlurTargetContextProvider targetRef={slideTargetRef}>
        <View style={[styles.top, { top: topInset + (hasProgressBars ? 20 : 12) }]}>
          <GlassView borderRadius={radius.pill} overMedia intensity={28} style={{ flexShrink: 1, minWidth: 0 }}>
            <Pressable
              disabled={!onOpenProfile}
              onPress={onOpenProfile}
              style={({ pressed }) => [styles.authorCapsule, pressed && onOpenProfile && { opacity: 0.78 }]}
              accessibilityRole={onOpenProfile ? 'button' : undefined}
              accessibilityLabel={onOpenProfile ? `View ${item.author?.display_name ?? 'friend'} profile` : undefined}
            >
              <Avatar url={item.author?.avatar_url} name={item.author?.display_name ?? '?'} size={30} />
              <Text style={styles.authorName} numberOfLines={1}>
                {item.author?.display_name ?? 'Friend'}
              </Text>
              {isMine ? (
                <View style={[styles.youPill, { backgroundColor: colors.accent }]}>
                  <Text style={[styles.youText, { color: onAccent }]}>You</Text>
                </View>
              ) : null}
            </Pressable>
          </GlassView>

          <View style={styles.topRight}>
            {!postedToday ? (
              <Pressable
                onPress={onGoPost}
                style={({ pressed }) => [
                  styles.postPill,
                  { backgroundColor: colors.accent },
                  pressed && { opacity: 0.85 },
                ]}
                hitSlop={6}
              >
                <Text style={[styles.postText, { color: onAccent }]}>+ Post</Text>
              </Pressable>
            ) : null}

            <GlassView borderRadius={radius.pill} overMedia intensity={28}>
              <LikeButton
                liked={liked}
                count={likeCount}
                onPress={onToggleLike}
                overMedia
              />
            </GlassView>

            <GlassView borderRadius={radius.pill} overMedia intensity={28}>
              <Pressable
                onPress={onOpenComments}
                style={({ pressed }) => [styles.commentCapsule, pressed && { opacity: 0.78 }]}
                accessibilityRole="button"
                accessibilityLabel={`Comments (${commentCount})`}
                hitSlop={6}
              >
                <Svg width={15} height={15} viewBox="0 0 24 24" fill="none">
                  <Path
                    d="M20 12c0 3.9-3.6 7-8 7-1.1 0-2.1-.2-3-.5L4 20l1.3-3.6A6.5 6.5 0 0 1 4 12c0-3.9 3.6-7 8-7s8 3.1 8 7Z"
                    stroke="#FFFFFF"
                    strokeWidth={2}
                    strokeLinejoin="round"
                  />
                </Svg>
                <Text style={styles.commentCount}>{commentCount}</Text>
              </Pressable>
            </GlassView>

            {onEditMyPost ? (
              <GlassView borderRadius={radius.pill} overMedia intensity={28}>
                <Pressable
                  onPress={onEditMyPost}
                  style={({ pressed }) => [styles.replyCapsule, pressed && { opacity: 0.78 }]}
                  accessibilityRole="button"
                  accessibilityLabel="Edit or delete post"
                  hitSlop={6}
                >
                  <Svg width={15} height={15} viewBox="0 0 24 24" fill="none">
                    <Path
                      d="M5 12h.01M12 12h.01M19 12h.01"
                      stroke="#FFFFFF"
                      strokeWidth={3}
                      strokeLinecap="round"
                    />
                  </Svg>
                </Pressable>
              </GlassView>
            ) : null}

            {onReplyPrivately ? (
              <GlassView borderRadius={radius.pill} overMedia intensity={28}>
                <Pressable
                  onPress={onReplyPrivately}
                  style={({ pressed }) => [styles.replyCapsule, pressed && { opacity: 0.78 }]}
                  accessibilityRole="button"
                  accessibilityLabel="Reply privately"
                  hitSlop={6}
                >
                  <SendIcon color="#FFFFFF" size={14} />
                </Pressable>
              </GlassView>
            ) : null}
          </View>
        </View>

        {dateBadge ? (
          <View pointerEvents="none" style={[styles.dateBadgeWrap, { top: topInset + (hasProgressBars ? 66 : 58) }]}>
            <GlassView borderRadius={radius.pill} overMedia intensity={28}>
              <Text style={styles.dateBadgeText}>{dateBadge}</Text>
            </GlassView>
          </View>
        ) : null}

        <View style={[styles.bottom, { bottom: Math.max(bottomInset, 12) + 74 }]}>
          <SongRow
            playKey={item.id}
            trackName={item.track_name}
            artistName={item.artist_name}
            artworkUrl={item.artwork_url}
            previewUrl={item.preview_url}
            trackViewUrl={item.track_view_url}
            overMedia
          />
          <ExpandableCaption caption={item.caption} overMedia />
        </View>
      </BlurTargetContextProvider>
    </View>
  );
}

function DayFeedPage({
  day,
  todayIso,
  width,
  height,
  topInset,
  bottomInset,
  isDayActive,
  visiblePostIndex,
  onChangePostIndex,
  postedToday,
  userId,
  commentCounts,
  likeCounts,
  likedIds,
  onToggleLike,
  onOpenComments,
  onReplyPrivately,
  onOpenPhoto,
  onOpenProfile,
  onManagePost,
  onGoPost,
}: {
  day: DayGroup;
  todayIso: string;
  width: number;
  height: number;
  topInset: number;
  bottomInset: number;
  isDayActive: boolean;
  visiblePostIndex: number;
  onChangePostIndex: (index: number) => void;
  postedToday: boolean;
  userId: string;
  commentCounts: Record<string, number>;
  likeCounts: Record<string, number>;
  likedIds: Set<string>;
  onToggleLike: (postId: string) => void;
  onOpenComments: (post: PostWithAuthor) => void;
  onReplyPrivately: (post: PostWithAuthor) => void;
  onOpenPhoto: (post: PostWithAuthor) => void;
  onOpenProfile: (post: PostWithAuthor) => void;
  onManagePost?: (post: PostWithAuthor) => void;
  onGoPost: () => void;
}) {
  const { colors } = useTheme();
  const listRef = useRef<FlatList<SlideEntry>>(null);
  const jumpingRef = useRef(false);

  const entries: SlideEntry[] = useMemo(
    () => [
      ...day.posts.map((post) => ({ id: post.id, post })),
      { id: `__next_tab__-${day.date}`, sentinel: true },
    ],
    [day],
  );

  const handleMomentumEnd = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (width <= 0) return;
      const idx = Math.round(e.nativeEvent.contentOffset.x / width);
      if (idx >= day.posts.length) {
        if (jumpingRef.current) return;
        jumpingRef.current = true;
        onGoPost();
        // Reset back to the last real post so swiping back to Today lands cleanly on it.
        const lastIdx = Math.max(0, day.posts.length - 1);
        setTimeout(() => {
          listRef.current?.scrollToOffset({ offset: lastIdx * width, animated: false });
          onChangePostIndex(lastIdx);
          jumpingRef.current = false;
        }, 180);
        return;
      }
      onChangePostIndex(Math.max(0, idx));
    },
    [width, day.posts.length, onGoPost, onChangePostIndex],
  );

  const badge = day.date === todayIso ? null : dayLabel(day.date, todayIso);

  return (
    <View style={{ width, height, backgroundColor: '#000000' }}>
      <FlatList
        ref={listRef}
        data={entries}
        keyExtractor={(e) => e.id}
        horizontal
        pagingEnabled
        nestedScrollEnabled
        showsHorizontalScrollIndicator={false}
        windowSize={3}
        initialNumToRender={2}
        maxToRenderPerBatch={2}
        onMomentumScrollEnd={handleMomentumEnd}
        getItemLayout={(_, index) => ({
          length: width,
          offset: width * index,
          index,
        })}
        renderItem={({ item, index }) => {
          if (item.sentinel) {
            return (
              <View style={[styles.sentinelSlide, { width, height, backgroundColor: colors.bg }]}>
                <View style={[styles.sentinelPill, { borderColor: colors.borderStrong, backgroundColor: colors.surface }]}>
                  <Text style={[styles.sentinelText, { color: colors.text }]}>Post →</Text>
                </View>
              </View>
            );
          }
          const post = item.post;
          return (
            <FeedSlide
              item={post}
              width={width}
              height={height}
              topInset={topInset}
              bottomInset={bottomInset}
              hasProgressBars={day.posts.length > 1}
              dateBadge={badge}
              postedToday={postedToday}
              isMine={post.user_id === userId}
              isCurrent={isDayActive && Math.abs(index - visiblePostIndex) <= 1}
              commentCount={commentCounts[post.id] ?? 0}
              liked={likedIds.has(post.id)}
              likeCount={likeCounts[post.id] ?? 0}
              onToggleLike={() => onToggleLike(post.id)}
              onOpenComments={() => onOpenComments(post)}
              onReplyPrivately={
                post.user_id !== userId && post.author ? () => onReplyPrivately(post) : undefined
              }
              onOpenPhoto={() => onOpenPhoto(post)}
              onOpenProfile={
                post.user_id !== userId && post.author ? () => onOpenProfile(post) : undefined
              }
              onEditMyPost={
                post.user_id === userId && onManagePost ? () => onManagePost(post) : undefined
              }
              onGoPost={onGoPost}
            />
          );
        }}
      />

      {day.posts.length > 1 ? (
        <View pointerEvents="none" style={[styles.progressRow, { top: topInset + 8 }]}>
          {day.posts.map((p, i) => (
            <View
              key={p.id}
              style={[
                styles.progressSeg,
                {
                  backgroundColor:
                    i === visiblePostIndex ? '#FFFFFF' : 'rgba(255,255,255,0.30)',
                },
              ]}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

export function FeedScreen({
  active,
  userId,
  refreshKey,
  postedToday,
  onGoPost,
  onGoFriends,
  onFriendAdded,
  onManagePost,
  onRefresh,
}: {
  active: boolean;
  userId: string;
  refreshKey: number;
  postedToday: boolean;
  onGoPost: () => void;
  onGoFriends: () => void;
  onFriendAdded?: () => void;
  onManagePost?: (post: PostWithAuthor) => void;
  onRefresh?: () => Promise<void>;
}) {
  const { colors } = useTheme();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [pageSize, setPageSize] = useState({ width: windowWidth, height: windowHeight });
  const [posts, setPosts] = useState<PostWithAuthor[]>([]);
  const [todayIso, setTodayIso] = useState(() => israelDate());
  const [commentCounts, setCommentCounts] = useState<Record<string, number>>({});
  const [likeCounts, setLikeCounts] = useState<Record<string, number>>({});
  const [likedIds, setLikedIds] = useState<Set<string>>(new Set());
  const [givenCardIds, setGivenCardIds] = useState<Set<string>>(new Set());
  const [receivedCardIds, setReceivedCardIds] = useState<Set<string>>(new Set());
  const [activeCommentPost, setActiveCommentPost] = useState<PostWithAuthor | null>(null);
  const [viewerPost, setViewerPost] = useState<PostWithAuthor | null>(null);
  const [activeFriend, setActiveFriend] = useState<Profile | null>(null);
  const [dmTarget, setDmTarget] = useState<{ friend: Profile; post: PostWithAuthor } | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [visibleDayIndex, setVisibleDayIndex] = useState(0);
  const [visiblePostByDay, setVisiblePostByDay] = useState<Record<string, number>>({});
  const { play, stop } = useAudio();

  const dayGroups: DayGroup[] = useMemo(() => {
    const map = new Map<string, PostWithAuthor[]>();
    for (const p of posts) {
      const list = map.get(p.post_date);
      if (list) list.push(p);
      else map.set(p.post_date, [p]);
    }
    return Array.from(map.entries())
      .sort((a, b) => (a[0] < b[0] ? 1 : -1))
      .map(([date, list]) => ({ date, posts: list }));
  }, [posts]);

  const load = useCallback(async () => {
    setError(null);
    try {
      const today = israelDate();
      const weekStart = daysAgoIso(6);
      setTodayIso(today);
      const [pRes, cRes] = await Promise.all([
        supabase
          .from('posts')
          .select('*, author:profiles!posts_user_id_fkey(display_name, avatar_url)')
          .gte('post_date', weekStart)
          .order('post_date', { ascending: false })
          .order('created_at', { ascending: false }),
        supabase.from('access_cards').select('owner_id, viewer_id'),
      ]);
      if (pRes.error) throw pRes.error;
      const raw = (pRes.data ?? []) as PostWithAuthor[];
      const ids = raw.map((p) => p.id);
      const [hydrated, counts, likes] = await Promise.all([
        withPhotoUrls(raw),
        fetchCommentCounts(ids),
        fetchPostLikes(ids, userId),
      ]);
      setPosts(hydrated);
      setCommentCounts(counts);
      setLikeCounts(likes.counts);
      setLikedIds(likes.likedIds);

      const given = new Set<string>();
      const received = new Set<string>();
      for (const row of (cRes.data ?? []) as { owner_id: string; viewer_id: string }[]) {
        if (row.owner_id === userId) given.add(row.viewer_id);
        if (row.viewer_id === userId) received.add(row.owner_id);
      }
      setGivenCardIds(given);
      setReceivedCardIds(received);

      const urls = hydrated.map((p) => p.photoUrl).filter((u): u is string => !!u);
      if (urls.length > 0) {
        Image.prefetch(urls, 'memory-disk').catch(() => {});
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [userId]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all([load(), onRefresh?.()]);
    } finally {
      setRefreshing(false);
    }
  }, [load, onRefresh]);

  useEffect(() => {
    if (active) load();
  }, [active, load, refreshKey]);

  useEffect(() => {
    const day = dayGroups[visibleDayIndex];
    const postIdx = day ? (visiblePostByDay[day.date] ?? 0) : 0;
    const p = day?.posts[postIdx];
    if (active && p && !activeFriend) play(p.id, p.preview_url);
    else if (!active) stop();
  }, [active, visibleDayIndex, visiblePostByDay, dayGroups, activeFriend, play, stop]);

  const onViewableDays = useRef(({ viewableItems }: { viewableItems: ListViewToken[] }) => {
    const first = viewableItems.find((v) => v.isViewable);
    if (first?.index != null) setVisibleDayIndex(first.index);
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
        Alert.alert("Couldn't update like", errorMessage(e));
      }
    },
    [likedIds, userId],
  );

  async function toggleAccessCard(friend: Profile) {
    const hasGiven = givenCardIds.has(friend.id);
    if (hasGiven) {
      const { error: err } = await supabase
        .from('access_cards')
        .delete()
        .eq('owner_id', userId)
        .eq('viewer_id', friend.id);
      if (err) {
        Alert.alert("Couldn't update Access Card", errorMessage(err));
        return;
      }
      setGivenCardIds((prev) => {
        const next = new Set(prev);
        next.delete(friend.id);
        return next;
      });
    } else {
      const { error: err } = await supabase
        .from('access_cards')
        .insert({ owner_id: userId, viewer_id: friend.id });
      if (err) {
        Alert.alert("Couldn't update Access Card", errorMessage(err));
        return;
      }
      setGivenCardIds((prev) => new Set([...prev, friend.id]));
    }
  }

  if (loading) {
    return (
      <View style={[styles.screen, styles.loader, { backgroundColor: '#000000' }]}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  if (error) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.bg, paddingBottom: insets.bottom + TAB_BAR_CLEARANCE }]}>
        <Empty title="Couldn't load today's posts" body={error}>
          <Button label="Try again" onPress={load} variant="secondary" />
        </Empty>
      </View>
    );
  }

  if (dayGroups.length === 0) {
    return (
      <ScrollView
        style={[styles.screen, { backgroundColor: colors.bg }]}
        contentContainerStyle={{
          flexGrow: 1,
          paddingTop: insets.top,
          paddingBottom: insets.bottom + TAB_BAR_CLEARANCE,
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.accent}
            colors={[colors.accent]}
          />
        }
      >
        <Empty
          title="No posts yet today"
          body="Posts reset at midnight Israel time. Share yours or add friends to get started."
        >
          {!postedToday ? <Button label="Post yours" onPress={onGoPost} /> : null}
          <Button label="Add friends" onPress={onGoFriends} variant="secondary" style={{ marginTop: space(3) }} />
          <Button label="Refresh" onPress={handleRefresh} variant="ghost" style={{ marginTop: space(1) }} />
        </Empty>
      </ScrollView>
    );
  }

  return (
    <View
      style={[styles.screen, { backgroundColor: '#000000' }]}
      onLayout={(e) =>
        setPageSize({
          width: e.nativeEvent.layout.width,
          height: e.nativeEvent.layout.height,
        })
      }
    >
      <FlatList
        data={dayGroups}
        keyExtractor={(d) => d.date}
        pagingEnabled
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled
        windowSize={3}
        initialNumToRender={2}
        maxToRenderPerBatch={2}
        onViewableItemsChanged={onViewableDays}
        viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor="#FFFFFF"
            colors={[colors.accent]}
          />
        }
        getItemLayout={(_, index) => ({
          length: pageSize.height,
          offset: pageSize.height * index,
          index,
        })}
        renderItem={({ item: day, index: dayIndex }) => (
          <DayFeedPage
            day={day}
            todayIso={todayIso}
            width={pageSize.width}
            height={pageSize.height}
            topInset={insets.top}
            bottomInset={insets.bottom}
            isDayActive={dayIndex === visibleDayIndex}
            visiblePostIndex={visiblePostByDay[day.date] ?? 0}
            onChangePostIndex={(idx) =>
              setVisiblePostByDay((prev) =>
                prev[day.date] === idx ? prev : { ...prev, [day.date]: idx },
              )
            }
            postedToday={postedToday}
            userId={userId}
            commentCounts={commentCounts}
            likeCounts={likeCounts}
            likedIds={likedIds}
            onToggleLike={handleToggleLike}
            onOpenComments={setActiveCommentPost}
            onReplyPrivately={(post) => {
              if (!post.author) return;
              setDmTarget({
                friend: {
                  id: post.user_id,
                  display_name: post.author.display_name,
                  avatar_url: post.author.avatar_url,
                  friend_code: '',
                },
                post,
              });
            }}
            onOpenPhoto={(post) => {
              if (post.photoUrl) setViewerPost(post);
            }}
            onOpenProfile={(post) => {
              if (!post.author) return;
              setActiveFriend({
                id: post.user_id,
                display_name: post.author.display_name,
                avatar_url: post.author.avatar_url,
                friend_code: '',
              });
            }}
            onManagePost={onManagePost}
            onGoPost={onGoPost}
          />
        )}
      />

      <PhotoViewerModal
        visible={!!viewerPost}
        photoUrl={viewerPost?.photoUrl}
        cacheKey={viewerPost?.photo_path}
        label={viewerPost?.author?.display_name ?? 'Photo'}
        onClose={() => setViewerPost(null)}
      />

      <FriendHistorySheet
        visible={!!activeFriend}
        friend={activeFriend}
        currentUserId={userId}
        gaveCard={activeFriend ? givenCardIds.has(activeFriend.id) : false}
        hasCardFromThem={activeFriend ? receivedCardIds.has(activeFriend.id) : false}
        onToggleCard={toggleAccessCard}
        onClose={() => setActiveFriend(null)}
      />

      <DirectMessageSheet
        visible={!!dmTarget}
        friend={dmTarget?.friend ?? null}
        currentUserId={userId}
        initialReplyPost={dmTarget?.post ?? null}
        onClose={() => setDmTarget(null)}
      />

      <CommentsSheet
        visible={!!activeCommentPost}
        postId={activeCommentPost?.id ?? null}
        postOwnerId={activeCommentPost?.user_id ?? null}
        currentUserId={userId}
        onClose={() => setActiveCommentPost(null)}
        onCountChange={handleCountChange}
        onFriendAdded={() => {
          onFriendAdded?.();
          load();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  loader: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heartPopWrap: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topScrim: { position: 'absolute', top: 0, left: 0, right: 0, height: 140 },
  bottomScrim: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 240 },
  progressRow: {
    position: 'absolute',
    left: 16,
    right: 16,
    flexDirection: 'row',
    gap: 5,
  },
  progressSeg: {
    flex: 1,
    height: 3.5,
    borderRadius: 2,
  },
  top: {
    position: 'absolute',
    left: 14,
    right: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  authorCapsule: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
    paddingLeft: 4,
    paddingRight: 12,
    position: 'relative',
    zIndex: 1,
  },
  authorName: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: -0.2,
    flexShrink: 1,
  },
  youPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radius.pill,
  },
  youText: { fontSize: 11, fontWeight: '700' },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 0 },
  postPill: {
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  postText: { fontSize: 12, fontWeight: '700' },
  commentCapsule: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 36,
  },
  replyCapsule: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    minHeight: 36,
  },
  commentCount: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  dateBadgeWrap: {
    position: 'absolute',
    left: 14,
  },
  dateBadgeText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
    paddingHorizontal: 11,
    paddingVertical: 5,
    letterSpacing: 0.1,
  },
  sentinelSlide: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  sentinelPill: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  sentinelText: {
    fontSize: 14,
    fontWeight: '600',
  },
  bottom: {
    position: 'absolute',
    left: 14,
    right: 14,
  },
});
