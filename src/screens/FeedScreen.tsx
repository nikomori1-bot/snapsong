import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type ListViewToken,
} from 'react-native';
import { BlurTargetView } from 'expo-blur';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useAudio } from '../lib/audio';
import { israelDate } from '../lib/israelTime';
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
import { FriendHistorySheet } from '../components/FriendHistorySheet';
import { LikeButton } from '../components/LikeButton';
import { PhotoViewerModal } from '../components/PhotoViewerModal';
import { SongRow } from '../components/SongRow';
import { Avatar, Button, Empty } from '../components/ui';
import { TAB_BAR_CLEARANCE, radius, space } from '../theme';

function FeedSlide({
  item,
  width,
  height,
  topInset,
  bottomInset,
  hasProgressBars,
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
  onGoPost,
}: {
  item: PostWithAuthor;
  width: number;
  height: number;
  topInset: number;
  bottomInset: number;
  hasProgressBars: boolean;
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
          <GlassView borderRadius={radius.pill} overMedia intensity={28} style={{ maxWidth: '58%' }}>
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
        </View>
      </BlurTargetContextProvider>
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
}: {
  active: boolean;
  userId: string;
  refreshKey: number;
  postedToday: boolean;
  onGoPost: () => void;
  onGoFriends: () => void;
  onFriendAdded?: () => void;
}) {
  const { colors } = useTheme();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [pageSize, setPageSize] = useState({ width: windowWidth, height: windowHeight });
  const [posts, setPosts] = useState<PostWithAuthor[]>([]);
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
  const [error, setError] = useState<string | null>(null);
  const [visibleIndex, setVisibleIndex] = useState(0);
  const { play, stop } = useAudio();

  const load = useCallback(async () => {
    setError(null);
    try {
      const today = israelDate();
      const [pRes, cRes] = await Promise.all([
        supabase
          .from('posts')
          .select('*, author:profiles!posts_user_id_fkey(display_name, avatar_url)')
          .eq('post_date', today)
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

  useEffect(() => {
    if (active) load();
  }, [active, load, refreshKey]);

  useEffect(() => {
    const p = posts[visibleIndex];
    if (active && p && !activeFriend) play(p.id, p.preview_url);
    else if (!active) stop();
  }, [active, visibleIndex, posts, activeFriend, play, stop]);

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

  if (posts.length === 0) {
    return (
      <View
        style={[
          styles.screen,
          {
            paddingTop: insets.top,
            paddingBottom: insets.bottom + TAB_BAR_CLEARANCE,
            backgroundColor: colors.bg,
          },
        ]}
      >
        <Empty
          title="No posts yet today"
          body="Posts reset at midnight Israel time. Share yours or add friends to get started."
        >
          {!postedToday ? <Button label="Post yours" onPress={onGoPost} /> : null}
          <Button label="Add friends" onPress={onGoFriends} variant="secondary" style={{ marginTop: space(3) }} />
          <Button label="Refresh" onPress={load} variant="ghost" style={{ marginTop: space(1) }} />
        </Empty>
      </View>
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
        data={posts}
        keyExtractor={(p) => p.id}
        horizontal
        pagingEnabled
        nestedScrollEnabled
        showsHorizontalScrollIndicator={false}
        windowSize={3}
        initialNumToRender={2}
        maxToRenderPerBatch={2}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
        getItemLayout={(_, index) => ({
          length: pageSize.width,
          offset: pageSize.width * index,
          index,
        })}
        renderItem={({ item, index }) => (
          <FeedSlide
            item={item}
            width={pageSize.width}
            height={pageSize.height}
            topInset={insets.top}
            bottomInset={insets.bottom}
            hasProgressBars={posts.length > 1}
            postedToday={postedToday}
            isMine={item.user_id === userId}
            isCurrent={Math.abs(index - visibleIndex) <= 1}
            commentCount={commentCounts[item.id] ?? 0}
            liked={likedIds.has(item.id)}
            likeCount={likeCounts[item.id] ?? 0}
            onToggleLike={() => handleToggleLike(item.id)}
            onOpenComments={() => setActiveCommentPost(item)}
            onReplyPrivately={
              item.user_id !== userId && item.author
                ? () =>
                    setDmTarget({
                      friend: {
                        id: item.user_id,
                        display_name: item.author!.display_name,
                        avatar_url: item.author!.avatar_url,
                        friend_code: '',
                      },
                      post: item,
                    })
                : undefined
            }
            onOpenPhoto={() => {
              if (item.photoUrl) setViewerPost(item);
            }}
            onOpenProfile={
              item.user_id !== userId && item.author
                ? () =>
                    setActiveFriend({
                      id: item.user_id,
                      display_name: item.author!.display_name,
                      avatar_url: item.author!.avatar_url,
                      friend_code: '',
                    })
                : undefined
            }
            onGoPost={onGoPost}
          />
        )}
      />

      {posts.length > 1 ? (
        <View pointerEvents="none" style={[styles.progressRow, { top: insets.top + 8 }]}>
          {posts.map((p, i) => (
            <View
              key={p.id}
              style={[
                styles.progressSeg,
                {
                  backgroundColor:
                    i === visibleIndex ? '#FFFFFF' : 'rgba(255,255,255,0.30)',
                },
              ]}
            />
          ))}
        </View>
      ) : null}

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
  topRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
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
  bottom: {
    position: 'absolute',
    left: 14,
    right: 14,
  },
});
