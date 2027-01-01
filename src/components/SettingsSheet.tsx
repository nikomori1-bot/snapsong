import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Application from 'expo-application';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { resizeImageToJpegBytes } from '../lib/imageUpload';
import {
  getNotifPrefs,
  registerPushToken,
  scheduleReminders,
  setNotifPrefs,
  setupNotifications,
  unregisterPushToken,
  type NotifPrefs,
} from '../lib/notifications';
import {
  deleteMyAccount,
  errorMessage,
  fetchBlockedUsers,
  supabase,
  unblockUser,
  type Profile,
} from '../lib/supabase';
import { confirmAction } from '../lib/dialogs';
import { useTheme } from '../lib/theme';
import { THEMES, radius, space } from '../theme';
import { Avatar, Button } from './ui';

export function SettingsGearButton({ onPress }: { onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel="Settings"
      style={({ pressed }) => [
        styles.gearBtn,
        {
          backgroundColor: colors.surfaceHigh,
          borderColor: colors.borderStrong,
        },
        pressed && { opacity: 0.75 },
      ]}
    >
      <Svg width={19} height={19} viewBox="0 0 24 24" fill="none">
        <Circle cx={12} cy={12} r={3.2} stroke={colors.text} strokeWidth={1.9} />
        <Path
          d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"
          stroke={colors.text}
          strokeWidth={1.7}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </Pressable>
  );
}

