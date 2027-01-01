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
import { BLOCK_MESSAGE, confirmAction, showNotice } from '../lib/dialogs';
import { israelDate } from '../lib/israelTime';
import {
  blockUser,
  errorMessage,
  fetchCommentCounts,
  fetchPostLikes,
  fetchProfileStats,
  reportUser,
  supabase,
  togglePostLike,
  withPhotoUrls,
  type Post,
  type Profile,
  type ProfileStats,
} from '../lib/supabase';
import { useTheme } from '../lib/theme';
import { HistoryCard } from '../screens/HistoryScreen';
import { CommentsSheet } from './CommentsSheet';
import { DirectMessageSheet, SendIcon } from './DirectMessageSheet';
import { LivingFlame } from './LivingFlame';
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
  onRemoved,
}: {
  visible: boolean;
  friend: Profile | null;
  currentUserId: string;
  gaveCard: boolean;
  hasCardFromThem: boolean;
  onToggleCard: (friend: Profile) => Promise<void>;
  onClose: () => void;
  /** Called after the friend was removed or blocked. */
  onRemoved?: () => void;
}) {
  const { colors } = useTheme();
  const { play, stop } = useAudio();
  const insets = useSafeAreaInsets();
  const [stats, setStats] = useState<ProfileStats | null>(null);
  const [posts, setPosts] = useState<Item[]>([]);
  const [commentCounts, setCommentCounts] = useState<Record<string, number>>({});
  const [likeCounts, setLikeCounts] = useState<Record<string, number>>({});
  const [likedIds, setLikedIds] = useState<Set<string>>(new Set());
  const [activeCommentPost, setActiveCommentPost] = useState<Item | null>(null);
  const [dmOpen, setDmOpen] = useState(false);
  const [visibleIndex, setVisibleIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!friend) {
      setPosts([]);
      setStats(null);
      setCommentCounts({});
      setLikeCounts({});
      setLikedIds(new Set());
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const today = israelDate();
      // Friends can always see stats + today's post; past posts require an Access Card (also enforced by RLS).
      const postsQuery = hasCardFromThem
        ? supabase
            .from('posts')
            .select('*')
            .eq('user_id', friend.id)
            .order('post_date', { ascending: false })
            .limit(366)
        : supabase
            .from('posts')
            .select('*')
            .eq('user_id', friend.id)
            .eq('post_date', today)
            .limit(1);

      const [statsRes, postsRes] = await Promise.all([
        fetchProfileStats(friend.id),
        postsQuery,
      ]);
      if (postsRes.error) throw postsRes.error;

      const raw = (postsRes.data ?? []) as Post[];
      const ids = raw.map((p) => p.id);
      const [hydrated, counts, likes] = await Promise.all([
        withPhotoUrls(raw),
        fetchCommentCounts(ids),
        fetchPostLikes(ids, currentUserId),
      ]);

      setStats(statsRes);
      setPosts(hydrated);
      setVisibleIndex(0);
      setCommentCounts(counts);
      setLikeCounts(likes.counts);
      setLikedIds(likes.likedIds);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [friend, hasCardFromThem, currentUserId]);

  useEffect(() => {
    if (visible && friend) load();
    else {
      stop();
      setPosts([]);
      setStats(null);
      setVisibleIndex(0);
      setError(null);
      setActiveCommentPost(null);
      setDmOpen(false);
    }
  }, [visible, friend, load, stop]);

  // Auto-play the song preview for whichever post is currently in view.
  useEffect(() => {
    const p = posts[visibleIndex];
    if (visible && p) play(`history-${p.id}`, p.preview_url);
  }, [visible, visibleIndex, posts, play]);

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
        await togglePostLike(postId, currentUserId, wasLiked);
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
        showNotice("Couldn't update like", errorMessage(e));
      }
    },
    [likedIds, currentUserId],
  );

  async function toggle() {
    if (!friend || toggling) return;
    setToggling(true);
    try {
      await onToggleCard(friend);
    } finally {
      setToggling(false);
    }
  }

  async function manage(action: 'remove' | 'block' | 'report') {
    if (!friend) return;
    const name = friend.display_name;
    const ok =
      action === 'remove'
        ? await confirmAction(`Remove ${name}?`, "You'll stop seeing each other's posts.", 'Remove')
        : action === 'block'
          ? await confirmAction(`Block ${name}?`, BLOCK_MESSAGE, 'Block')
          : await confirmAction(`Report ${name}?`, 'This sends a report to the Snapsong team.', 'Report');
    if (!ok) return;
    try {
      if (action === 'report') {
        await reportUser(friend.id);
        showNotice('Report sent', 'Thank you. You can also block this person.');
        return;
      }
      if (action === 'block') await blockUser(friend.id);
      else {
        const { error: err } = await supabase.rpc('remove_friend', { friend: friend.id });
        if (err) throw err;
      }
      onClose();
      onRemoved?.();
    } catch (e) {
      showNotice("That didn't work", errorMessage(e));
    }
  }

  const streak = stats?.current_streak ?? 0;
  const friendPostedToday = posts.some((p) => p.post_date === israelDate());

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
                  <Avatar url={friend.avatar_url} name={friend.display_name} size={42} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
                      {friend.display_name}
                    </Text>
                    <Text style={{ color: colors.textDim, fontSize: 12 }}>
                      {hasCardFromThem ? 'Access Card unlocked' : 'Friend profile'}
                    </Text>
                  </View>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(2) }}>
                  <Pressable
                    onPress={() => setDmOpen(true)}
                    style={({ pressed }) => [
                      styles.msgBtn,
                      { backgroundColor: colors.accentSoft, borderColor: colors.borderStrong },
                      pressed && { opacity: 0.75 },
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={`Message ${friend.display_name}`}
                  >
                    <SendIcon color={colors.accent} size={13} />
                    <Text style={{ color: colors.accent, fontSize: 13, fontWeight: '700' }}>
                      Message
                    </Text>
                  </Pressable>
                  <Pressable onPress={onClose} hitSlop={10}>
                    <Text style={[styles.doneText, { color: colors.accent }]}>Done</Text>
                  </Pressable>
                </View>
              </View>

              <FlatList
                data={posts}
                keyExtractor={(p) => p.id}
                onViewableItemsChanged={onViewable}
                viewabilityConfig={{ itemVisiblePercentThreshold: 55 }}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ paddingVertical: space(3), gap: space(4) }}
                ListHeaderComponent={
                  <View style={{ gap: space(3) }}>
                    {/* Stats row: Days in app, Daily streak, Total posts */}
                    <View
                      style={[
                        styles.statsCard,
                        {
                          backgroundColor: colors.surfaceInk,
                          borderColor: colors.border,
                          borderWidth: StyleSheet.hairlineWidth,
                        },
                      ]}
                    >
                      <View style={styles.statCell}>
                        <Text style={[styles.statValue, { color: colors.surfaceInkText }]}>
                          {stats ? stats.days_in_app : '—'}
                        </Text>
                        <Text style={[styles.statLabel, { color: colors.surfaceInkDim }]}>
                          {stats?.days_in_app === 1 ? 'Day' : 'Days'}
                        </Text>
                      </View>
                      <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
                      <View style={styles.statCell}>
                        <View style={styles.streakRow}>
                          <LivingFlame
                            state={streak === 0 ? 'out' : friendPostedToday ? 'lit' : 'dwindling'}
                            size={18}
                          />
                          <Text
                            style={[
                              styles.statValue,
                              {
                                color:
                                  streak === 0
                                    ? colors.surfaceInkText
                                    : friendPostedToday
                                      ? '#FF6A1A'
                                      : '#C96D4B',
                              },
                            ]}
                          >
                            {stats ? streak : '—'}
                          </Text>
                        </View>
                        <Text style={[styles.statLabel, { color: colors.surfaceInkDim }]}>Streak</Text>
                      </View>
                      <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
                      <View style={styles.statCell}>
                        <Text style={[styles.statValue, { color: colors.surfaceInkText }]}>
                          {stats ? stats.total_posts : '—'}
                        </Text>
                        <Text style={[styles.statLabel, { color: colors.surfaceInkDim }]}>
                          {stats?.total_posts === 1 ? 'Post' : 'Posts'}
                        </Text>
                      </View>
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

                    {!loading && !error ? (
                      <Text style={[styles.sectionLabel, { color: colors.textDim }]}>
                        {hasCardFromThem ? 'Posts' : "Today's post"}
                      </Text>
                    ) : null}
                  </View>
                }
                ListEmptyComponent={
                  loading ? (
                    <View style={styles.center}>
                      <ActivityIndicator color={colors.accent} />
                    </View>
                  ) : error ? (
                    <View style={styles.center}>
                      <Text style={{ color: colors.danger, fontSize: 13, textAlign: 'center' }}>{error}</Text>
                    </View>
                  ) : (
                    <View style={styles.emptyToday}>
                      <Text style={{ color: colors.textDim, fontSize: 13, textAlign: 'center' }}>
                        {hasCardFromThem
                          ? `${friend.display_name} hasn't posted yet.`
                          : `${friend.display_name} hasn't posted today yet.`}
                      </Text>
                    </View>
                  )
                }
                ListFooterComponent={
                  <View style={{ gap: space(4) }}>
                    {!hasCardFromThem && !loading ? (
                    <View
                      style={[
                        styles.lockedCard,
                        { backgroundColor: colors.bg, borderColor: colors.border },
                      ]}
                    >
                      <View style={[styles.lockedIcon, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                        <AccessCardIcon color={colors.textDim} size={22} />
                      </View>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={[styles.lockedTitle, { color: colors.text }]}>History is locked</Text>
                        <Text style={{ color: colors.textDim, fontSize: 12, lineHeight: 17 }}>
                          Ask {friend.display_name} to give you their Access Card to view their past posts.
                        </Text>
                      </View>
                    </View>
                  ) : null}
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space(5) }}>
                      {(
                        [
                          ['remove', 'Remove friend', colors.textDim],
                          ['report', 'Report', colors.textDim],
                          ['block', 'Block', colors.danger],
                        ] as const
                      ).map(([action, label, color]) => (
                        <Pressable key={action} onPress={() => manage(action)} hitSlop={10} accessibilityRole="button">
                          <Text style={{ color, fontSize: 13, fontWeight: '600' }}>{label}</Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                }
                renderItem={({ item }) => (
                  <HistoryCard
                    post={item}
                    commentCount={commentCounts[item.id] ?? 0}
                    liked={likedIds.has(item.id)}
                    likeCount={likeCounts[item.id] ?? 0}
                    onToggleLike={() => handleToggleLike(item.id)}
                    onOpenComments={() => setActiveCommentPost(item)}
                  />
                )}
              />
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

      <DirectMessageSheet
        visible={dmOpen && !!friend}
        friend={friend}
        currentUserId={currentUserId}
        onClose={() => setDmOpen(false)}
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
  msgBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  doneText: { fontSize: 15, fontWeight: '600' },
  statsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 24,
    paddingVertical: space(4),
  },
  statCell: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  streakRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  statValue: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  statDivider: {
    width: StyleSheet.hairlineWidth,
    height: 28,
  },
  cardToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    padding: space(3),
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  toggleTitle: { fontSize: 14, fontWeight: '600' },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    paddingHorizontal: space(1),
    marginTop: space(1),
  },
  emptyToday: {
    paddingVertical: space(4),
    paddingHorizontal: space(2),
  },
  lockedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    padding: space(3),
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: space(1),
  },
  lockedIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockedTitle: { fontSize: 14, fontWeight: '600' },
  center: {
    flex: 1,
    minHeight: 160,
    alignItems: 'center',
    justifyContent: 'center',
    padding: space(4),
  },
});
