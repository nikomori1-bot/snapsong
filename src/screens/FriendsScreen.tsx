import { useCallback, useEffect, useRef, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { fetchDmSummaries, type DmSummary } from '../lib/dmState';
import { BLOCK_MESSAGE, confirmAction, showNotice } from '../lib/dialogs';
import { israelDate } from '../lib/israelTime';
import {
  acceptFriendRequest,
  blockUser,
  declineFriendRequest,
  errorMessage,
  fetchFriendRequests,
  fetchProfileStats,
  sendFriendRequestByCode,
  supabase,
  type FriendRequestResult,
  type FriendRequestRow,
  type Profile,
} from '../lib/supabase';
import { useTheme } from '../lib/theme';
import { DirectMessageSheet, SendIcon } from '../components/DirectMessageSheet';
import { AccessCardIcon, FriendHistorySheet } from '../components/FriendHistorySheet';
import { SettingsGearButton } from '../components/SettingsSheet';
import { Avatar, Button } from '../components/ui';
import { TAB_BAR_CLEARANCE, radius, space } from '../theme';

export const FRIEND_LINK_PREFIX = 'snapsong://add/';

/** Pulls a friend code out of a scanned QR, a pasted link, or a typed code. */
export function parseFriendCode(input: string): string | null {
  const s = input.trim();
  const fromLink = s.match(/add\/([A-Za-z0-9]{6,12})/);
  const code = (fromLink ? fromLink[1] : s).toUpperCase().replace(/[^A-Z0-9]/g, '');
  return code.length >= 6 && code.length <= 12 ? code : null;
}

export async function addFriendByCode(code: string): Promise<FriendRequestResult> {
  return sendFriendRequestByCode(code);
}

export function FriendsScreen({
  active,
  me,
  refreshKey,
  onOpenSettings,
  onUnreadChange,
  onRequestsChange,
  onRefresh,
  onSignOut,
}: {
  active: boolean;
  me: Profile;
  refreshKey: number;
  onOpenSettings: () => void;
  onUnreadChange?: (hasUnread: boolean) => void;
  onRequestsChange?: (count: number) => void;
  onRefresh?: () => Promise<void>;
  onSignOut: () => void;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [friends, setFriends] = useState<Profile[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [incoming, setIncoming] = useState<FriendRequestRow[]>([]);
  const [outgoing, setOutgoing] = useState<FriendRequestRow[]>([]);
  const [requestBusyId, setRequestBusyId] = useState<string | null>(null);
  const [givenCardIds, setGivenCardIds] = useState<Set<string>>(new Set());
  const [receivedCardIds, setReceivedCardIds] = useState<Set<string>>(new Set());
  const [postedTodayIds, setPostedTodayIds] = useState<Set<string>>(new Set());
  const [friendStreaks, setFriendStreaks] = useState<Record<string, number>>({});
  const [unreadIds, setUnreadIds] = useState<Set<string>>(new Set());
  const [latestDms, setLatestDms] = useState<Record<string, DmSummary>>({});
  const [inboxOpen, setInboxOpen] = useState(false);
  const [dmFriend, setDmFriend] = useState<Profile | null>(null);
  const [selectedFriend, setSelectedFriend] = useState<Profile | null>(null);
  const [code, setCode] = useState('');
  const [focused, setFocused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const [scanning, setScanning] = useState(false);
  const [camPerm, requestCamPerm] = useCameraPermissions();
  const scannedOnce = useRef(false);

  const load = useCallback(async () => {
    const today = israelDate();
    const [fRes, cRes, pRes, dmRes, reqRes] = await Promise.all([
      supabase
        .from('friendships')
        .select('friend:profiles!friendships_friend_id_fkey(id, display_name, avatar_url, friend_code)')
        .eq('user_id', me.id)
        .order('created_at', { ascending: false }),
      supabase.from('access_cards').select('owner_id, viewer_id'),
      supabase.from('posts').select('user_id').eq('post_date', today),
      fetchDmSummaries(me.id),
      fetchFriendRequests(me.id),
    ]);
    const list = ((fRes.data ?? []) as unknown as { friend: Profile | null }[])
      .map((r) => r.friend)
      .filter((f): f is Profile => !!f);
    setFriends(list);
    setIncoming(reqRes.incoming);
    setOutgoing(reqRes.outgoing);
    onRequestsChange?.(reqRes.incoming.length);

    const given = new Set<string>();
    const received = new Set<string>();
    for (const row of (cRes.data ?? []) as { owner_id: string; viewer_id: string }[]) {
      if (row.owner_id === me.id) given.add(row.viewer_id);
      if (row.viewer_id === me.id) received.add(row.owner_id);
    }
    setGivenCardIds(given);
    setReceivedCardIds(received);

    setPostedTodayIds(new Set(((pRes.data ?? []) as { user_id: string }[]).map((r) => r.user_id)));
    setUnreadIds(dmRes.unreadIds);
    setLatestDms(dmRes.latestByFriend);
    onUnreadChange?.(dmRes.unreadIds.size > 0);

    // Fetch streaks for all friends in parallel (non-blocking)
    if (list.length > 0) {
      Promise.all(
        list.map(async (f) => [f.id, (await fetchProfileStats(f.id))?.current_streak ?? 0] as const),
      )
        .then((entries) => {
          const map: Record<string, number> = {};
          for (const [id, s] of entries) map[id] = s;
          setFriendStreaks(map);
        })
        .catch(() => {});
    }
  }, [me.id, onUnreadChange, onRequestsChange]);

  async function toggleAccessCard(friend: Profile) {
    setMessage(null);
    const hasGiven = givenCardIds.has(friend.id);
    try {
      if (hasGiven) {
        const { error } = await supabase
          .from('access_cards')
          .delete()
          .eq('owner_id', me.id)
          .eq('viewer_id', friend.id);
        if (error) throw error;
        setGivenCardIds((prev) => {
          const next = new Set(prev);
          next.delete(friend.id);
          return next;
        });
        setMessage({ text: `Revoked ${friend.display_name}'s Access Card.`, ok: true });
      } else {
        const { error } = await supabase
          .from('access_cards')
          .insert({ owner_id: me.id, viewer_id: friend.id });
        if (error) throw error;
        setGivenCardIds((prev) => new Set([...prev, friend.id]));
        setMessage({ text: `Gave ${friend.display_name} your Access Card.`, ok: true });
      }
    } catch (e) {
      const msg = errorMessage(e);
      setMessage({ text: msg, ok: false });
      showNotice("Couldn't update Access Card", msg);
    }
  }

  useEffect(() => {
    if (active) load();
  }, [active, load, refreshKey]);

  async function add(raw: string) {
    const parsed = parseFriendCode(raw);
    if (!parsed) {
      setMessage({ text: "That doesn't look like a friend code.", ok: false });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const res = await addFriendByCode(parsed);
      if (res.status === 'accepted') {
        setMessage({ text: `You and ${res.profile.display_name} are now friends.`, ok: true });
      } else if (res.status === 'already_friends') {
        setMessage({ text: `You and ${res.profile.display_name} are already friends.`, ok: true });
      } else {
        setMessage({ text: `Friend request sent to ${res.profile.display_name}.`, ok: true });
      }
      setCode('');
      load();
    } catch (e) {
      setMessage({ text: errorMessage(e), ok: false });
    } finally {
      setBusy(false);
    }
  }

  async function handleAccept(req: FriendRequestRow) {
    setRequestBusyId(req.id);
    setMessage(null);
    try {
      const friend = await acceptFriendRequest(req.id);
      setMessage({ text: `You and ${friend.display_name} are now friends.`, ok: true });
      load();
    } catch (e) {
      setMessage({ text: errorMessage(e), ok: false });
    } finally {
      setRequestBusyId(null);
    }
  }

  async function handleDecline(req: FriendRequestRow, isCancel = false) {
    setRequestBusyId(req.id);
    setMessage(null);
    try {
      await declineFriendRequest(req.id);
      setMessage({
        text: isCancel ? `Cancelled request to ${req.profile.display_name}.` : `Declined request from ${req.profile.display_name}.`,
        ok: true,
      });
      load();
    } catch (e) {
      setMessage({ text: errorMessage(e), ok: false });
    } finally {
      setRequestBusyId(null);
    }
  }

  async function openScanner() {
    if (!camPerm?.granted) {
      const res = await requestCamPerm();
      if (!res.granted) {
        setMessage({ text: 'Camera permission is needed to scan a code.', ok: false });
        return;
      }
    }
    scannedOnce.current = false;
    setScanning(true);
  }

  async function confirmRemove(f: Profile) {
    const ok = await confirmAction(`Remove ${f.display_name}?`, "You'll stop seeing each other's posts.", 'Remove');
    if (!ok) return;
    const { error } = await supabase.rpc('remove_friend', { friend: f.id });
    if (error) setMessage({ text: errorMessage(error), ok: false });
    load();
  }

  async function blockRequester(req: FriendRequestRow) {
    if (!(await confirmAction(`Block ${req.profile.display_name}?`, BLOCK_MESSAGE, 'Block'))) return;
    setRequestBusyId(req.id);
    try {
      await blockUser(req.sender_id);
      setMessage({ text: `Blocked ${req.profile.display_name}.`, ok: true });
      load();
    } catch (e) {
      setMessage({ text: errorMessage(e), ok: false });
    } finally {
      setRequestBusyId(null);
    }
  }

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all([load(), onRefresh?.()]);
    } finally {
      setRefreshing(false);
    }
  }, [load, onRefresh]);

  const link = FRIEND_LINK_PREFIX + me.friend_code;

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { paddingTop: insets.top + space(3), backgroundColor: colors.bg }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <FlatList
        data={friends}
        keyExtractor={(f) => f.id}
        contentContainerStyle={{ paddingHorizontal: space(4), paddingBottom: insets.bottom + TAB_BAR_CLEARANCE }}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.accent}
            colors={[colors.accent]}
          />
        }
        ItemSeparatorComponent={() => <View style={[styles.sep, { backgroundColor: colors.border }]} />}
        ListHeaderComponent={
          <View>
            <View style={styles.topRow}>
              <Text style={[styles.title, { color: colors.text }]}>Friends</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(2) }}>
                <Pressable
                  onPress={() => setInboxOpen(true)}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={unreadIds.size > 0 ? 'Messages, unread' : 'Messages'}
                  style={({ pressed }) => [
                    styles.inboxBtn,
                    { backgroundColor: colors.surfaceHigh, borderColor: colors.borderStrong },
                    pressed && { opacity: 0.75 },
                  ]}
                >
                  <SendIcon color={colors.text} size={17} />
                  {unreadIds.size > 0 ? (
                    <View style={[styles.unreadDotTop, { backgroundColor: colors.accent }]} />
                  ) : null}
                </Pressable>
                <SettingsGearButton onPress={onOpenSettings} />
              </View>
            </View>

            <View style={[styles.card, { backgroundColor: colors.surfaceInk, borderColor: colors.border }]}>
              <View style={styles.meHeader}>
                <Avatar url={me.avatar_url} name={me.display_name} size={44} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.meName, { color: colors.surfaceInkText }]} numberOfLines={1}>
                    {me.display_name}
                  </Text>
                  <Pressable onPress={onOpenSettings} hitSlop={6}>
                    <Text style={{ color: colors.accent, fontSize: 12, fontWeight: '600' }}>
                      Edit name & photo
                    </Text>
                  </Pressable>
                </View>
              </View>

              <View style={styles.qr}>
                <QRCode value={link} size={144} backgroundColor="#FFFFFF" color="#0F0F10" />
              </View>
              <Text style={{ color: colors.surfaceInkDim, fontSize: 11, fontWeight: '700', letterSpacing: 0.8 }}>
                YOUR FRIEND CODE
              </Text>
              <View
                style={[
                  styles.codePill,
                  { backgroundColor: colors.accentSoft, borderColor: colors.borderStrong },
                ]}
              >
                <Text selectable style={[styles.code, { color: colors.accent }]}>
                  {me.friend_code}
                </Text>
              </View>
              <Button
                label="Share invite"
                variant="primary"
                arrow
                style={{ alignSelf: 'stretch', marginTop: space(1) }}
                onPress={() =>
                  Share.share({
                    message: `Add me on Snapsong! My friend code is ${me.friend_code}\n${link}`,
                  })
                }
              />
            </View>

            <Text style={[styles.heading, { color: colors.text, marginTop: space(6) }]}>Add a friend</Text>
            <View style={styles.addRow}>
              <TextInput
                value={code}
                onChangeText={setCode}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                placeholder="Friend code"
                placeholderTextColor={colors.textDim}
                autoCapitalize="characters"
                autoCorrect={false}
                autoComplete="off"
                importantForAutofill="no"
                multiline={false}
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.surface,
                    color: colors.text,
                    borderColor: focused ? colors.accent : colors.border,
                  },
                ]}
                onSubmitEditing={() => add(code)}
              />
              <Button label="Add" onPress={() => add(code)} loading={busy} disabled={!code.trim()} />
            </View>
            <Button label="Scan a QR code" variant="secondary" onPress={openScanner} style={{ marginTop: space(3) }} />
            {message ? (
              <View
                style={[
                  styles.alert,
                  { backgroundColor: message.ok ? colors.accentSoft : colors.dangerSoft },
                ]}
              >
                <Text style={[styles.message, { color: message.ok ? colors.accent : colors.danger }]}>
                  {message.text}
                </Text>
              </View>
            ) : null}

            {incoming.length > 0 ? (
              <View style={{ marginTop: space(6) }}>
                <Text style={[styles.heading, { color: colors.text, marginBottom: space(2) }]}>
                  Friend requests ({incoming.length})
                </Text>
                <View style={[styles.requestsCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  {incoming.map((req, idx) => {
                    const isBusy = requestBusyId === req.id;
                    return (
                      <View
                        key={req.id}
                        style={[
                          styles.requestRow,
                          idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
                        ]}
                      >
                        <Avatar url={req.profile.avatar_url} name={req.profile.display_name} size={40} />
                        <View style={{ flex: 1 }}>
                          <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600' }} numberOfLines={1}>
                            {req.profile.display_name}
                          </Text>
                          <Text style={{ color: colors.textDim, fontSize: 12 }}>
                            Wants to be friends
                          </Text>
                          <Pressable
                            disabled={isBusy}
                            onPress={() => blockRequester(req)}
                            hitSlop={6}
                            style={{ alignSelf: 'flex-start' }}
                            accessibilityRole="button"
                            accessibilityLabel={`Block ${req.profile.display_name}`}
                          >
                            <Text style={{ color: colors.danger, fontSize: 12, fontWeight: '600' }}>Block</Text>
                          </Pressable>
                        </View>
                        <Pressable
                          disabled={isBusy}
                          onPress={() => handleAccept(req)}
                          style={({ pressed }) => [
                            styles.reqAcceptBtn,
                            { backgroundColor: colors.accent },
                            (pressed || isBusy) && { opacity: 0.72 },
                          ]}
                          accessibilityRole="button"
                          accessibilityLabel={`Accept friend request from ${req.profile.display_name}`}
                        >
                          <Text style={{ color: colors.accentText, fontSize: 12, fontWeight: '700' }}>Accept</Text>
                        </Pressable>
                        <Pressable
                          disabled={isBusy}
                          onPress={() => handleDecline(req, false)}
                          style={({ pressed }) => [
                            styles.reqDeclineBtn,
                            { backgroundColor: colors.surfaceHigh, borderColor: colors.border },
                            (pressed || isBusy) && { opacity: 0.72 },
                          ]}
                          accessibilityRole="button"
                          accessibilityLabel={`Decline friend request from ${req.profile.display_name}`}
                        >
                          <Text style={{ color: colors.textDim, fontSize: 12, fontWeight: '700' }}>✕</Text>
                        </Pressable>
                      </View>
                    );
                  })}
                </View>
              </View>
            ) : null}

            <Text style={[styles.heading, { color: colors.text, marginTop: space(6), marginBottom: space(2) }]}>
              {friends.length ? `Your friends (${friends.length})` : 'No friends added yet'}
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          const gaveCard = givenCardIds.has(item.id);
          const hasTheirCard = receivedCardIds.has(item.id);
          const postedToday = postedTodayIds.has(item.id);
          const streak = friendStreaks[item.id] ?? 0;
          const hasUnread = unreadIds.has(item.id);
          return (
            <Pressable
              onPress={() => setSelectedFriend(item)}
              onLongPress={() => confirmRemove(item)}
              style={({ pressed }) => [styles.friend, pressed && { opacity: 0.72 }]}
            >
              <View style={{ position: 'relative' }}>
                <Avatar url={item.avatar_url} name={item.display_name} size={42} />
                {hasUnread ? (
                  <View style={[styles.rowUnreadDot, { backgroundColor: colors.accent, borderColor: colors.bg }]} />
                ) : null}
              </View>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600', flexShrink: 1 }} numberOfLines={1}>
                    {item.display_name}
                  </Text>
                  {streak > 0 ? (
                    <View style={[styles.miniBadge, { backgroundColor: colors.accentSoft }]}>
                      <Svg width={10} height={10} viewBox="0 0 24 24" fill="none">
                        <Path
                          d="M12 2.5c.8 3.2 4.5 5.4 4.5 9.8a4.5 4.5 0 1 1-9 0c0-1.6.6-2.9 1.6-4.1-.2 1.3.4 2.2 1.3 2.7-.2-2.9.6-6.2 1.6-8.4Z"
                          fill={colors.accent}
                        />
                      </Svg>
                      <Text style={{ color: colors.accent, fontSize: 10, fontWeight: '700' }}>{streak}</Text>
                    </View>
                  ) : null}
                  {postedToday ? (
                    <View style={[styles.miniBadge, { backgroundColor: colors.surfaceHigh }]}>
                      <Text style={{ color: colors.text, fontSize: 10, fontWeight: '700' }}>Today</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={{ color: hasUnread ? colors.accent : hasTheirCard ? colors.accent : colors.textDim, fontSize: 12, marginTop: 1 }}>
                  {hasUnread ? 'New message · Tap to open' : hasTheirCard ? 'Tap to view history' : 'Tap to view profile'}
                </Text>
              </View>
              <Pressable
                onPress={() => toggleAccessCard(item)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={gaveCard ? `Revoke Access Card from ${item.display_name}` : `Give Access Card to ${item.display_name}`}
                style={({ pressed }) => [
                  styles.cardBtn,
                  {
                    backgroundColor: gaveCard ? colors.accentSoft : colors.surfaceHigh,
                    borderColor: gaveCard ? colors.accent : colors.border,
                  },
                  pressed && { opacity: 0.75 },
                ]}
              >
                <AccessCardIcon color={gaveCard ? colors.accent : colors.textDim} filled={gaveCard} size={15} />
                <Text style={{ color: gaveCard ? colors.accent : colors.textDim, fontSize: 11, fontWeight: '700' }}>
                  {gaveCard ? 'Card' : 'Give'}
                </Text>
              </Pressable>
            </Pressable>
          );
        }}
        ListFooterComponent={
          <View>
            {outgoing.length > 0 ? (
              <View style={{ marginTop: space(6) }}>
                <Text style={[styles.heading, { color: colors.text, marginBottom: space(2) }]}>
                  Sent requests ({outgoing.length})
                </Text>
                <View style={[styles.requestsCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  {outgoing.map((req, idx) => {
                    const isBusy = requestBusyId === req.id;
                    return (
                      <View
                        key={req.id}
                        style={[
                          styles.requestRow,
                          idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
                        ]}
                      >
                        <Avatar url={req.profile.avatar_url} name={req.profile.display_name} size={38} />
                        <View style={{ flex: 1 }}>
                          <Text style={{ color: colors.text, fontSize: 14, fontWeight: '600' }} numberOfLines={1}>
                            {req.profile.display_name}
                          </Text>
                          <Text style={{ color: colors.textDim, fontSize: 12 }}>Pending approval</Text>
                        </View>
                        <Pressable
                          disabled={isBusy}
                          onPress={() => handleDecline(req, true)}
                          style={({ pressed }) => [
                            styles.reqDeclineBtn,
                            { backgroundColor: colors.surfaceHigh, borderColor: colors.border, paddingHorizontal: 12 },
                            (pressed || isBusy) && { opacity: 0.72 },
                          ]}
                          accessibilityRole="button"
                          accessibilityLabel={`Cancel friend request to ${req.profile.display_name}`}
                        >
                          <Text style={{ color: colors.textDim, fontSize: 12, fontWeight: '600' }}>Cancel</Text>
                        </Pressable>
                      </View>
                    );
                  })}
                </View>
              </View>
            ) : null}

            <View style={[styles.footer, { borderTopColor: colors.border }]}>
              <Text style={{ color: colors.textDim, fontSize: 13 }}>Signed in as {me.display_name}</Text>
              <Button label="Sign out" variant="ghost" onPress={onSignOut} />
            </View>
          </View>
        }
      />

      <FriendHistorySheet
        visible={!!selectedFriend}
        friend={selectedFriend}
        currentUserId={me.id}
        gaveCard={selectedFriend ? givenCardIds.has(selectedFriend.id) : false}
        hasCardFromThem={selectedFriend ? receivedCardIds.has(selectedFriend.id) : false}
        onToggleCard={toggleAccessCard}
        onClose={() => {
          setSelectedFriend(null);
          load();
        }}
      />

      <DirectMessageSheet
        visible={!!dmFriend}
        friend={dmFriend}
        currentUserId={me.id}
        onClose={() => {
          setDmFriend(null);
          load();
        }}
      />

      <Modal
        visible={inboxOpen}
        animationType="slide"
        transparent
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setInboxOpen(false)}
      >
        <View style={styles.inboxBackdrop}>
          <Pressable style={{ flex: 1 }} onPress={() => setInboxOpen(false)} />
          <View
            style={[
              styles.inboxSheet,
              {
                backgroundColor: colors.surface,
                borderColor: colors.borderStrong,
                paddingBottom: Math.max(insets.bottom, space(4)),
              },
            ]}
          >
            <View style={[styles.inboxHandle, { backgroundColor: colors.borderStrong }]} />
            <View style={[styles.inboxHeader, { borderBottomColor: colors.border }]}>
              <Text style={[styles.inboxTitle, { color: colors.text }]}>Messages</Text>
              <Pressable onPress={() => setInboxOpen(false)} hitSlop={10}>
                <Text style={{ color: colors.accent, fontSize: 15, fontWeight: '600' }}>Done</Text>
              </Pressable>
            </View>
            <FlatList
              data={[...friends].sort((a, b) => {
                const ta = latestDms[a.id]?.created_at ?? '';
                const tb = latestDms[b.id]?.created_at ?? '';
                return tb.localeCompare(ta);
              })}
              keyExtractor={(f) => f.id}
              contentContainerStyle={{ paddingVertical: space(2) }}
              ItemSeparatorComponent={() => <View style={[styles.sep, { backgroundColor: colors.border }]} />}
              ListEmptyComponent={
                <View style={{ padding: space(6), alignItems: 'center' }}>
                  <Text style={{ color: colors.textDim, fontSize: 13 }}>Add a friend to start messaging.</Text>
                </View>
              }
              renderItem={({ item }) => {
                const summary = latestDms[item.id];
                const isUnread = unreadIds.has(item.id);
                return (
                  <Pressable
                    onPress={() => {
                      setInboxOpen(false);
                      setDmFriend(item);
                    }}
                    style={({ pressed }) => [styles.friend, pressed && { opacity: 0.72 }]}
                  >
                    <Avatar url={item.avatar_url} name={item.display_name} size={42} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: colors.text, fontSize: 15, fontWeight: isUnread ? '700' : '600' }} numberOfLines={1}>
                        {item.display_name}
                      </Text>
                      <Text
                        style={{
                          color: isUnread ? colors.text : colors.textDim,
                          fontSize: 13,
                          fontWeight: isUnread ? '600' : '400',
                          marginTop: 1,
                        }}
                        numberOfLines={1}
                      >
                        {summary ? `${summary.fromMe ? 'You: ' : ''}${summary.body}` : 'Tap to start a conversation'}
                      </Text>
                    </View>
                    {isUnread ? (
                      <View style={{ width: 9, height: 9, borderRadius: 4.5, backgroundColor: colors.accent }} />
                    ) : null}
                  </Pressable>
                );
              }}
            />
          </View>
        </View>
      </Modal>

      <Modal visible={scanning} animationType="slide" onRequestClose={() => setScanning(false)}>
        <View style={{ flex: 1, backgroundColor: '#000' }}>
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={({ data }) => {
              if (scannedOnce.current) return;
              scannedOnce.current = true;
              setScanning(false);
              add(data);
            }}
          />
          <View style={[styles.scanFooter, { paddingBottom: insets.bottom + space(6) }]}>
            <Text style={{ color: '#F4F2EE', fontSize: 15, textAlign: 'center', marginBottom: space(4) }}>
              Point at a friend's Snapsong QR code
            </Text>
            <Button label="Cancel" variant="secondary" onPress={() => setScanning(false)} />
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 28, fontWeight: '700', letterSpacing: -0.6 },
  heading: { fontSize: 18, fontWeight: '600', letterSpacing: -0.2 },
  card: {
    marginTop: space(4),
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: space(5),
    alignItems: 'center',
    gap: space(2),
  },
  meHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    alignSelf: 'stretch',
    marginBottom: space(2),
  },
  meName: { fontSize: 16, fontWeight: '600' },
  qr: { padding: space(3), backgroundColor: '#FFFFFF', borderRadius: radius.md, marginBottom: space(2) },
  codePill: {
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: space(5),
    paddingVertical: space(2),
    marginBottom: space(1),
  },
  code: { fontSize: 26, fontWeight: '800', letterSpacing: 4 },
  addRow: { flexDirection: 'row', gap: space(2), marginTop: space(3) },
  input: {
    flex: 1,
    minWidth: 0, // browsers give inputs a default width that pushes the button off screen
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: space(4),
    minHeight: 50,
    fontSize: 16,
    letterSpacing: 2,
  },
  alert: { marginTop: space(3), borderRadius: radius.sm, paddingHorizontal: space(3), paddingVertical: space(2) },
  message: { fontSize: 13 },
  sep: { height: StyleSheet.hairlineWidth, marginLeft: 54 },
  friend: { flexDirection: 'row', alignItems: 'center', gap: space(3), paddingVertical: space(3) },
  cardBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  requestsCard: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  requestRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    paddingHorizontal: space(3),
    paddingVertical: space(3),
  },
  reqAcceptBtn: {
    borderRadius: radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 7,
    minHeight: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reqDeclineBtn: {
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
    paddingVertical: 7,
    minHeight: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: {
    marginTop: space(8),
    paddingTop: space(5),
    borderTopWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    gap: space(1),
  },
  scanFooter: { position: 'absolute', left: space(6), right: space(6), bottom: 0 },
  inboxBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  unreadDotTop: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  rowUnreadDot: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 11,
    height: 11,
    borderRadius: 5.5,
    borderWidth: 2,
  },
  miniBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.pill,
  },
  inboxBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.58)',
    justifyContent: 'flex-end',
  },
  inboxSheet: {
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    borderTopWidth: StyleSheet.hairlineWidth,
    maxHeight: '78%',
    minHeight: '42%',
    paddingHorizontal: space(4),
  },
  inboxHandle: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 2,
    marginTop: space(2),
    marginBottom: space(2),
  },
  inboxHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: space(3),
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  inboxTitle: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
});
