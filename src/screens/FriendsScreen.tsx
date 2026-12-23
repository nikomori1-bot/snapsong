import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { errorMessage, supabase, type Profile } from '../lib/supabase';
import { useTheme } from '../lib/theme';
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

export async function addFriendByCode(code: string): Promise<Profile> {
  const { data, error } = await supabase.rpc('add_friend', { code });
  if (error) throw error;
  return data as Profile;
}

export function FriendsScreen({
  active,
  me,
  refreshKey,
  onOpenSettings,
  onSignOut,
}: {
  active: boolean;
  me: Profile;
  refreshKey: number;
  onOpenSettings: () => void;
  onSignOut: () => void;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [friends, setFriends] = useState<Profile[]>([]);
  const [givenCardIds, setGivenCardIds] = useState<Set<string>>(new Set());
  const [receivedCardIds, setReceivedCardIds] = useState<Set<string>>(new Set());
  const [selectedFriend, setSelectedFriend] = useState<Profile | null>(null);
  const [code, setCode] = useState('');
  const [focused, setFocused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const [scanning, setScanning] = useState(false);
  const [camPerm, requestCamPerm] = useCameraPermissions();
  const scannedOnce = useRef(false);

  const load = useCallback(async () => {
    const [fRes, cRes] = await Promise.all([
      supabase
        .from('friendships')
        .select('friend:profiles!friendships_friend_id_fkey(id, display_name, avatar_url, friend_code)')
        .eq('user_id', me.id)
        .order('created_at', { ascending: false }),
      supabase
        .from('access_cards')
        .select('owner_id, viewer_id'),
    ]);
    setFriends(
      ((fRes.data ?? []) as unknown as { friend: Profile | null }[])
        .map((r) => r.friend)
        .filter((f): f is Profile => !!f),
    );
    const given = new Set<string>();
    const received = new Set<string>();
    for (const row of (cRes.data ?? []) as { owner_id: string; viewer_id: string }[]) {
      if (row.owner_id === me.id) given.add(row.viewer_id);
      if (row.viewer_id === me.id) received.add(row.owner_id);
    }
    setGivenCardIds(given);
    setReceivedCardIds(received);
  }, [me.id]);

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
      Alert.alert("Couldn't update Access Card", msg);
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
      const friend = await addFriendByCode(parsed);
      setMessage({ text: `You and ${friend.display_name} are now friends.`, ok: true });
      setCode('');
      load();
    } catch (e) {
      setMessage({ text: errorMessage(e), ok: false });
    } finally {
      setBusy(false);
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

  function confirmRemove(f: Profile) {
    Alert.alert(`Remove ${f.display_name}?`, "You'll stop seeing each other's posts.", [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          await supabase.rpc('remove_friend', { friend: f.id });
          load();
        },
      },
    ]);
  }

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
        ItemSeparatorComponent={() => <View style={[styles.sep, { backgroundColor: colors.border }]} />}
        ListHeaderComponent={
          <View>
            <View style={styles.topRow}>
              <Text style={[styles.title, { color: colors.text }]}>Friends</Text>
              <SettingsGearButton onPress={onOpenSettings} />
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

            <Text style={[styles.heading, { color: colors.text, marginTop: space(6), marginBottom: space(2) }]}>
              {friends.length ? `Your friends (${friends.length})` : 'No friends added yet'}
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          const gaveCard = givenCardIds.has(item.id);
          const hasTheirCard = receivedCardIds.has(item.id);
          return (
            <Pressable
              onPress={() => setSelectedFriend(item)}
              onLongPress={() => confirmRemove(item)}
              style={({ pressed }) => [styles.friend, pressed && { opacity: 0.72 }]}
            >
              <Avatar url={item.avatar_url} name={item.display_name} size={42} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600' }} numberOfLines={1}>
                  {item.display_name}
                </Text>
                <Text style={{ color: hasTheirCard ? colors.accent : colors.textDim, fontSize: 12, marginTop: 1 }}>
                  {hasTheirCard ? 'Tap to view history' : 'Hold to remove'}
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
          <View style={[styles.footer, { borderTopColor: colors.border }]}>
            <Text style={{ color: colors.textDim, fontSize: 13 }}>Signed in as {me.display_name}</Text>
            <Button label="Sign out" variant="ghost" onPress={onSignOut} />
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
        onClose={() => setSelectedFriend(null)}
      />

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
  footer: {
    marginTop: space(8),
    paddingTop: space(5),
    borderTopWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    gap: space(1),
  },
  scanFooter: { position: 'absolute', left: space(6), right: space(6), bottom: 0 },
});
