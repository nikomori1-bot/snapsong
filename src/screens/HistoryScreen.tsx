import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View, type ListViewToken } from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAudio } from '../lib/audio';
import { formatDay } from '../lib/israelTime';
import { errorMessage, fetchCommentCounts, supabase, withPhotoUrls, type Post } from '../lib/supabase';
import { useTheme } from '../lib/theme';
import { CommentButton, CommentsSheet } from '../components/CommentsSheet';
import { SongRow } from '../components/SongRow';
import { Empty } from '../components/ui';
import { TAB_BAR_CLEARANCE, radius, space } from '../theme';

type Item = Post & { photoUrl?: string };

export function HistoryScreen({
  active,
  userId,
  refreshKey,
  onFriendAdded,
}: {
  active: boolean;
  userId: string;
  refreshKey: number;
  onFriendAdded?: () => void;
}) {
  const { colors } = useTheme();
  const { play, stop } = useAudio();
  const insets = useSafeAreaInsets();
  const [posts, setPosts] = useState<Item[]>([]);
  const [commentCounts, setCommentCounts] = useState<Record<string, number>>({});
  const [activeCommentPost, setActiveCommentPost] = useState<Item | null>(null);
  const [visibleIndex, setVisibleIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const { data, error: qErr } = await supabase
        .from('posts')
        .select('*')
        .eq('user_id', userId)
        .order('post_date', { ascending: false })
        .limit(366);
      if (qErr) throw qErr;
      const raw = (data ?? []) as Post[];
      const [hydrated, counts] = await Promise.all([
        withPhotoUrls(raw),
        fetchCommentCounts(raw.map((p) => p.id)),
      ]);
      setPosts(hydrated);
      setCommentCounts(counts);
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

  return (
    <View style={[styles.screen, { paddingTop: insets.top + space(3), backgroundColor: colors.bg }]}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.text }]}>History</Text>
        <Text style={[styles.subtitle, { color: colors.textDim }]}>
          {posts.length} {posts.length === 1 ? 'day' : 'days'} shared
        </Text>
      </View>
      <FlatList
        data={posts}
        keyExtractor={(p) => p.id}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={{ itemVisiblePercentThreshold: 55 }}
        contentContainerStyle={{
          padding: space(4),
          paddingBottom: insets.bottom + TAB_BAR_CLEARANCE,
          gap: space(5),
          flexGrow: 1,
        }}
        refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={colors.accent} />}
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
            onOpenComments={() => setActiveCommentPost(item)}
          />
        )}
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
  onOpenComments,
}: {
  post: Item;
  commentCount?: number;
  onOpenComments?: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={styles.cardHeader}>
        <Text style={[styles.date, { color: colors.textDim }]}>{formatDay(post.post_date)}</Text>
        {onOpenComments ? (
          <CommentButton count={commentCount} onPress={onOpenComments} compact />
        ) : null}
      </View>
      <View style={[styles.photo, { backgroundColor: colors.bg, borderColor: colors.border }]}>
        {post.photoUrl ? (
          <Image
            source={{ uri: post.photoUrl, cacheKey: post.photo_path }}
            cachePolicy="memory-disk"
            style={StyleSheet.absoluteFill}
            contentFit="contain"
            transition={120}
          />
        ) : null}
      </View>
      <SongRow
        playKey={`history-${post.id}`}
        trackName={post.track_name}
        artistName={post.artist_name}
        artworkUrl={post.artwork_url}
        previewUrl={post.preview_url}
        trackViewUrl={post.track_view_url}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { paddingHorizontal: space(4), paddingBottom: space(1) },
  title: { fontSize: 28, fontWeight: '700', letterSpacing: -0.6 },
  subtitle: { fontSize: 13, marginTop: space(1) },
  card: {
    gap: space(3),
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: space(3),
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  date: {
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.3,
    textTransform: 'uppercase',
    paddingHorizontal: space(1),
  },
  photo: {
    width: '100%',
    aspectRatio: 4 / 5,
    borderRadius: radius.md,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
  },
});
