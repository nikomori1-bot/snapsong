import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type ListViewToken,
} from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useAudio } from '../lib/audio';
import { israelDate } from '../lib/israelTime';
import { errorMessage, fetchCommentCounts, supabase, withPhotoUrls, type PostWithAuthor } from '../lib/supabase';
import { useTheme } from '../lib/theme';
import { CommentsSheet } from '../components/CommentsSheet';
import { SongRow } from '../components/SongRow';
import { Avatar, Button, Empty } from '../components/ui';
import { MEDIA_GLASS_BG, MEDIA_GLASS_BORDER, TAB_BAR_CLEARANCE, radius, space } from '../theme';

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
  onOpenComments,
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
  onOpenComments: () => void;
  onGoPost: () => void;
}) {
  const { colors } = useTheme();
  const [imgLoaded, setImgLoaded] = useState(false);

  return (
    <View style={{ width, height, backgroundColor: '#000000' }}>
      {!imgLoaded ? (
        <View style={styles.loader}>
          <ActivityIndicator color={colors.accent} size="small" />
        </View>
      ) : null}

      {item.photoUrl ? (
        <Image
          source={{ uri: item.photoUrl, cacheKey: item.photo_path }}
          cachePolicy="memory-disk"
          priority={isCurrent ? 'high' : 'normal'}
          style={StyleSheet.absoluteFill}
          contentFit="contain"
          transition={120}
          onLoad={() => setImgLoaded(true)}
        />
      ) : null}

      {/* Apple liquid-glass.md: subtle scrim keeps clear glass controls legible over bright photos. */}
      <View pointerEvents="none" style={styles.topScrim}>
        <Svg width="100%" height={140} viewBox="0 0 100 140" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id="topGrad" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#000000" stopOpacity="0.58" />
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

      {/* Top floating clear-glass author capsule + comment count pill */}
      <View style={[styles.top, { top: topInset + (hasProgressBars ? 20 : 12) }]}>
        <View style={styles.authorCapsule}>
          <Avatar url={item.author?.avatar_url} name={item.author?.display_name ?? '?'} size={30} />
          <Text style={styles.authorName} numberOfLines={1}>
            {item.author?.display_name ?? 'Friend'}
          </Text>
          {isMine ? (
            <View style={[styles.youPill, { backgroundColor: colors.accent }]}>
              <Text
                style={[
                  styles.youText,
                  {
                    color:
                      colors.accent === '#0A84FF' || colors.accent === '#FF375F' || colors.accent === '#BF5AF2'
                        ? '#FFFFFF'
                        : '#000000',
                  },
                ]}
              >
                You
              </Text>
            </View>
          ) : null}
        </View>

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
              <Text
                style={[
                  styles.postText,
                  {
                    color:
                      colors.accent === '#0A84FF' || colors.accent === '#FF375F' || colors.accent === '#BF5AF2'
                        ? '#FFFFFF'
                        : '#000000',
                  },
                ]}
              >
                + Post
              </Text>
            </Pressable>
          ) : null}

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
        </View>
      </View>

      {/* Floating clear-glass audio capsule resting cleanly above the floating tab bar */}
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
  const [activeCommentPost, setActiveCommentPost] = useState<PostWithAuthor | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [visibleIndex, setVisibleIndex] = useState(0);
  const { play, stop } = useAudio();

  const load = useCallback(async () => {
    setError(null);
    try {
      const today = israelDate();
      const { data, error: qErr } = await supabase
        .from('posts')
        .select('*, author:profiles(display_name, avatar_url)')
        .eq('post_date', today)
        .order('created_at', { ascending: false });
      if (qErr) throw qErr;
      const raw = (data ?? []) as PostWithAuthor[];
      const [hydrated, counts] = await Promise.all([
        withPhotoUrls(raw),
        fetchCommentCounts(raw.map((p) => p.id)),
      ]);
      setPosts(hydrated);
      setCommentCounts(counts);

      const urls = hydrated.map((p) => p.photoUrl).filter((u): u is string => !!u);
      if (urls.length > 0) {
        Image.prefetch(urls, 'memory-disk').catch(() => {});
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (active) load();
  }, [active, load, refreshKey]);

  useEffect(() => {
    const p = posts[visibleIndex];
    if (active && p) play(p.id, p.preview_url);
    else stop();
  }, [active, visibleIndex, posts, play, stop]);

  const onViewable = useRef(({ viewableItems }: { viewableItems: ListViewToken[] }) => {
    const first = viewableItems.find((v) => v.isViewable);
    if (first?.index != null) setVisibleIndex(first.index);
  }).current;

  const handleCountChange = useCallback((postId: string, count: number) => {
    setCommentCounts((prev) => ({ ...prev, [postId]: count }));
  }, []);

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
            onOpenComments={() => setActiveCommentPost(item)}
            onGoPost={onGoPost}
          />
        )}
      />

      {/* Stories-style horizontal progress bar */}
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
    backgroundColor: MEDIA_GLASS_BG,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: MEDIA_GLASS_BORDER,
    borderRadius: radius.pill,
    paddingVertical: 4,
    paddingLeft: 4,
    paddingRight: 12,
    maxWidth: '62%',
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
    backgroundColor: MEDIA_GLASS_BG,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: MEDIA_GLASS_BORDER,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 36,
  },
  commentCount: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  bottom: {
    position: 'absolute',
    left: 14,
    right: 14,
  },
});
