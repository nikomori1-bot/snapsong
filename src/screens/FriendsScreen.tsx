import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, FlatList, Modal, Pressable, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { errorMessage, supabase, type Profile } from '../lib/supabase';
import { Avatar, Button } from '../components/ui';
import { colors, space, type } from '../theme';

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
  onSignOut,
}: {
  active: boolean;
  me: Profile;
  refreshKey: number;
  onSignOut: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [friends, setFriends] = useState<Profile[]>([]);
  const [code, setCode] = useState('');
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
    <View style={[styles.screen, { paddingTop: insets.top + space(3) }]}>
      <FlatList
        data={friends}
        keyExtractor={(f) => f.id}
        contentContainerStyle={{ paddingHorizontal: space(4), paddingBottom: space(8) }}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View>
            <Text style={type.title}>Friends</Text>

            <View style={styles.card}>
              <View style={styles.qr}>
                <QRCode value={link} size={150} backgroundColor="#FFFFFF" color="#000000" />
              </View>
              <Text style={type.small}>Your friend code</Text>
              <Text selectable style={styles.code}>{me.friend_code}</Text>
              <Button
                label="Share invite"
                variant="secondary"
                style={{ alignSelf: 'stretch' }}
                onPress={() =>
                  Share.share({
                    message: `Add me on Snapsong! My friend code is ${me.friend_code}\n${link}`,
                  })
                }
              />
            </View>

            <Text style={[type.heading, { marginTop: space(6) }]}>Add a friend</Text>
            <View style={styles.addRow}>
              <TextInput
                value={code}
                onChangeText={setCode}
                placeholder="Friend code"
                placeholderTextColor={colors.textDim}
                autoCapitalize="characters"
                autoCorrect={false}
                style={styles.input}
                onSubmitEditing={() => add(code)}
              />
              <Button label="Add" onPress={() => add(code)} loading={busy} disabled={!code.trim()} />
            </View>
            <Button label="Scan a QR code" variant="secondary" onPress={openScanner} style={{ marginTop: space(3) }} />
            {message ? (
              <Text style={[styles.message, { color: message.ok ? colors.accent : colors.danger }]}>{message.text}</Text>
            ) : null}

            <Text style={[type.heading, { marginTop: space(6), marginBottom: space(2) }]}>
              {friends.length ? `Your friends (${friends.length})` : 'No friends added yet'}
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <Pressable onLongPress={() => confirmRemove(item)} style={styles.friend}>
            <Avatar url={item.avatar_url} name={item.display_name} size={40} />
            <Text style={[type.body, { flex: 1 }]} numberOfLines={1}>{item.display_name}</Text>
            <Text style={type.small}>Hold to remove</Text>
          </Pressable>
        )}
        ListFooterComponent={
          <View style={{ marginTop: space(10), alignItems: 'center', gap: space(2) }}>
            <Text style={type.small}>Signed in as {me.display_name}</Text>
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
            <Text style={[type.body, { textAlign: 'center', marginBottom: space(4) }]}>
              Point at a friend's Snapsong QR code
            </Text>
            <Button label="Cancel" variant="secondary" onPress={() => setScanning(false)} />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  card: {
    marginTop: space(5),
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: space(5),
    alignItems: 'center',
    gap: space(2),
  },
  qr: { padding: space(3), backgroundColor: '#FFFFFF', borderRadius: 14, marginBottom: space(2) },
  code: { color: colors.text, fontSize: 28, fontWeight: '800', letterSpacing: 4, marginBottom: space(2) },
  addRow: { flexDirection: 'row', gap: space(2), marginTop: space(3) },
  input: {
    flex: 1,
    backgroundColor: colors.surface,
    color: colors.text,
    borderRadius: 14,
    paddingHorizontal: space(4),
    minHeight: 48,
    fontSize: 16,
    letterSpacing: 2,
  },
  message: { marginTop: space(3), fontSize: 14 },
  friend: { flexDirection: 'row', alignItems: 'center', gap: space(3), paddingVertical: space(2) },
  scanFooter: { position: 'absolute', left: space(6), right: space(6), bottom: 0 },
});
