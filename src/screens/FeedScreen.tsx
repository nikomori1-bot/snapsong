import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View, useWindowDimensions, type ListViewToken } from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAudio } from '../lib/audio';
import { largeArtwork } from '../lib/itunes';
import { israelDate } from '../lib/israelTime';
import { errorMessage, supabase, withPhotoUrls, type PostWithAuthor } from '../lib/supabase';
import { SongRow } from '../components/SongRow';
import { Avatar, Button, Empty } from '../components/ui';
import { colors, space, type } from '../theme';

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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [visibleIndex, setVisibleIndex] = useState(0);
  const { play, stop } = useAudio();

  const load = useCallback(async () => {
    setError(null);
    try {
      const { data: today, error: dErr } = await supabase.rpc('israel_today');
      if (dErr) throw dErr;
      const { data, error: qErr } = await supabase
        .from('posts')
        .select('*, author:profiles(display_name, avatar_url)')
        .eq('post_date', (today as string) ?? israelDate())
        .neq('user_id', userId)
        .order('created_at', { ascending: false });
      if (qErr) throw qErr;
      setPosts(await withPhotoUrls((data ?? []) as PostWithAuthor[]));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    if (active) load();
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

  if (loading) return <View style={styles.screen} />;

  if (error) {
    return (
      <View style={styles.screen}>
        <Empty title="Couldn't load today's posts" body={error}>
          <Button label="Try again" onPress={load} variant="secondary" />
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
          <Button label="Refresh" onPress={load} variant="ghost" style={{ marginTop: space(1) }} />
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
        onViewableItemsChanged={onViewable}
        viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
        refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={colors.text} />}
        getItemLayout={(_, index) => ({ length: pageHeight, offset: pageHeight * index, index })}
        renderItem={({ item }) => (
          <View style={{ height: pageHeight }}>
            <Image
              source={{ uri: item.photoUrl }}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              transition={150}
              placeholder={{ uri: largeArtwork(item.artwork_url) }}
            />
            <View style={[styles.top, { paddingTop: insets.top + space(3) }]}>
              <Avatar url={item.author?.avatar_url} name={item.author?.display_name ?? '?'} />
              <Text style={[type.heading, styles.shadow]}>{item.author?.display_name ?? 'Friend'}</Text>
            </View>
            <View style={styles.bottom}>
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
        )}
      />
      {!postedToday ? (
        <View style={styles.nudge}>
          <Button label="Post today's photo + song" onPress={onGoPost} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  top: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    paddingHorizontal: space(4),
  },
  bottom: { position: 'absolute', left: space(3), right: space(3), bottom: space(4) },
  shadow: { textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 6 },
  nudge: { position: 'absolute', top: '12%', left: space(6), right: space(6) },
});
