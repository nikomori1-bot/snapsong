import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
  type ListViewToken,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Rect } from 'react-native-svg';
import { useAudio } from '../lib/audio';
import {
  errorMessage,
  fetchCommentCounts,
  supabase,
  withPhotoUrls,
  type Post,
  type Profile,
} from '../lib/supabase';
import { useTheme } from '../lib/theme';
import { HistoryCard } from '../screens/HistoryScreen';
import { CommentsSheet } from './CommentsSheet';
import { Avatar } from './ui';
import { radius, space } from '../theme';

type Item = Post & { photoUrl?: string };

export function AccessCardIcon({ color, filled = false, size = 16 }: { color: string; filled?: boolean; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect
        x={2.5}
        y={5}
        width={19}
        height={14}
        rx={3}
        stroke={color}
        strokeWidth={1.9}
        fill={filled ? color : 'none'}
        fillOpacity={filled ? 0.2 : 0}
      />
      <Path d="M2.5 9.5h19" stroke={color} strokeWidth={1.8} />
      <Path d="M7 14h4.5" stroke={color} strokeWidth={1.9} strokeLinecap="round" />
    </Svg>
  );
}

export function FriendHistorySheet({
  visible,
  friend,
  currentUserId,
  gaveCard,
  hasCardFromThem,
  onToggleCard,
  onClose,
}: {
  visible: boolean;
  friend: Profile | null;
  currentUserId: string;
  gaveCard: boolean;
  hasCardFromThem: boolean;
  onToggleCard: (friend: Profile) => Promise<void>;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const { play, stop } = useAudio();
  const insets = useSafeAreaInsets();
  const [posts, setPosts] = useState<Item[]>([]);
  const [commentCounts, setCommentCounts] = useState<Record<string, number>>({});
  const [activeCommentPost, setActiveCommentPost] = useState<Item | null>(null);
  const [visibleIndex, setVisibleIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!friend || !hasCardFromThem) {
      setPosts([]);
      setCommentCounts({});
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const { data, error: qErr } = await supabase
        .from('posts')
        .select('*')
        .eq('user_id', friend.id)
        .order('post_date', { ascending: false })
        .limit(366);
      if (qErr) throw qErr;
      const raw = (data ?? []) as Post[];
      const [hydrated, counts] = await Promise.all([
        withPhotoUrls(raw),
        fetchCommentCounts(raw.map((p) => p.id)),
      ]);
      setPosts(hydrated);
      setVisibleIndex(0);
      setCommentCounts(counts);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [friend, hasCardFromThem]);

  useEffect(() => {
    if (visible && friend) load();
    else {
      stop();
      setPosts([]);
      setVisibleIndex(0);
      setError(null);
      setActiveCommentPost(null);
    }
  }, [visible, friend, load, stop]);

  // Auto-play the song preview for whichever friend post is currently in view.
  useEffect(() => {
    const p = posts[visibleIndex];
    if (visible && hasCardFromThem && p) play(`history-${p.id}`, p.preview_url);
  }, [visible, hasCardFromThem, visibleIndex, posts, play]);

  const onViewable = useRef(({ viewableItems }: { viewableItems: ListViewToken[] }) => {
    const first = viewableItems.find((v) => v.isViewable);
    if (first?.index != null) setVisibleIndex(first.index);
  }).current;

  const handleCountChange = useCallback((postId: string, count: number) => {
    setCommentCounts((prev) => ({ ...prev, [postId]: count }));
  }, []);

  async function toggle() {
    if (!friend || toggling) return;
    setToggling(true);
    try {
      await onToggleCard(friend);
    } finally {
      setToggling(false);
    }
  }

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable style={styles.backdropTap} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surface,
              borderColor: colors.borderStrong,
              paddingBottom: Math.max(insets.bottom, space(4)),
            },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: colors.borderStrong }]} />

          {friend ? (
            <>
              <View style={[styles.header, { borderBottomColor: colors.border }]}>
                <View style={styles.headerLeft}>
                  <Avatar url={friend.avatar_url} name={friend.display_name} size={38} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
                      {friend.display_name}
                    </Text>
                    <Text style={{ color: colors.textDim, fontSize: 12 }}>
                      {hasCardFromThem ? 'Access Card unlocked' : 'No Access Card yet'}
                    </Text>
                  </View>
                </View>
                <Pressable onPress={onClose} hitSlop={10}>
                  <Text style={[styles.doneText, { color: colors.accent }]}>Done</Text>
                </Pressable>
              </View>

              {/* Toggle giving/revoking your own Access Card to this friend */}
              <Pressable
                onPress={toggle}
                disabled={toggling}
                style={({ pressed }) => [
                  styles.cardToggle,
                  {
                    backgroundColor: gaveCard ? colors.accentSoft : colors.bg,
                    borderColor: gaveCard ? colors.accent : colors.border,
                  },
                  pressed && { opacity: 0.8 },
                ]}
              >
                <AccessCardIcon
                  color={gaveCard ? colors.accent : colors.textDim}
                  filled={gaveCard}
                  size={18}
                />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.toggleTitle, { color: colors.text }]}>
                    {gaveCard ? 'Has your Access Card' : 'Give Access Card'}
                  </Text>
                  <Text style={{ color: colors.textDim, fontSize: 12 }}>
                    {gaveCard
                      ? 'Can view your full post history · Tap to revoke'
                      : 'Let them browse all your past posts'}
                  </Text>
                </View>
                {toggling ? (
                  <ActivityIndicator color={colors.accent} size="small" />
                ) : (
                  <Text style={{ color: gaveCard ? colors.accent : colors.textDim, fontSize: 13, fontWeight: '600' }}>
                    {gaveCard ? 'On' : 'Off'}
                  </Text>
                )}
              </Pressable>

              {!hasCardFromThem ? (
                <View style={styles.locked}>
                  <View style={[styles.lockedIcon, { backgroundColor: colors.bg, borderColor: colors.border }]}>
                    <AccessCardIcon color={colors.textDim} size={28} />
                  </View>
                  <Text style={[styles.lockedTitle, { color: colors.text }]}>History is locked</Text>
                  <Text style={{ color: colors.textDim, fontSize: 13, textAlign: 'center', maxWidth: 260, lineHeight: 19 }}>
                    Ask {friend.display_name} to give you their Access Card from their Friends tab to view their past posts.
                  </Text>
                </View>
              ) : loading ? (
                <View style={styles.center}>
                  <ActivityIndicator color={colors.accent} />
                </View>
              ) : error ? (
                <View style={styles.center}>
                  <Text style={{ color: colors.danger, fontSize: 13, textAlign: 'center' }}>{error}</Text>
                </View>
              ) : (
                <FlatList
                  data={posts}
                  keyExtractor={(p) => p.id}
                  onViewableItemsChanged={onViewable}
                  viewabilityConfig={{ itemVisiblePercentThreshold: 55 }}
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={{ paddingVertical: space(3), gap: space(4) }}
                  ListEmptyComponent={
                    <View style={styles.center}>
                      <Text style={{ color: colors.textDim, fontSize: 13 }}>
                        {friend.display_name} hasn't posted yet.
                      </Text>
                    </View>
                  }
                  renderItem={({ item }) => (
                    <HistoryCard
                      post={item}
                      commentCount={commentCounts[item.id] ?? 0}
                      onOpenComments={() => setActiveCommentPost(item)}
                    />
                  )}
                />
              )}
            </>
          ) : null}
        </View>
      </View>

      <CommentsSheet
        visible={!!activeCommentPost}
        postId={activeCommentPost?.id ?? null}
        postOwnerId={activeCommentPost?.user_id ?? null}
        currentUserId={currentUserId}
        onClose={() => setActiveCommentPost(null)}
        onCountChange={handleCountChange}
      />
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.58)',
    justifyContent: 'flex-end',
  },
  backdropTap: { flex: 1 },
  sheet: {
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    borderTopWidth: StyleSheet.hairlineWidth,
    maxHeight: '88%',
    minHeight: '50%',
    paddingHorizontal: space(4),
  },
  handle: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 2,
    marginTop: space(2),
    marginBottom: space(2),
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space(3),
    paddingBottom: space(3),
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: space(3), flex: 1 },
  name: { fontSize: 17, fontWeight: '600', letterSpacing: -0.2 },
  doneText: { fontSize: 15, fontWeight: '600' },
  cardToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    marginTop: space(3),
    padding: space(3),
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  toggleTitle: { fontSize: 14, fontWeight: '600' },
  locked: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space(2),
    paddingVertical: space(8),
  },
  lockedIcon: {
    width: 58,
    height: 58,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space(1),
  },
  lockedTitle: { fontSize: 17, fontWeight: '600' },
  center: {
    flex: 1,
    minHeight: 160,
    alignItems: 'center',
    justifyContent: 'center',
    padding: space(4),
  },
});
