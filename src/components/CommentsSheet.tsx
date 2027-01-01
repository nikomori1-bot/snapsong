import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import {
  blockUser,
  reportUser,
  sendFriendRequestById,
  errorMessage,
  fetchCommentLikes,
  supabase,
  toggleCommentLike,
  type PostComment,
} from '../lib/supabase';
import { BLOCK_MESSAGE, confirmAction } from '../lib/dialogs';
import { useTheme } from '../lib/theme';
import { LikeButton } from './LikeButton';
import { Avatar, Button } from './ui';
import { radius, space } from '../theme';

function timeAgo(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  return `${days}d`;
}

export function CommentButton({
  count,
  onPress,
  compact = false,
}: {
  count: number;
  onPress: () => void;
  compact?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.pill,
        { backgroundColor: colors.scrim, borderColor: colors.borderStrong },
        compact && styles.pillCompact,
        pressed && { opacity: 0.78, transform: [{ scale: 0.96 }] },
      ]}
      accessibilityRole="button"
      accessibilityLabel={`Comments (${count})`}
      hitSlop={6}
    >
      <Svg width={15} height={15} viewBox="0 0 24 24" fill="none">
        <Path
          d="M20 12c0 3.9-3.6 7-8 7-1.1 0-2.1-.2-3-.5L4 20l1.3-3.6A6.5 6.5 0 0 1 4 12c0-3.9 3.6-7 8-7s8 3.1 8 7Z"
          stroke={colors.text}
          strokeWidth={1.9}
          strokeLinejoin="round"
        />
      </Svg>
      <Text style={[styles.pillText, { color: colors.text }]}>{count > 0 ? String(count) : 'Comment'}</Text>
    </Pressable>
  );
}

