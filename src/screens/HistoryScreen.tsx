import { useCallback, useEffect, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatDay } from '../lib/israelTime';
import { errorMessage, supabase, withPhotoUrls, type Post } from '../lib/supabase';
import { SongRow } from '../components/SongRow';
import { Empty } from '../components/ui';
import { colors, radius, space, type } from '../theme';

type Item = Post & { photoUrl?: string };

export function HistoryScreen({ active, userId, refreshKey }: { active: boolean; userId: string; refreshKey: number }) {
  const insets = useSafeAreaInsets();
  const [posts, setPosts] = useState<Item[]>([]);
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
      setPosts(await withPhotoUrls((data ?? []) as Post[]));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    if (active) load();
  }, [active, load, refreshKey]);

  return (
    <View style={[styles.screen, { paddingTop: insets.top + space(3) }]}>
      <View style={styles.header}>
        <Text style={type.title}>History</Text>
        <Text style={[type.small, { marginTop: space(1) }]}>
          {posts.length} {posts.length === 1 ? 'day' : 'days'} shared
        </Text>
      </View>
      <FlatList
        data={posts}
        keyExtractor={(p) => p.id}
        contentContainerStyle={{ padding: space(4), gap: space(5), flexGrow: 1 }}
        refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={colors.text} />}
        ListEmptyComponent={
          loading ? undefined : (
            <Empty
              title={error ? "Couldn't load your history" : 'No posts yet'}
              body={error ?? 'Every photo and song you share shows up here.'}
            />
          )
        }
        renderItem={({ item }) => <HistoryCard post={item} />}
      />
    </View>
  );
}

export function HistoryCard({ post }: { post: Item }) {
  return (
    <View style={styles.card}>
      <Text style={styles.date}>{formatDay(post.post_date)}</Text>
      <View style={styles.photo}>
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
  screen: { flex: 1, backgroundColor: colors.bg },
  header: { paddingHorizontal: space(4), paddingBottom: space(1) },
  card: {
    gap: space(3),
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: space(3),
  },
  date: {
    color: colors.textDim,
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
    backgroundColor: colors.bg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
});
