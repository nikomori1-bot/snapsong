import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as ExpoLinking from 'expo-linking';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import type { Session } from '@supabase/supabase-js';
import { AudioProvider, useAudio } from './src/lib/audio';
import { registerPushToken, scheduleReminders, setupNotifications } from './src/lib/notifications';
import { checkForUpdate, type LatestRelease } from './src/lib/updates';
import { supabase, withPhotoUrls, type Post, type Profile } from './src/lib/supabase';
import { ThemeProvider, useTheme } from './src/lib/theme';
import { SignInScreen } from './src/screens/SignInScreen';
import { FeedScreen } from './src/screens/FeedScreen';
import { PostScreen } from './src/screens/PostScreen';
import { HistoryCard, HistoryScreen } from './src/screens/HistoryScreen';
import { FriendsScreen, addFriendByCode, parseFriendCode } from './src/screens/FriendsScreen';
import { SettingsSheet } from './src/components/SettingsSheet';
import { Button } from './src/components/ui';
import { MEDIA_GLASS_BG, MEDIA_GLASS_BORDER, TAB_BAR_CLEARANCE, radius, space } from './src/theme';

function TabIcon({ tab, color }: { tab: Tab; color: string }) {
  if (tab === 'feed') {
    return (
      <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
        <Rect x={4} y={3} width={16} height={18} rx={4} stroke={color} strokeWidth={1.9} />
        <Circle cx={12} cy={10} r={2.5} stroke={color} strokeWidth={1.9} />
        <Path d="M8.5 16.5h7" stroke={color} strokeWidth={1.9} strokeLinecap="round" />
      </Svg>
    );
  }
  if (tab === 'post') {
    return (
      <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
        <Rect x={3.5} y={3.5} width={17} height={17} rx={5} stroke={color} strokeWidth={1.9} />
        <Path d="M12 8v8M8 12h8" stroke={color} strokeWidth={1.9} strokeLinecap="round" />
      </Svg>
    );
  }
  if (tab === 'history') {
    return (
      <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
        <Circle cx={12} cy={12} r={8.5} stroke={color} strokeWidth={1.9} />
        <Path d="M12 7.5V12l3 2" stroke={color} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    );
  }
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
      <Circle cx={9.5} cy={8.5} r={3.2} stroke={color} strokeWidth={1.9} />
      <Path d="M3.5 19c0-2.8 2.7-4.8 6-4.8s6 2 6 4.8" stroke={color} strokeWidth={1.9} strokeLinecap="round" />
      <Circle cx={17} cy={9.5} r={2.2} stroke={color} strokeWidth={1.8} />
      <Path d="M17.5 14.5c2 .3 3.5 1.8 3.5 3.8" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
    </Svg>
  );
}

type Tab = 'feed' | 'post' | 'history' | 'friends';
const TABS: { key: Tab; label: string }[] = [
  { key: 'feed', label: 'Today' },
  { key: 'post', label: 'Post' },
  { key: 'history', label: 'History' },
  { key: 'friends', label: 'Friends' },
];

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AudioProvider>
          <ThemedRoot />
        </AudioProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function ThemedRoot() {
  const { isDark } = useTheme();
  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Root />
    </>
  );
}

function Root() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  if (session === undefined) return <Splash />;
  if (!session) return <SignInScreen />;
  return <Main userId={session.user.id} />;
}

function Splash() {
  const { colors } = useTheme();
  return (
    <View style={[styles.fill, { backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }]}>
      <ActivityIndicator color={colors.accent} />
    </View>
  );
}

