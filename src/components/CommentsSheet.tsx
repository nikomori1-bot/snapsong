import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import { errorMessage, supabase, type PostComment } from '../lib/supabase';
import { Avatar } from './ui';
import { colors, radius, space, type } from '../theme';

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
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.pill,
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
      <Text style={styles.pillText}>{count > 0 ? String(count) : 'Comment'}</Text>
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
}: {
  visible: boolean;
  postId: string | null;
  postOwnerId: string | null;
  currentUserId: string;
  onClose: () => void;
  onCountChange: (postId: string, count: number) => void;
}) {
  const insets = useSafeAreaInsets();
  const [comments, setComments] = useState<PostComment[]>([]);
  const [loading, setLoading] = useState(false);
  const [draft, setDraft] = useState('');
  const [focused, setFocused] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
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
      const { data, error: qErr } = await supabase
        .from('comments')
        .select('id, post_id, user_id, body, created_at, author:profiles(display_name, avatar_url)')
        .eq('post_id', postId)
        .order('created_at', { ascending: true });
      if (qErr) throw qErr;
      const list = (data ?? []) as unknown as PostComment[];
      setComments(list);
      onCountChange(postId, list.length);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [postId, onCountChange]);

  useEffect(() => {
    if (visible && postId) {
      load();
    } else if (!visible) {
      setDraft('');
      setError(null);
    }
  }, [visible, postId, load]);

  async function send() {
    if (!postId) return;
    const text = draft.trim();
    if (!text) return;
    setSending(true);
    setError(null);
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

  function confirmDelete(c: PostComment) {
    const canDelete = c.user_id === currentUserId || postOwnerId === currentUserId;
    if (!canDelete) return;
    Alert.alert('Delete comment?', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          const { error: delErr } = await supabase.from('comments').delete().eq('id', c.id);
          if (delErr) {
            setError(errorMessage(delErr));
            return;
          }
          await load();
        },
      },
    ]);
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
      <KeyboardAvoidingView behavior="padding" style={styles.backdrop}>
        <Pressable style={styles.backdropTap} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            {
              paddingBottom: keyboardHeight > 0 ? space(3) : Math.max(insets.bottom, space(3)),
              maxHeight: keyboardHeight > 0 ? '88%' : '76%',
            },
          ]}
        >
          <View style={styles.handle} />
          <View style={styles.header}>
            <Text style={type.heading}>
              Comments {comments.length > 0 ? `(${comments.length})` : ''}
            </Text>
            <Pressable onPress={onClose} hitSlop={10} style={styles.closeBtn}>
              <Text style={styles.closeText}>Done</Text>
            </Pressable>
          </View>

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
              ItemSeparatorComponent={() => <View style={styles.sep} />}
              ListEmptyComponent={
                <View style={styles.center}>
                  <Text style={type.small}>No comments yet. Say something!</Text>
                </View>
              }
              renderItem={({ item }) => {
                const canDelete = item.user_id === currentUserId || postOwnerId === currentUserId;
                return (
                  <Pressable
                    onLongPress={() => confirmDelete(item)}
                    disabled={!canDelete}
                    style={({ pressed }) => [styles.commentRow, pressed && canDelete && { opacity: 0.7 }]}
                  >
                    <Avatar url={item.author?.avatar_url} name={item.author?.display_name ?? '?'} size={34} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <View style={styles.commentMeta}>
                        <Text style={styles.commentAuthor} numberOfLines={1}>
                          {item.author?.display_name ?? 'Friend'}
                        </Text>
                        <Text style={type.caption}>{timeAgo(item.created_at)}</Text>
                      </View>
                      <Text style={type.body}>{item.body}</Text>
                    </View>
                  </Pressable>
                );
              }}
            />
          )}

          {error ? (
            <View style={styles.alertErr}>
              <Text style={styles.errText}>{error}</Text>
            </View>
          ) : null}

          <View style={styles.composer}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              placeholder="Add a comment..."
              placeholderTextColor={colors.textDim}
              maxLength={500}
              style={[styles.input, focused && styles.inputFocused]}
              returnKeyType="send"
              onSubmitEditing={send}
            />
            <Pressable
              onPress={send}
              disabled={!draft.trim() || sending}
              style={({ pressed }) => [
                styles.sendBtn,
                (!draft.trim() || sending) && { opacity: 0.4 },
                pressed && { opacity: 0.85 },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Send comment"
            >
              {sending ? (
                <ActivityIndicator color={colors.bg} size="small" />
              ) : (
                <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
                  <Path
                    d="M5 12h13M13 6l6 6-6 6"
                    stroke={colors.bg}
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
    backgroundColor: colors.scrim,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderStrong,
  },
  pillCompact: {
    paddingVertical: 6,
  },
  pillText: { color: colors.text, fontSize: 12, fontWeight: '600' },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.58)',
    justifyContent: 'flex-end',
  },
  backdropTap: { flex: 1 },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderStrong,
    maxHeight: '76%',
    minHeight: 220,
    paddingHorizontal: space(4),
  },
  handle: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.borderStrong,
    marginTop: space(2),
    marginBottom: space(2),
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: space(3),
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  closeBtn: { paddingVertical: 4, paddingHorizontal: 6 },
  closeText: { color: colors.accent, fontSize: 15, fontWeight: '600' },
  list: { paddingVertical: space(3), flexGrow: 1 },
  center: { flex: 1, minHeight: 120, alignItems: 'center', justifyContent: 'center' },
  sep: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: space(2), marginLeft: 46 },
  commentRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space(3) },
  commentMeta: { flexDirection: 'row', alignItems: 'center', gap: space(2) },
  commentAuthor: { color: colors.text, fontSize: 14, fontWeight: '600' },
  alertErr: {
    backgroundColor: colors.dangerSoft,
    borderRadius: radius.sm,
    paddingHorizontal: space(3),
    paddingVertical: space(2),
    marginBottom: space(2),
  },
  errText: { color: colors.danger, fontSize: 13 },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(2),
    paddingTop: space(2),
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  input: {
    flex: 1,
    backgroundColor: colors.bg,
    color: colors.text,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: space(4),
    minHeight: 44,
    fontSize: 15,
  },
  inputFocused: { borderColor: colors.accent },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
