import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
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
import { markThreadRead } from '../lib/dmState';
import { notifyDm } from '../lib/notifications';
import { errorMessage, supabase, type Post, type Profile } from '../lib/supabase';
import { useTheme } from '../lib/theme';
import { Avatar } from './ui';
import { radius, space } from '../theme';

type DirectMessage = {
  id: string;
  sender_id: string;
  recipient_id: string;
  post_id: string | null;
  body: string;
  created_at: string;
};

export function SendIcon({ color, size = 15 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M21 3 10.5 13.5M21 3l-6.5 18-4-7.5L3 9.5 21 3Z"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function formatTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export function DirectMessageSheet({
  visible,
  friend,
  currentUserId,
  initialReplyPost = null,
  onClose,
}: {
  visible: boolean;
  friend: Profile | null;
  currentUserId: string;
  initialReplyPost?: Post | null;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const listRef = useRef<FlatList<DirectMessage>>(null);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [replyPost, setReplyPost] = useState<Post | null>(null);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!friend) return;
    try {
      const { data, error: qErr } = await supabase
        .from('messages')
        .select('id, sender_id, recipient_id, post_id, body, created_at')
        .or(
          `and(sender_id.eq.${currentUserId},recipient_id.eq.${friend.id}),and(sender_id.eq.${friend.id},recipient_id.eq.${currentUserId})`,
        )
        .order('created_at', { ascending: false }) // newest 200, shown oldest first below
        .limit(200);
      if (qErr) throw qErr;
      setMessages(((data ?? []) as DirectMessage[]).reverse());
      setError(null);
      markThreadRead(friend.id);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [friend, currentUserId]);

  useEffect(() => {
    if (!visible || !friend) {
      setDraft('');
      setError(null);
      setReplyPost(null);
      setMessages([]);
      return;
    }
    setReplyPost(initialReplyPost ?? null);
    setLoading(true);
    load();
    const timer = setInterval(load, 4000);
    return () => clearInterval(timer);
  }, [visible, friend, initialReplyPost, load]);

  async function send() {
    if (!friend || sending) return;
    const text = draft.trim();
    if (!text) return;
    setSending(true);
    setError(null);
    try {
      const { data: inserted, error: insErr } = await supabase
        .from('messages')
        .insert({
          sender_id: currentUserId,
          recipient_id: friend.id,
          post_id: replyPost?.id ?? null,
          body: text,
        })
        .select('id')
        .single();
      if (insErr) throw insErr;
      if (inserted?.id) notifyDm(inserted.id);
      setDraft('');
      setReplyPost(null);
      await load();
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 80);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSending(false);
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
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : 'padding'}
      >
        <Pressable style={styles.backdropTap} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surface,
              borderColor: colors.borderStrong,
              paddingBottom: Math.max(insets.bottom, space(3)),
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
                      Private message
                    </Text>
                  </View>
                </View>
                <Pressable onPress={onClose} hitSlop={10}>
                  <Text style={[styles.doneText, { color: colors.accent }]}>Done</Text>
                </Pressable>
              </View>

              {loading ? (
                <View style={styles.center}>
                  <ActivityIndicator color={colors.accent} />
                </View>
              ) : (
                <FlatList
                  ref={listRef}
                  data={messages}
                  keyExtractor={(m) => m.id}
                  contentContainerStyle={styles.listContent}
                  onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
                  ListEmptyComponent={
                    <View style={styles.center}>
                      <Text style={{ color: colors.textDim, fontSize: 13, textAlign: 'center' }}>
                        No messages yet. Say hi to {friend.display_name}!
                      </Text>
                    </View>
                  }
                  renderItem={({ item }) => {
                    const mine = item.sender_id === currentUserId;
                    return (
                      <View style={[styles.msgRow, mine ? styles.msgRight : styles.msgLeft]}>
                        <View
                          style={[
                            styles.bubble,
                            mine
                              ? { backgroundColor: colors.accent }
                              : {
                                  backgroundColor: colors.surfaceHigh,
                                  borderWidth: StyleSheet.hairlineWidth,
                                  borderColor: colors.border,
                                },
                          ]}
                        >
                          {item.post_id ? (
                            <Text
                              style={[
                                styles.replyTag,
                                { color: mine ? colors.accentText : colors.accent },
                              ]}
                            >
                              Replied to a post
                            </Text>
                          ) : null}
                          <Text
                            style={[
                              styles.msgText,
                              { color: mine ? colors.accentText : colors.text },
                            ]}
                          >
                            {item.body}
                          </Text>
                          <Text
                            style={[
                              styles.time,
                              {
                                color: mine
                                  ? 'rgba(0,0,0,0.52)'
                                  : colors.textDim,
                              },
                            ]}
                          >
                            {formatTime(item.created_at)}
                          </Text>
                        </View>
                      </View>
                    );
                  }}
                />
              )}

              {error ? (
                <View style={[styles.errorBox, { backgroundColor: colors.dangerSoft }]}>
                  <Text style={{ color: colors.danger, fontSize: 12 }}>{error}</Text>
                </View>
              ) : null}

              {replyPost ? (
                <View
                  style={[
                    styles.replyBanner,
                    { backgroundColor: colors.accentSoft, borderColor: colors.border },
                  ]}
                >
                  <Text style={{ color: colors.accent, fontSize: 12, fontWeight: '600', flex: 1 }} numberOfLines={1}>
                    Replying to {replyPost.track_name}
                  </Text>
                  <Pressable onPress={() => setReplyPost(null)} hitSlop={8}>
                    <Text style={{ color: colors.accent, fontSize: 16, fontWeight: '700' }}>×</Text>
                  </Pressable>
                </View>
              ) : null}

              <View style={[styles.inputRow, { borderTopColor: colors.border }]}>
                <TextInput
                  value={draft}
                  onChangeText={setDraft}
                  placeholder={replyPost ? 'Write a private reply…' : `Message ${friend.display_name}…`}
                  placeholderTextColor={colors.textDim}
                  multiline
                  maxLength={1000}
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.bg,
                      color: colors.text,
                      borderColor: colors.borderStrong,
                    },
                  ]}
                />
                <Pressable
                  onPress={send}
                  disabled={!draft.trim() || sending}
                  style={({ pressed }) => [
                    styles.sendBtn,
                    { backgroundColor: colors.accent },
                    (!draft.trim() || sending) && { opacity: 0.4 },
                    pressed && { opacity: 0.8 },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="Send message"
                >
                  {sending ? (
                    <ActivityIndicator color={colors.accentText} size="small" />
                  ) : (
                    <SendIcon color={colors.accentText} size={17} />
                  )}
                </Pressable>
              </View>
            </>
          ) : null}
        </View>
      </KeyboardAvoidingView>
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
    maxHeight: '84%',
    minHeight: '52%',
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
    paddingHorizontal: space(4),
    paddingBottom: space(3),
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: space(3), flex: 1 },
  name: { fontSize: 16, fontWeight: '700', letterSpacing: -0.2 },
  doneText: { fontSize: 15, fontWeight: '600' },
  listContent: {
    paddingHorizontal: space(4),
    paddingVertical: space(3),
    gap: space(2),
    flexGrow: 1,
  },
  center: {
    flex: 1,
    minHeight: 160,
    alignItems: 'center',
    justifyContent: 'center',
    padding: space(6),
  },
  msgRow: { flexDirection: 'row' },
  msgRight: { justifyContent: 'flex-end' },
  msgLeft: { justifyContent: 'flex-start' },
  bubble: {
    maxWidth: '78%',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 9,
    gap: 2,
  },
  replyTag: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    opacity: 0.85,
  },
  msgText: { fontSize: 15, lineHeight: 20 },
  time: { fontSize: 10, alignSelf: 'flex-end', marginTop: 2 },
  errorBox: {
    marginHorizontal: space(4),
    marginBottom: space(2),
    borderRadius: radius.sm,
    paddingHorizontal: space(3),
    paddingVertical: space(2),
  },
  replyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(2),
    marginHorizontal: space(4),
    marginBottom: space(2),
    paddingHorizontal: space(3),
    paddingVertical: 7,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: space(2),
    paddingHorizontal: space(4),
    paddingTop: space(2),
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    maxHeight: 110,
    borderRadius: 22,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 10,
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
