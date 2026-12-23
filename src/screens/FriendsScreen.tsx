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
  const [code, setCode] = useState('');
  const [focused, setFocused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const [scanning, setScanning] = useState(false);
  const [camPerm, requestCamPerm] = useCameraPermissions();
  const scannedOnce = useRef(false);

  const load = useCallback(async () => {
    const { data } = await supabase
      .from('friendships')
      .select('friend:profiles!friendships_friend_id_fkey(id, display_name, avatar_url, friend_code)')
      .eq('user_id', me.id)
      .order('created_at', { ascending: false });
    setFriends(((data ?? []) as unknown as { friend: Profile | null }[]).map((r) => r.friend).filter((f): f is Profile => !!f));
  }, [me.id]);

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

            <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <View style={styles.meHeader}>
                <Avatar url={me.avatar_url} name={me.display_name} size={42} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.meName, { color: colors.text }]} numberOfLines={1}>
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
                <QRCode value={link} size={148} backgroundColor="#FFFFFF" color="#0B0B0C" />
              </View>
              <Text style={{ color: colors.textDim, fontSize: 12, fontWeight: '500', letterSpacing: 0.4 }}>
                YOUR FRIEND CODE
              </Text>
              <View
                style={[
                  styles.codePill,
                  { backgroundColor: colors.accentSoft, borderColor: colors.accent },
                ]}
              >
                <Text selectable style={[styles.code, { color: colors.accent }]}>
                  {me.friend_code}
                </Text>
              </View>
              <Button
                label="Share invite"
                variant="secondary"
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
        renderItem={({ item }) => (
          <Pressable
            onLongPress={() => confirmRemove(item)}
            style={({ pressed }) => [styles.friend, pressed && { opacity: 0.7 }]}
          >
            <Avatar url={item.avatar_url} name={item.display_name} size={42} />
            <Text style={{ color: colors.text, fontSize: 15, fontWeight: '500', flex: 1 }} numberOfLines={1}>
              {item.display_name}
            </Text>
            <Text style={{ color: colors.textDim, fontSize: 12 }}>Hold to remove</Text>
          </Pressable>
        )}
        ListFooterComponent={
          <View style={[styles.footer, { borderTopColor: colors.border }]}>
            <Text style={{ color: colors.textDim, fontSize: 13 }}>Signed in as {me.display_name}</Text>
            <Button label="Sign out" variant="ghost" onPress={onSignOut} />
          </View>
        }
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
  footer: {
    marginTop: space(8),
    paddingTop: space(5),
    borderTopWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    gap: space(1),
  },
  scanFooter: { position: 'absolute', left: space(6), right: space(6), bottom: 0 },
});