function Main({ userId }: { userId: string }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { stop } = useAudio();
  const [tab, setTab] = useState<Tab>('feed');
  const [me, setMe] = useState<Profile | null>(null);
  const [todayPost, setTodayPost] = useState<(Post & { photoUrl?: string }) | null | undefined>(undefined);
  const [refreshKey, setRefreshKey] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [update, setUpdate] = useState<LatestRelease | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const loadMe = useCallback(async () => {
    const { data } = await supabase.from('profiles').select('*').eq('id', userId).single();
    if (data) setMe(data as Profile);
  }, [userId]);

  const loadToday = useCallback(async () => {
    const { data: today } = await supabase.rpc('israel_today');
    const { data } = await supabase
      .from('posts')
      .select('*')
      .eq('user_id', userId)
      .eq('post_date', today as string)
      .maybeSingle();
    const post = data ? (await withPhotoUrls([data as Post]))[0] : null;
    setTodayPost(post);
    scheduleReminders(!!post).catch(() => {});
  }, [userId]);

  useEffect(() => {
    loadMe();
    loadToday();
    checkForUpdate().then(setUpdate);
    setupNotifications().then((ok) => {
      if (ok) registerPushToken(userId);
    });
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        checkForUpdate().then((u) => {
          if (u) setUpdate(u);
        });
      }
    });
    return () => sub.remove();
  }, [loadMe, loadToday, userId]);

  const url = ExpoLinking.useLinkingURL();
  useEffect(() => {
    if (!url || !url.includes('add/')) return;
    const code = parseFriendCode(url);
    if (!code) return;
    addFriendByCode(code)
      .then((f) => {
        setBanner(`You and ${f.display_name} are now friends.`);
        setRefreshKey((k) => k + 1);
      })
      .catch((e) => setBanner(e?.message ?? "Couldn't add that friend."));
  }, [url]);

  function go(next: Tab) {
    if (next !== tab) stop();
    setTab(next);
  }

  async function signOut() {
    stop();
    await supabase.from('push_tokens').delete().eq('user_id', userId);
    await GoogleSignin.signOut().catch(() => {});
    await supabase.auth.signOut();
  }

  if (!me || todayPost === undefined) return <Splash />;
  const postedToday = !!todayPost;
  const overMedia = tab === 'feed';

  return (
    <View style={[styles.fill, { backgroundColor: colors.bg }]}>
      <View style={styles.fill}>
        {tab === 'feed' && (
          <FeedScreen
            active
            userId={userId}
            refreshKey={refreshKey}
            postedToday={postedToday}
            onGoPost={() => go('post')}
            onGoFriends={() => go('friends')}
            onFriendAdded={() => setRefreshKey((k) => k + 1)}
          />
        )}
        {tab === 'post' &&
          (todayPost ? (
            <ScrollView
              style={[styles.fill, { backgroundColor: colors.bg }]}
              contentContainerStyle={{
                paddingTop: insets.top + space(3),
                paddingHorizontal: space(4),
                paddingBottom: insets.bottom + TAB_BAR_CLEARANCE,
              }}
            >
              <Text style={[styles.pageTitle, { color: colors.text }]}>Today</Text>
              <Text style={{ color: colors.textDim, fontSize: 13, marginTop: space(1), marginBottom: space(4) }}>
                You've posted today. Next post opens at midnight Israel time.
              </Text>
              <HistoryCard post={todayPost} />
            </ScrollView>
          ) : (
            <PostScreen
              userId={userId}
              onPosted={async () => {
                await loadToday();
                setRefreshKey((k) => k + 1);
                go('feed');
              }}
            />
          ))}
        {tab === 'history' && (
          <HistoryScreen
            active
            userId={userId}
            refreshKey={refreshKey}
            onFriendAdded={() => setRefreshKey((k) => k + 1)}
          />
        )}
        {tab === 'friends' && (
          <FriendsScreen
            active
            me={me}
            refreshKey={refreshKey}
            onOpenSettings={() => setSettingsOpen(true)}
            onSignOut={signOut}
          />
        )}

        {update || banner ? (
          <View
            style={[
              styles.banner,
              {
                top: insets.top + space(2),
                backgroundColor: colors.surface,
                borderColor: colors.borderStrong,
              },
            ]}
          >
            <Text style={{ color: colors.text, fontSize: 15, flex: 1 }}>
              {banner ?? `A new version (${update?.versionName}) is ready.`}
            </Text>
            {banner ? (
              <Button label="OK" variant="ghost" onPress={() => setBanner(null)} />
            ) : (
              <Button label="Update" onPress={() => update && Linking.openURL(update.apkUrl)} />
            )}
          </View>
        ) : null}
      </View>

      {/* Floating Apple Liquid Glass capsule tab bar */}
      <View pointerEvents="box-none" style={[styles.tabWrap, { bottom: Math.max(insets.bottom, 12) }]}>
        <View
          style={[
            styles.tabCapsule,
            {
              backgroundColor: overMedia ? MEDIA_GLASS_BG : colors.glass,
              borderColor: overMedia ? MEDIA_GLASS_BORDER : colors.glassBorder,
            },
          ]}
        >
          {TABS.map((t) => {
            const selected = t.key === tab;
            const needsPost = t.key === 'post' && !postedToday;
            const tint = selected
              ? overMedia
                ? '#FFFFFF'
                : colors.accent
              : overMedia
                ? 'rgba(255,255,255,0.72)'
                : colors.textDim;
            return (
              <Pressable
                key={t.key}
                onPress={() => go(t.key)}
                style={({ pressed }) => [
                  styles.tab,
                  selected && {
                    backgroundColor: overMedia ? 'rgba(255,255,255,0.18)' : colors.surfaceHigh,
                  },
                  pressed && { opacity: 0.78 },
                ]}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                accessibilityLabel={needsPost ? 'Post, not posted today' : t.label}
              >
                <View style={styles.iconWrap}>
                  <TabIcon tab={t.key} color={tint} />
                  {needsPost ? <View style={[styles.badgeDot, { backgroundColor: colors.danger }]} /> : null}
                </View>
                <Text style={[styles.tabLabel, { color: tint }]}>{t.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <SettingsSheet
        visible={settingsOpen}
        me={me}
        postedToday={postedToday}
        onClose={() => setSettingsOpen(false)}
        onProfileUpdated={(next) => {
          setMe(next);
          setRefreshKey((k) => k + 1);
        }}
        onSignOut={signOut}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  pageTitle: { fontSize: 32, fontWeight: '700', letterSpacing: -0.7 },
  tabWrap: {
    position: 'absolute',
    left: 14,
    right: 14,
  },
  tabCapsule: {
    flexDirection: 'row',
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 5,
    gap: 2,
    shadowColor: '#000',
    shadowOpacity: 0.28,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  tab: {
    flex: 1,
    minHeight: 48,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingVertical: 6,
  },
  iconWrap: { position: 'relative', width: 22, height: 21, alignItems: 'center', justifyContent: 'center' },
  badgeDot: {
    position: 'absolute',
    top: -1,
    right: -3,
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  tabLabel: { fontSize: 11, fontWeight: '600', letterSpacing: 0.1 },
  banner: {
    position: 'absolute',
    left: space(3),
    right: space(3),
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(2),
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    paddingLeft: space(4),
    paddingRight: space(2),
    paddingVertical: space(2),
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
});
