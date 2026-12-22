import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type ListViewToken,
} from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useAudio } from '../lib/audio';
import { israelDate } from '../lib/israelTime';
import { errorMessage, fetchCommentCounts, supabase, withPhotoUrls, type PostWithAuthor } from '../lib/supabase';
import { CommentButton, CommentsSheet } from '../components/CommentsSheet';
import { SongRow } from '../components/SongRow';
import { Avatar, Button, Empty } from '../components/ui';
import { colors, radius, space, type } from '../theme';

function FeedSlide({
  item,
  height,
  topInset,
  postedToday,
  isCurrent,
  commentCount,
  onOpenComments,
  onGoPost,
}: {
  item: PostWithAuthor;
  height: number;
  topInset: number;
  postedToday: boolean;
  isCurrent: boolean;
  commentCount: number;
  onOpenComments: () => void;
  onGoPost: () => void;
}) {
  const [imgLoaded, setImgLoaded] = useState(false);

  return (
    <View style={{ height, backgroundColor: colors.bg }}>
      {!imgLoaded ? (
        <View style={styles.loader}>
          <ActivityIndicator color={colors.accent} size="small" />
        </View>
      ) : null}

      {/* Never use the song's album cover as a placeholder over the friend's photo. */}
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

      {/* Top & bottom gradient scrims guarantee legibility on bright photos. */}
      <View pointerEvents="none" style={styles.topScrim}>
        <Svg width="100%" height={130} viewBox="0 0 100 130" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id="topGrad" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#0B0B0C" stopOpacity="0.72" />
              <Stop offset="1" stopColor="#0B0B0C" stopOpacity="0" />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100" height="130" fill="url(#topGrad)" />
        </Svg>
      </View>
      <View pointerEvents="none" style={styles.bottomScrim}>
        <Svg width="100%" height={190} viewBox="0 0 100 190" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id="botGrad" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#0B0B0C" stopOpacity="0" />
              <Stop offset="1" stopColor="#0B0B0C" stopOpacity="0.88" />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100" height="190" fill="url(#botGrad)" />
        </Svg>
      </View>

      <View style={[styles.top, { paddingTop: topInset + space(3) }]}>
        <View style={styles.authorRow}>
          <Avatar url={item.author?.avatar_url} name={item.author?.display_name ?? '?'} size={38} />
          <Text style={[type.heading, styles.shadow]} numberOfLines={1}>
            {item.author?.display_name ?? 'Friend'}
          </Text>
        </View>
        {!postedToday ? (
          <Pressable
            onPress={onGoPost}
            style={({ pressed }) => [styles.nudgePill, pressed && { opacity: 0.85 }]}
          >
            <Text style={styles.nudgeText}>+ Post</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.bottom}>
        <View style={styles.commentRow}>
          <CommentButton count={commentCount} onPress={onOpenComments} compact />
        </View>
        <SongRow
          playKey={item.id}
          trackName={item.track_name}
          artistName={item.artist_name}
          artworkUrl={item.artwork_url}
          previewUrl={item.preview_url}
          trackViewUrl={item.track_view_url}
        />
      </View>
    </View>
  );
}

export function FeedScreen({
  active,
  userId,
  postedToday,
  onGoPost,
  onGoFriends,
}: {
  active: boolean;
  userId: string;
  postedToday: boolean;
  onGoPost: () => void;
  onGoFriends: () => void;
}) {
  const { height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [pageHeight, setPageHeight] = useState(windowHeight);
  const [posts, setPosts] = useState<PostWithAuthor[]>([]);
  const [commentCounts, setCommentCounts] = useState<Record<string, number>>({});
  const [activeCommentPost, setActiveCommentPost] = useState<PostWithAuthor | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [visibleIndex, setVisibleIndex] = useState(0);
  const { play, stop } = useAudio();

  const load = useCallback(async (isRefresh = false) => {
    setError(null);
    if (isRefresh) setRefreshing(true);
    try {
      // Compute today locally to skip an extra sequential RPC round-trip before loading posts.
      const today = israelDate();
      const { data, error: qErr } = await supabase
        .from('posts')
        .select('*, author:profiles(display_name, avatar_url)')
        .eq('post_date', today)
        .neq('user_id', userId)
        .order('created_at', { ascending: false });
      if (qErr) throw qErr;
      const raw = (data ?? []) as PostWithAuthor[];
      const [hydrated, counts] = await Promise.all([
        withPhotoUrls(raw),
        fetchCommentCounts(raw.map((p) => p.id)),
      ]);
      setPosts(hydrated);
      setCommentCounts(counts);

      // Prefetch upcoming photos into memory/disk cache for instant swiping.
      const urls = hydrated.map((p) => p.photoUrl).filter((u): u is string => !!u);
      if (urls.length > 0) {
        Image.prefetch(urls, 'memory-disk').catch(() => {});
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [userId]);

  useEffect(() => {
    if (active) load(false);
  }, [active, load]);

  // Play the visible post's preview; stop when leaving the tab.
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
      <View style={[styles.screen, styles.loader]}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.screen}>
        <Empty title="Couldn't load today's posts" body={error}>
          <Button label="Try again" onPress={() => load(true)} variant="secondary" />
        </Empty>
      </View>
    );
  }

  if (posts.length === 0) {
    return (
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        <Empty
          title="Nothing from friends yet today"
          body="Posts reset at midnight Israel time. Add friends with your code, or pull down to refresh."
        >
          {!postedToday ? <Button label="Post yours" onPress={onGoPost} /> : null}
          <Button label="Add friends" onPress={onGoFriends} variant="secondary" style={{ marginTop: space(3) }} />
          <Button label="Refresh" onPress={() => load(true)} variant="ghost" style={{ marginTop: space(1) }} />
        </Empty>
      </View>
    );
  }

  return (
    <View style={styles.screen} onLayout={(e) => setPageHeight(e.nativeEvent.layout.height)}>
      <FlatList
        data={posts}
        keyExtractor={(p) => p.id}
        pagingEnabled
        showsVerticalScrollIndicator={false}
        windowSize={3}
        initialNumToRender={2}
        maxToRenderPerBatch={2}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => load(true)} tintColor={colors.accent} />
        }
        getItemLayout={(_, index) => ({ length: pageHeight, offset: pageHeight * index, index })}
        renderItem={({ item, index }) => (
          <FeedSlide
            item={item}
            height={pageHeight}
            topInset={insets.top}
            postedToday={postedToday}
            isCurrent={Math.abs(index - visibleIndex) <= 1}
            commentCount={commentCounts[item.id] ?? 0}
            onOpenComments={() => setActiveCommentPost(item)}
            onGoPost={onGoPost}
          />
        )}
      />

      {posts.length > 1 ? (
        <View pointerEvents="none" style={styles.dots}>
          {posts.map((p, i) => (
            <View
              key={p.id}
              style={[styles.dot, i === visibleIndex && styles.dotActive]}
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
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  loader: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topScrim: { position: 'absolute', top: 0, left: 0, right: 0, height: 130 },
  bottomScrim: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 190 },
  top: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space(3),
    paddingHorizontal: space(4),
  },
  authorRow: { flexDirection: 'row', alignItems: 'center', gap: space(3), flex: 1 },
  commentRow: { flexDirection: 'row', justifyContent: 'flex-end', marginBottom: space(2) },
  bottom: { position: 'absolute', left: space(3), right: space(3), bottom: space(4) },
  shadow: { textShadowColor: 'rgba(0,0,0,0.75)', textShadowRadius: 8 },
  nudgePill: {
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingHorizontal: space(3),
    paddingVertical: space(2),
  },
  nudgeText: { color: colors.bg, fontSize: 13, fontWeight: '700' },
  dots: {
    position: 'absolute',
    right: space(3),
    top: '44%',
    gap: 6,
    alignItems: 'center',
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: 'rgba(244,242,238,0.35)',
  },
  dotActive: {
    height: 16,
    backgroundColor: colors.accent,
  },
});