export function CommentsSheet({
  visible,
  postId,
  postOwnerId,
  currentUserId,
  onClose,
  onCountChange,
  onFriendAdded,
}: {
  visible: boolean;
  postId: string | null;
  postOwnerId: string | null;
  currentUserId: string;
  onClose: () => void;
  onCountChange: (postId: string, count: number) => void;
  onFriendAdded?: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const [comments, setComments] = useState<PostComment[]>([]);
  const [likeCounts, setLikeCounts] = useState<Record<string, number>>({});
  const [likedIds, setLikedIds] = useState<Set<string>>(new Set());
  const [friendIds, setFriendIds] = useState<Set<string>>(new Set());
  const [selectedUser, setSelectedUser] = useState<PostComment | null>(null);
  const [addingFriend, setAddingFriend] = useState(false);
  const [loading, setLoading] = useState(false);
  const [draft, setDraft] = useState('');
  const [focused, setFocused] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const onShow = Keyboard.addListener(showEvent, (e) => setKeyboardHeight(e.endCoordinates.height));
    const onHide = Keyboard.addListener(hideEvent, () => setKeyboardHeight(0));
    return () => {
      onShow.remove();
      onHide.remove();
    };
  }, []);

  const load = useCallback(async () => {
    if (!postId) return;
    setLoading(true);
    setError(null);
    try {
      const [cRes, fRes] = await Promise.all([
        supabase
          .from('comments')
          .select('id, post_id, user_id, body, created_at, author:profiles!comments_user_id_fkey(display_name, avatar_url)')
          .eq('post_id', postId)
          .order('created_at', { ascending: true }),
        supabase.from('friendships').select('friend_id').eq('user_id', currentUserId),
      ]);
      if (cRes.error) throw cRes.error;
      const list = (cRes.data ?? []) as unknown as PostComment[];
      setComments(list);
      onCountChange(postId, list.length);
      setFriendIds(new Set(((fRes.data ?? []) as { friend_id: string }[]).map((r) => r.friend_id)));

      const likes = await fetchCommentLikes(list.map((c) => c.id), currentUserId);
      setLikeCounts(likes.counts);
      setLikedIds(likes.likedIds);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [postId, currentUserId, onCountChange]);

  async function handleToggleCommentLike(commentId: string) {
    const wasLiked = likedIds.has(commentId);
    setLikedIds((prev) => {
      const next = new Set(prev);
      if (wasLiked) next.delete(commentId);
      else next.add(commentId);
      return next;
    });
    setLikeCounts((prev) => ({
      ...prev,
      [commentId]: Math.max(0, (prev[commentId] ?? 0) + (wasLiked ? -1 : 1)),
    }));
    try {
      await toggleCommentLike(commentId, currentUserId, wasLiked);
    } catch (e) {
      // Revert on failure and surface the error
      setLikedIds((prev) => {
        const next = new Set(prev);
        if (wasLiked) next.add(commentId);
        else next.delete(commentId);
        return next;
      });
      setLikeCounts((prev) => ({
        ...prev,
        [commentId]: Math.max(0, (prev[commentId] ?? 0) + (wasLiked ? 1 : -1)),
      }));
      setError(errorMessage(e));
    }
  }

  useEffect(() => {
    if (visible && postId) {
      load();
    } else if (!visible) {
      setDraft('');
      setError(null);
      setNotice(null);
      setSelectedUser(null);
    }
  }, [visible, postId, load]);

  async function send() {
    if (!postId) return;
    const text = draft.trim();
    if (!text) return;
    setSending(true);
    setError(null);
    setNotice(null);
    try {
      const { error: insErr } = await supabase.from('comments').insert({
        post_id: postId,
        user_id: currentUserId,
        body: text,
      });
      if (insErr) throw insErr;
      setDraft('');
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSending(false);
    }
  }

  async function handleAddCommenter(target: PostComment) {
    setAddingFriend(true);
    setError(null);
    setNotice(null);
    try {
      const res = await sendFriendRequestById(target.user_id);
      if (res.status === 'accepted') {
        setFriendIds((prev) => new Set([...prev, target.user_id]));
        setNotice(`You and ${res.profile.display_name} are now friends.`);
        onFriendAdded?.();
      } else if (res.status === 'already_friends') {
        setFriendIds((prev) => new Set([...prev, target.user_id]));
        setNotice(`You and ${res.profile.display_name} are already friends.`);
      } else {
        setNotice(`Friend request sent to ${res.profile.display_name}.`);
      }
      setSelectedUser(null);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setAddingFriend(false);
    }
  }

  async function confirmDelete(c: PostComment) {
    const canDelete = c.user_id === currentUserId || postOwnerId === currentUserId;
    if (!canDelete) return;
    if (!(await confirmAction('Delete comment?', 'This cannot be undone.', 'Delete'))) return;
    const { error: delErr } = await supabase.from('comments').delete().eq('id', c.id);
    if (delErr) {
      setError(errorMessage(delErr));
      return;
    }
    await load();
  }

  async function report(c: PostComment) {
    const name = c.author?.display_name ?? 'this person';
    if (!(await confirmAction(`Report ${name}?`, 'This sends their comment to the Snapsong team.', 'Report'))) return;
    try {
      await reportUser(c.user_id, c.id);
      setSelectedUser(null);
      setNotice('Report sent. Thank you.');
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  async function block(c: PostComment) {
    const name = c.author?.display_name ?? 'this person';
    if (!(await confirmAction(`Block ${name}?`, BLOCK_MESSAGE, 'Block'))) return;
    try {
      await blockUser(c.user_id);
      setSelectedUser(null);
      onFriendAdded?.(); // Friends changed, so the screens behind this sheet need to reload.
      await load();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  const sendGlyphColor = isDark ? colors.bg : '#FFFFFF';
  const selectedIsMe = selectedUser?.user_id === currentUserId;
  const selectedIsFriend = selectedUser ? friendIds.has(selectedUser.user_id) : false;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView behavior="padding" style={styles.backdrop}>
        <Pressable style={styles.backdropTap} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surface,
              borderColor: colors.borderStrong,
              paddingBottom: keyboardHeight > 0 ? space(3) : Math.max(insets.bottom, space(3)),
              maxHeight: keyboardHeight > 0 ? '88%' : '76%',
            },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: colors.borderStrong }]} />
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <Text style={[styles.heading, { color: colors.text }]}>
              Comments {comments.length > 0 ? `(${comments.length})` : ''}
            </Text>
            <Pressable onPress={onClose} hitSlop={10} style={styles.closeBtn}>
              <Text style={[styles.closeText, { color: colors.accent }]}>Done</Text>
            </Pressable>
          </View>

          {selectedUser ? (
            <View
              style={[
                styles.profileCard,
                { backgroundColor: colors.bg, borderColor: colors.borderStrong },
              ]}
            >
              <Avatar
                url={selectedUser.author?.avatar_url}
                name={selectedUser.author?.display_name ?? '?'}
                size={46}
              />
              <View style={{ flex: 1 }}>
                <Text style={[styles.commentAuthor, { color: colors.text, fontSize: 16 }]} numberOfLines={1}>
                  {selectedUser.author?.display_name ?? 'Snapsong user'}
                </Text>
                <Text style={{ color: colors.textDim, fontSize: 12, marginTop: 2 }}>
                  {selectedIsMe
                    ? 'This is you'
                    : selectedIsFriend
                      ? 'Already in your friends list'
                      : 'Not friends yet'}
                </Text>
                {!selectedIsMe ? (
                  <View style={{ flexDirection: 'row', gap: space(4), marginTop: space(2) }}>
                    <Pressable onPress={() => report(selectedUser)} hitSlop={8} accessibilityRole="button">
                      <Text style={{ color: colors.textDim, fontSize: 13, fontWeight: '600' }}>Report</Text>
                    </Pressable>
                    <Pressable onPress={() => block(selectedUser)} hitSlop={8} accessibilityRole="button">
                      <Text style={{ color: colors.danger, fontSize: 13, fontWeight: '600' }}>Block</Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>
              {!selectedIsMe && !selectedIsFriend ? (
                <Button
                  label="Add friend"
                  onPress={() => handleAddCommenter(selectedUser)}
                  loading={addingFriend}
                  style={{ minHeight: 38, paddingHorizontal: space(3) }}
                />
              ) : (
                <Pressable onPress={() => setSelectedUser(null)} hitSlop={8}>
                  <Text style={{ color: colors.textDim, fontSize: 13, fontWeight: '600' }}>Close</Text>
                </Pressable>
              )}
            </View>
          ) : null}

          {loading && comments.length === 0 ? (
            <View style={styles.center}>
              <ActivityIndicator color={colors.accent} />
            </View>
          ) : (
            <FlatList
              data={comments}
              keyExtractor={(c) => c.id}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.list}
              ItemSeparatorComponent={() => <View style={[styles.sep, { backgroundColor: colors.border }]} />}
              ListEmptyComponent={
                <View style={styles.center}>
                  <Text style={{ color: colors.textDim, fontSize: 13 }}>No comments yet. Say something!</Text>
                </View>
              }
              renderItem={({ item }) => {
                const canDelete = item.user_id === currentUserId || postOwnerId === currentUserId;
                return (
                  <Pressable
                    onPress={() => {
                      setNotice(null);
                      setSelectedUser((prev) => (prev?.user_id === item.user_id ? null : item));
                    }}
                    onLongPress={() => confirmDelete(item)}
                    style={({ pressed }) => [styles.commentRow, pressed && { opacity: 0.72 }]}
                  >
                    <Avatar url={item.author?.avatar_url} name={item.author?.display_name ?? '?'} size={34} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <View style={styles.commentMeta}>
                        <Text style={[styles.commentAuthor, { color: colors.text }]} numberOfLines={1}>
                          {item.author?.display_name ?? 'Friend'}
                        </Text>
                        <Text style={{ color: colors.textDim, fontSize: 12 }}>{timeAgo(item.created_at)}</Text>
                        {item.user_id !== currentUserId && !friendIds.has(item.user_id) ? (
                          <Text style={{ color: colors.accent, fontSize: 11, fontWeight: '600' }}>
                            + Add
                          </Text>
                        ) : null}
                      </View>
                      <Text style={{ color: colors.text, fontSize: 15, lineHeight: 21 }}>{item.body}</Text>
                      {canDelete ? (
                        <Pressable
                          onPress={() => confirmDelete(item)}
                          hitSlop={6}
                          style={{ alignSelf: 'flex-start' }}
                          accessibilityRole="button"
                        >
                          <Text style={{ color: colors.textDim, fontSize: 12, fontWeight: '600' }}>Delete</Text>
                        </Pressable>
                      ) : null}
                    </View>
                    <LikeButton
                      liked={likedIds.has(item.id)}
                      count={likeCounts[item.id] ?? 0}
                      onPress={() => handleToggleCommentLike(item.id)}
                      minimal
                    />
                  </Pressable>
                );
              }}
            />
          )}

          {error ? (
            <View style={[styles.alertBox, { backgroundColor: colors.dangerSoft }]}>
              <Text style={{ color: colors.danger, fontSize: 13 }}>{error}</Text>
            </View>
          ) : null}
          {notice ? (
            <View style={[styles.alertBox, { backgroundColor: colors.accentSoft }]}>
              <Text style={{ color: colors.accent, fontSize: 13 }}>{notice}</Text>
            </View>
          ) : null}

          <View style={[styles.composer, { borderTopColor: colors.border }]}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              placeholder="Add a comment..."
              placeholderTextColor={colors.textDim}
              maxLength={500}
              style={[
                styles.input,
                {
                  backgroundColor: colors.bg,
                  color: colors.text,
                  borderColor: focused ? colors.accent : colors.border,
                },
              ]}
              returnKeyType="send"
              onSubmitEditing={send}
            />
            <Pressable
              onPress={send}
              disabled={!draft.trim() || sending}
              style={({ pressed }) => [
                styles.sendBtn,
                { backgroundColor: colors.accent },
                (!draft.trim() || sending) && { opacity: 0.4 },
                pressed && { opacity: 0.85 },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Send comment"
            >
              {sending ? (
                <ActivityIndicator color={sendGlyphColor} size="small" />
              ) : (
                <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
                  <Path
                    d="M5 12h13M13 6l6 6-6 6"
                    stroke={sendGlyphColor}
                    strokeWidth={2.4}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </Svg>
              )}
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: space(3),
    paddingVertical: space(1),
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  pillCompact: {
    paddingVertical: 6,
  },
  pillText: { fontSize: 12, fontWeight: '600' },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.58)',
    justifyContent: 'flex-end',
  },
  backdropTap: { flex: 1 },
  sheet: {
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    maxHeight: '76%',
    minHeight: 220,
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
    paddingBottom: space(3),
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  heading: { fontSize: 18, fontWeight: '600', letterSpacing: -0.2 },
  closeBtn: { paddingVertical: 4, paddingHorizontal: 6 },
  closeText: { fontSize: 15, fontWeight: '600' },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    marginTop: space(3),
    padding: space(3),
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  list: { paddingVertical: space(3), flexGrow: 1 },
  center: { flex: 1, minHeight: 120, alignItems: 'center', justifyContent: 'center' },
  sep: { height: StyleSheet.hairlineWidth, marginVertical: space(2), marginLeft: 46 },
  commentRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space(3) },
  commentMeta: { flexDirection: 'row', alignItems: 'center', gap: space(2) },
  commentAuthor: { fontSize: 14, fontWeight: '600' },
  alertBox: {
    borderRadius: radius.sm,
    paddingHorizontal: space(3),
    paddingVertical: space(2),
    marginBottom: space(2),
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(2),
    paddingTop: space(2),
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  input: {
    flex: 1,
    minWidth: 0,
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: space(4),
    minHeight: 44,
    fontSize: 15,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