export function SettingsSheet({
  visible,
  me,
  postedToday,
  onClose,
  onProfileUpdated,
  onSignOut,
}: {
  visible: boolean;
  me: Profile;
  postedToday: boolean;
  onClose: () => void;
  onProfileUpdated: (next: Profile) => void;
  onSignOut: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { colors, themeId, setThemeId } = useTheme();
  const [name, setName] = useState(me.display_name);
  const [savingName, setSavingName] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [prefs, setPrefs] = useState<NotifPrefs>({
    dailyReminder: true,
    streakReminder: true,
    friendAlerts: true,
    dmAlerts: true,
  });
  const [blocked, setBlocked] = useState<{ id: string; display_name: string }[]>([]);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

  useEffect(() => {
    if (visible) {
      setName(me.display_name);
      setMsg(null);
      getNotifPrefs().then(setPrefs);
      fetchBlockedUsers().then(setBlocked).catch(() => {});
    }
  }, [visible, me.display_name]);

  async function saveName() {
    const trimmed = name.trim();
    if (!trimmed) {
      setMsg({ text: 'Display name cannot be empty.', ok: false });
      return;
    }
    setSavingName(true);
    setMsg(null);
    try {
      const { data, error } = await supabase
        .from('profiles')
        .update({ display_name: trimmed })
        .eq('id', me.id)
        .select('*')
        .single();
      if (error) throw error;
      onProfileUpdated(data as Profile);
      setMsg({ text: 'Name updated.', ok: true });
    } catch (e) {
      setMsg({ text: errorMessage(e), ok: false });
    } finally {
      setSavingName(false);
    }
  }

  async function changeAvatar() {
    setMsg(null);
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setMsg({ text: 'Photo access is needed to set a profile picture.', ok: false });
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.85,
      allowsEditing: true,
      aspect: [1, 1],
    });
    if (res.canceled || !res.assets[0]) return;

    setUploadingAvatar(true);
    try {
      const bytes = await resizeImageToJpegBytes(res.assets[0].uri, 256, 0.8);

      const path = `${me.id}/avatar-${Date.now()}.jpg`;
      const { error: upErr } = await supabase.storage
        .from('avatars')
        .upload(path, bytes, { contentType: 'image/jpeg', upsert: false });
      if (upErr) throw upErr;

      const { data: pub } = supabase.storage.from('avatars').getPublicUrl(path);
      const { data, error: updErr } = await supabase
        .from('profiles')
        .update({ avatar_url: pub.publicUrl })
        .eq('id', me.id)
        .select('*')
        .single();
      if (updErr) throw updErr;
      onProfileUpdated(data as Profile);
      setMsg({ text: 'Profile picture updated.', ok: true });
    } catch (e) {
      setMsg({ text: errorMessage(e), ok: false });
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function toggleReminder(val: boolean) {
    const next = { ...prefs, dailyReminder: val };
    setPrefs(next);
    await setNotifPrefs(next);
    if (val) {
      const ok = await setupNotifications();
      if (!ok) {
        setMsg({ text: 'Enable notifications in Android Settings to get reminders.', ok: false });
        return;
      }
    }
    await scheduleReminders(postedToday);
  }

  async function toggleStreakReminder(val: boolean) {
    const next = { ...prefs, streakReminder: val };
    setPrefs(next);
    await setNotifPrefs(next);
    if (val) {
      const ok = await setupNotifications();
      if (!ok) {
        setMsg({ text: 'Enable notifications in Android Settings to get reminders.', ok: false });
        return;
      }
    }
    await scheduleReminders(postedToday);
  }

  async function unblock(id: string) {
    try {
      await unblockUser(id);
      setBlocked((prev) => prev.filter((b) => b.id !== id));
    } catch (e) {
      setMsg({ text: errorMessage(e), ok: false });
    }
  }

  async function deleteAccount() {
    const ok = await confirmAction(
      'Delete your account?',
      'This permanently deletes your profile, photos, posts, comments and messages. It cannot be undone.',
      'Delete account',
    );
    if (!ok) return;
    setDeletingAccount(true);
    setMsg(null);
    try {
      await deleteMyAccount();
      onClose();
      onSignOut();
    } catch (e) {
      setMsg({ text: errorMessage(e), ok: false });
    } finally {
      setDeletingAccount(false);
    }
  }

  async function syncPushPrefs(next: NotifPrefs) {
    if (next.friendAlerts || next.dmAlerts) {
      const ok = await setupNotifications();
      if (ok) await registerPushToken(me.id);
      else setMsg({ text: 'Enable notifications in Android Settings to get alerts.', ok: false });
    } else {
      await unregisterPushToken();
    }
  }

  async function toggleFriendAlerts(val: boolean) {
    const next = { ...prefs, friendAlerts: val };
    setPrefs(next);
    await setNotifPrefs(next);
    await syncPushPrefs(next);
  }

  async function toggleDmAlerts(val: boolean) {
    const next = { ...prefs, dmAlerts: val };
    setPrefs(next);
    await setNotifPrefs(next);
    await syncPushPrefs(next);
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
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'padding'} style={styles.backdrop}>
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
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <Text style={[styles.title, { color: colors.text }]}>Settings</Text>
            <Pressable onPress={onClose} hitSlop={10}>
              <Text style={[styles.doneText, { color: colors.accent }]}>Done</Text>
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingVertical: space(4), gap: space(5) }}
          >
            {/* Profile */}
            <View style={styles.section}>
              <Text style={[styles.sectionLabel, { color: colors.textDim }]}>PROFILE</Text>
              <View style={[styles.card, { backgroundColor: colors.bg, borderColor: colors.border }]}>
                <View style={styles.avatarRow}>
                  <Pressable onPress={changeAvatar} disabled={uploadingAvatar}>
                    <Avatar url={me.avatar_url} name={me.display_name} size={60} />
                    {uploadingAvatar ? (
                      <View style={styles.avatarBusy}>
                        <ActivityIndicator color={colors.accent} size="small" />
                      </View>
                    ) : null}
                  </Pressable>
                  <View style={{ flex: 1, gap: space(1) }}>
                    <Text style={[styles.itemTitle, { color: colors.text }]}>{me.display_name}</Text>
                    <Pressable onPress={changeAvatar} disabled={uploadingAvatar}>
                      <Text style={{ color: colors.accent, fontSize: 13, fontWeight: '600' }}>
                        {uploadingAvatar ? 'Uploading...' : 'Change profile picture'}
                      </Text>
                    </Pressable>
                  </View>
                </View>

                <View style={[styles.divider, { backgroundColor: colors.border }]} />

                <Text style={[styles.smallLabel, { color: colors.textDim }]}>Display name</Text>
                <View style={styles.nameRow}>
                  <TextInput
                    value={name}
                    onChangeText={setName}
                    placeholder="Your name"
                    placeholderTextColor={colors.textDim}
                    maxLength={32}
                    style={[
                      styles.input,
                      {
                        backgroundColor: colors.surface,
                        color: colors.text,
                        borderColor: colors.border,
                      },
                    ]}
                    onSubmitEditing={saveName}
                  />
                  <Button
                    label="Save"
                    onPress={saveName}
                    loading={savingName}
                    disabled={!name.trim() || name.trim() === me.display_name}
                    style={{ minHeight: 46, paddingHorizontal: space(4) }}
                  />
                </View>
              </View>
            </View>

            {msg ? (
              <View
                style={[
                  styles.msgBox,
                  { backgroundColor: msg.ok ? colors.accentSoft : colors.dangerSoft },
                ]}
              >
                <Text style={{ color: msg.ok ? colors.accent : colors.danger, fontSize: 13 }}>
                  {msg.text}
                </Text>
              </View>
            ) : null}

            {/* Themes */}
            <View style={styles.section}>
              <Text style={[styles.sectionLabel, { color: colors.textDim }]}>THEME</Text>
              <View style={[styles.card, { backgroundColor: colors.bg, borderColor: colors.border, padding: space(3) }]}>
                <View style={styles.themeGrid}>
                  {THEMES.map((t) => {
                    const active = t.id === themeId;
                    return (
                      <Pressable
                        key={t.id}
                        onPress={() => setThemeId(t.id)}
                        style={({ pressed }) => [
                          styles.themeTile,
                          {
                            backgroundColor: active ? colors.surfaceHigh : 'transparent',
                            borderColor: active ? t.swatch : colors.border,
                            borderWidth: active ? 2 : StyleSheet.hairlineWidth,
                          },
                          pressed && { opacity: 0.8 },
                        ]}
                      >
                        <View style={[styles.swatch, { backgroundColor: t.swatch }]} />
                        <Text numberOfLines={1} style={[styles.themeName, { color: colors.text }]}>
                          {t.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </View>

            {/* Notifications: the iPhone web app has none yet, so it shows no switches. */}
            {Platform.OS === 'web' ? null : (
              <View style={styles.section}>
                <Text style={[styles.sectionLabel, { color: colors.textDim }]}>NOTIFICATIONS</Text>
                <View style={[styles.card, { backgroundColor: colors.bg, borderColor: colors.border, paddingVertical: space(2) }]}>
                  <View style={styles.toggleRow}>
                    <View style={[styles.iconBadge, { backgroundColor: '#FF9500' }]}>
                      <Svg width={15} height={15} viewBox="0 0 24 24" fill="none">
                        <Path
                          d="M18 8a6 6 0 1 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM13.7 21a2 2 0 0 1-3.4 0"
                          stroke="#FFFFFF"
                          strokeWidth={2.2}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </Svg>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.itemTitle, { color: colors.text }]}>Daily reminder</Text>
                      <Text style={[styles.itemDesc, { color: colors.textDim }]}>
                        10:00 AM Israel time if you haven't posted yet
                      </Text>
                    </View>
                    <Switch
                      value={prefs.dailyReminder}
                      onValueChange={toggleReminder}
                      trackColor={{ false: colors.surfaceHigh, true: '#34C759' }}
                      thumbColor="#FFFFFF"
                    />
                  </View>

                  <View style={[styles.dividerIndented, { backgroundColor: colors.border }]} />

                  <View style={styles.toggleRow}>
                    <View style={[styles.iconBadge, { backgroundColor: '#FF5E3A' }]}>
                      <Svg width={15} height={15} viewBox="0 0 24 24" fill="none">
                        <Path
                          d="M12.2 2c.7 3.2 4.8 5.2 4.8 10.2a5 5 0 1 1-10 0c0-1.9.7-3.4 1.8-4.7-.1 1.4.5 2.4 1.5 2.9-.3-3.1.6-6.2 1.9-8.4Z"
                          fill="#FFFFFF"
                        />
                      </Svg>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.itemTitle, { color: colors.text }]}>Streak reminder</Text>
                      <Text style={[styles.itemDesc, { color: colors.textDim }]}>
                        9:00 PM · "Last chance to save your streak"
                      </Text>
                    </View>
                    <Switch
                      value={prefs.streakReminder}
                      onValueChange={toggleStreakReminder}
                      trackColor={{ false: colors.surfaceHigh, true: '#34C759' }}
                      thumbColor="#FFFFFF"
                    />
                  </View>

                  <View style={[styles.dividerIndented, { backgroundColor: colors.border }]} />

                  <View style={styles.toggleRow}>
                    <View style={[styles.iconBadge, { backgroundColor: '#0A84FF' }]}>
                      <Svg width={15} height={15} viewBox="0 0 24 24" fill="none">
                        <Path
                          d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z"
                          stroke="#FFFFFF"
                          strokeWidth={2.2}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </Svg>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.itemTitle, { color: colors.text }]}>Friend posted alerts</Text>
                      <Text style={[styles.itemDesc, { color: colors.textDim }]}>
                        Push notification when a friend shares today
                      </Text>
                    </View>
                    <Switch
                      value={prefs.friendAlerts}
                      onValueChange={toggleFriendAlerts}
                      trackColor={{ false: colors.surfaceHigh, true: '#34C759' }}
                      thumbColor="#FFFFFF"
                    />
                  </View>

                  <View style={[styles.dividerIndented, { backgroundColor: colors.border }]} />

                  <View style={styles.toggleRow}>
                    <View style={[styles.iconBadge, { backgroundColor: '#5856D6' }]}>
                      <Svg width={15} height={15} viewBox="0 0 24 24" fill="none">
                        <Path
                          d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10Z"
                          stroke="#FFFFFF"
                          strokeWidth={2.1}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </Svg>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.itemTitle, { color: colors.text }]}>Direct messages</Text>
                      <Text style={[styles.itemDesc, { color: colors.textDim }]}>
                        Push notification when a friend messages you
                      </Text>
                    </View>
                    <Switch
                      value={prefs.dmAlerts}
                      onValueChange={toggleDmAlerts}
                      trackColor={{ false: colors.surfaceHigh, true: '#34C759' }}
                      thumbColor="#FFFFFF"
                    />
                  </View>
                </View>
              </View>
            )}

            {blocked.length > 0 ? (
              <View style={styles.section}>
                <Text style={[styles.sectionLabel, { color: colors.textDim }]}>BLOCKED PEOPLE</Text>
                <View style={[styles.card, { backgroundColor: colors.bg, borderColor: colors.border }]}>
                  {blocked.map((b) => (
                    <View key={b.id} style={styles.toggleRow}>
                      <Text style={[styles.itemTitle, { color: colors.text, flex: 1 }]} numberOfLines={1}>
                        {b.display_name}
                      </Text>
                      <Button label="Unblock" variant="ghost" onPress={() => unblock(b.id)} />
                    </View>
                  ))}
                </View>
              </View>
            ) : null}

            <Button
              label="Sign out"
              variant="secondary"
              onPress={() => {
                onClose();
                onSignOut();
              }}
            />
            <Button
              label="Delete account"
              variant="ghost"
              loading={deletingAccount}
              onPress={deleteAccount}
            />

            <Text style={[styles.versionText, { color: colors.textDim }]}>
              Snapsong {Application.nativeApplicationVersion ?? '0.1.0'} ({Application.nativeBuildVersion ?? 'dev'})
              {'\n'}Song previews by iTunes Search API
            </Text>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  gearBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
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
    maxHeight: '88%',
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
  title: { fontSize: 20, fontWeight: '700', letterSpacing: -0.3 },
  doneText: { fontSize: 15, fontWeight: '600' },
  section: { gap: space(2) },
  sectionLabel: { fontSize: 12, fontWeight: '600', letterSpacing: 0.6, paddingHorizontal: space(1) },
  card: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: space(4),
    gap: space(3),
  },
  avatarRow: { flexDirection: 'row', alignItems: 'center', gap: space(3) },
  avatarBusy: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 30,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  divider: { height: StyleSheet.hairlineWidth },
  smallLabel: { fontSize: 12, fontWeight: '500' },
  nameRow: { flexDirection: 'row', gap: space(2), alignItems: 'center' },
  input: {
    flex: 1,
    minWidth: 0,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: space(3),
    minHeight: 46,
    fontSize: 15,
  },
  msgBox: {
    borderRadius: radius.sm,
    paddingHorizontal: space(3),
    paddingVertical: space(2),
  },
  themeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space(2),
  },
  themeTile: {
    width: '31%',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: radius.md,
    paddingHorizontal: space(2),
    paddingVertical: space(3),
  },
  swatch: {
    width: 20,
    height: 20,
    borderRadius: 10,
  },
  themeName: {
    fontSize: 12,
    fontWeight: '600',
  },
  iconBadge: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dividerIndented: { height: StyleSheet.hairlineWidth, marginLeft: 42 },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    paddingVertical: 4,
  },
  itemTitle: { fontSize: 15, fontWeight: '600' },
  itemDesc: { fontSize: 12, marginTop: 2, lineHeight: 16 },
  versionText: { fontSize: 12, textAlign: 'center', marginTop: space(1), opacity: 0.75 },
});
