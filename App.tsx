import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  AppState,
  Keyboard,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { StatusBar } from 'expo-status-bar';
import { BlurTargetView } from 'expo-blur';
import * as ExpoLinking from 'expo-linking';
import { signOutGoogle } from './src/lib/googleAuth';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import type { Session } from '@supabase/supabase-js';
import { AudioProvider, useAudio } from './src/lib/audio';
import { fetchDmSummaries } from './src/lib/dmState';
import { registerPushToken, scheduleReminders, setupNotifications, unregisterPushToken } from './src/lib/notifications';
import { showNotice } from './src/lib/dialogs';
import { israelDate } from './src/lib/israelTime';
import { checkForUpdate, type LatestRelease } from './src/lib/updates';
import {
  fetchIncomingRequestCount,
  fetchWeeklyPostChangeStatus,
  openedFromRecoveryLink,
  supabase,
  withPhotoUrls,
  type Post,
  type Profile,
  type WeeklyPostChangeStatus,
} from './src/lib/supabase';
import { ThemeProvider, useTheme } from './src/lib/theme';
import { NewPasswordScreen } from './src/screens/NewPasswordScreen';
import { SignInScreen } from './src/screens/SignInScreen';
import { FeedScreen } from './src/screens/FeedScreen';
import { PostScreen } from './src/screens/PostScreen';
import { HistoryCard, HistoryScreen } from './src/screens/HistoryScreen';
import { FriendsScreen, addFriendByCode, parseFriendCode } from './src/screens/FriendsScreen';
import { EditPostModal } from './src/components/EditPostModal';
import { BlurTargetContextProvider, GlassView } from './src/components/GlassView';
import { SettingsSheet } from './src/components/SettingsSheet';
import { Button, Empty } from './src/components/ui';
import { TAB_BAR_CLEARANCE, radius, space } from './src/theme';

const WEEKLY_EDIT_BANNER_KEY = 'snapsong.seenWeeklyEditBanner.v1';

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
  const [recovering, setRecovering] = useState(openedFromRecoveryLink);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  if (session === undefined) return <Splash />;
  if (!session) return <SignInScreen />;
  if (recovering) return <NewPasswordScreen onDone={() => setRecovering(false)} />;
  // The key gives each account a fresh Main, so one user's data never shows for the next.
  return <Main key={session.user.id} userId={session.user.id} />;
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
  const { width: windowWidth } = useWindowDimensions();
  const { stop } = useAudio();
  const blurTargetRef = useRef<ComponentRef<typeof View> | null>(null);
  const pagerRef = useRef<ScrollViewInstance>(null);
  const [pageWidth, setPageWidth] = useState(windowWidth);
  const [tab, setTab] = useState<Tab>('feed');
  const [me, setMe] = useState<Profile | null>(null);
  const [todayPost, setTodayPost] = useState<(Post & { photoUrl?: string }) | null | undefined>(undefined);
  const [loadFailed, setLoadFailed] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const shownDayRef = useRef(israelDate());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [update, setUpdate] = useState<LatestRelease | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [hasUnreadDms, setHasUnreadDms] = useState(false);
  const [pendingReqCount, setPendingReqCount] = useState(0);
  const [weeklyStatus, setWeeklyStatus] = useState<WeeklyPostChangeStatus | null>(null);
  const [editingPost, setEditingPost] = useState<(Post & { photoUrl?: string }) | null>(null);
  const [showWeeklyEditBanner, setShowWeeklyEditBanner] = useState(false);

  useEffect(() => {
    const showEv = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEv = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const s = Keyboard.addListener(showEv, () => setKeyboardOpen(true));
    const h = Keyboard.addListener(hideEv, () => setKeyboardOpen(false));
    return () => {
      s.remove();
      h.remove();
    };
  }, []);

  useEffect(() => {
    AsyncStorage.getItem(WEEKLY_EDIT_BANNER_KEY)
      .then((val) => {
        if (!val) setShowWeeklyEditBanner(true);
      })
      .catch(() => {});
  }, []);

  const dismissWeeklyEditBanner = useCallback(() => {
    setShowWeeklyEditBanner(false);
    AsyncStorage.setItem(WEEKLY_EDIT_BANNER_KEY, '1').catch(() => {});
  }, []);

  const loadWeeklyStatus = useCallback(async () => {
    const status = await fetchWeeklyPostChangeStatus();
    setWeeklyStatus(status);
  }, []);

  const loadMe = useCallback(async () => {
    const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).single();
    if (error) throw error;
    setMe(data as Profile);
  }, [userId]);

  const loadToday = useCallback(async () => {
    const { data: today, error: dayErr } = await supabase.rpc('israel_today');
    if (dayErr) throw dayErr;
    const { data, error } = await supabase
      .from('posts')
      .select('*')
      .eq('user_id', userId)
      .eq('post_date', today as string)
      .maybeSingle();
    if (error) throw error;
    const post = data ? (await withPhotoUrls([data as Post]))[0] : null;
    setTodayPost(post);
    scheduleReminders(!!post).catch(() => {});
  }, [userId]);

  // Nothing can be shown without these two, so the first load needs a visible failure and a retry.
  const loadCore = useCallback(async () => {
    setLoadFailed(false);
    try {
      await Promise.all([loadMe(), loadToday()]);
    } catch {
      setLoadFailed(true);
    }
  }, [loadMe, loadToday]);

  const refreshApp = useCallback(async () => {
    await Promise.all([
      loadCore(),
      loadWeeklyStatus(),
      checkForUpdate().then((u) => {
        if (u) setUpdate(u);
      }),
      fetchDmSummaries(userId).then((r) => setHasUnreadDms(r.unreadIds.size > 0)),
      fetchIncomingRequestCount(userId).then(setPendingReqCount).catch(() => {}),
    ]);
    setRefreshKey((k) => k + 1);
  }, [loadCore, loadWeeklyStatus, userId]);

  useEffect(() => {
    loadCore();
    loadWeeklyStatus();
    checkForUpdate().then(setUpdate);
    fetchDmSummaries(userId).then((r) => setHasUnreadDms(r.unreadIds.size > 0));
    fetchIncomingRequestCount(userId).then(setPendingReqCount).catch(() => {});
    setupNotifications().then((ok) => {
      if (ok) registerPushToken(userId);
    });
    // A new Israeli day reopens posting, whether the app was in the background or left open.
    const checkDay = () => {
      const today = israelDate();
      if (today === shownDayRef.current) return;
      shownDayRef.current = today;
      loadWeeklyStatus();
      loadToday()
        .then(() => setRefreshKey((k) => k + 1))
        .catch(() => {
          shownDayRef.current = ''; // Try again on the next check.
        });
    };
    const dayTimer = setInterval(checkDay, 30_000);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        checkDay();
        loadWeeklyStatus();
        checkForUpdate().then((u) => {
          if (u) setUpdate(u);
        });
        fetchDmSummaries(userId).then((r) => setHasUnreadDms(r.unreadIds.size > 0));
        fetchIncomingRequestCount(userId).then(setPendingReqCount).catch(() => {});
      }
    });
    return () => {
      clearInterval(dayTimer);
      sub.remove();
    };
  }, [loadCore, loadToday, loadWeeklyStatus, userId]);

  const url = ExpoLinking.useLinkingURL();
  useEffect(() => {
    if (!url || !url.includes('add/')) return;
    const code = parseFriendCode(url);
    if (!code) return;
    addFriendByCode(code)
      .then((res) => {
        if (res.status === 'accepted') {
          setBanner(`You and ${res.profile.display_name} are now friends.`);
        } else if (res.status === 'already_friends') {
          setBanner(`You and ${res.profile.display_name} are already friends.`);
        } else {
          setBanner(`Friend request sent to ${res.profile.display_name}.`);
        }
        setRefreshKey((k) => k + 1);
      })
      .catch((e) => setBanner(e?.message ?? "Couldn't add that friend."));
  }, [url]);

  function go(next: Tab) {
    const idx = TABS.findIndex((t) => t.key === next);
    if (next !== tab) stop();
    setTab(next);
    if (idx >= 0) {
      pagerRef.current?.scrollTo({ x: idx * pageWidth, animated: true });
    }
  }

  function handlePagerScrollEnd(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const x = e.nativeEvent.contentOffset.x;
    const w = e.nativeEvent.layoutMeasurement.width || pageWidth;
    if (w <= 0) return;
    const idx = Math.max(0, Math.min(TABS.length - 1, Math.round(x / w)));
    const next = TABS[idx].key;
    if (next !== tab) {
      stop();
      setTab(next);
    }
  }

  async function signOut() {
    stop();
    await unregisterPushToken();
    // 'local' signs out this device only.
    const { error } = await supabase.auth.signOut({ scope: 'local' });
    if (error) {
      showNotice("Couldn't sign out", 'Check your connection and try again.');
      registerPushToken(userId);
      return;
    }
    await signOutGoogle();
  }

  if (!me || todayPost === undefined) {
    if (!loadFailed) return <Splash />;
    return (
      <View style={[styles.fill, { backgroundColor: colors.bg, justifyContent: 'center' }]}>
        <Empty title="Couldn't load Snapsong" body="Check your connection and try again.">
          <Button label="Try again" onPress={loadCore} />
          <Button label="Sign out" variant="ghost" onPress={signOut} />
        </Empty>
      </View>
    );
  }
  const postedToday = !!todayPost;
  const overMedia = tab === 'feed';

  return (
    <BlurTargetContextProvider targetRef={blurTargetRef}>
      <View
        style={[styles.fill, { backgroundColor: colors.bg, direction: 'ltr' }]}
        onLayout={(e) => {
          const w = e.nativeEvent.layout.width;
          if (w > 0 && w !== pageWidth) {
            setPageWidth(w);
            const idx = TABS.findIndex((t) => t.key === tab);
            if (idx > 0) {
              requestAnimationFrame(() => pagerRef.current?.scrollTo({ x: idx * w, animated: false }));
            }
          }
        }}
      >
        {/* BlurTargetView lets every floating GlassView blur real live content behind it on Android 12+. */}
        <BlurTargetView ref={blurTargetRef} style={styles.fill}>
          <ScrollView
            ref={pagerRef}
            horizontal
            pagingEnabled
            bounces
            overScrollMode="always"
            scrollEnabled={!keyboardOpen}
            showsHorizontalScrollIndicator={false}
            scrollEventThrottle={16}
            onMomentumScrollEnd={handlePagerScrollEnd}
            onScrollEndDrag={Platform.OS === 'web' ? handlePagerScrollEnd : undefined}
            contentContainerStyle={{ direction: 'ltr' }}
            style={[
              styles.fill,
              { direction: 'ltr' },
              Platform.OS === 'web'
                ? // @ts-expect-error scrollSnapType is valid on react-native-web
                  { scrollSnapType: 'x mandatory', WebkitOverflowScrolling: 'touch' }
                : null,
            ]}
          >
            <View
              style={[
                { width: pageWidth, flex: 1 },
                Platform.OS === 'web'
                  ? // @ts-expect-error scrollSnapAlign is valid on react-native-web
                    { scrollSnapAlign: 'start', scrollSnapStop: 'always' }
                  : null,
              ]}
            >
              <FeedScreen
                active={tab === 'feed'}
                userId={userId}
                refreshKey={refreshKey}
                postedToday={postedToday}
                onGoPost={() => go('post')}
                onGoFriends={() => go('friends')}
                onFriendAdded={() => setRefreshKey((k) => k + 1)}
                onManagePost={setEditingPost}
                onRefresh={refreshApp}
              />
            </View>

            <View
              style={[
                { width: pageWidth, flex: 1 },
                Platform.OS === 'web'
                  ? // @ts-expect-error scrollSnapAlign is valid on react-native-web
                    { scrollSnapAlign: 'start', scrollSnapStop: 'always' }
                  : null,
              ]}
            >
              {todayPost ? (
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
                  <HistoryCard post={todayPost} onManage={() => setEditingPost(todayPost)} />
                  <View style={[styles.weeklyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                    <Text style={{ color: colors.text, fontSize: 14, fontWeight: '600' }}>
                      {weeklyStatus?.used
                        ? 'Weekly edit used'
                        : '1 weekly edit available'}
                    </Text>
                    <Text style={{ color: colors.textDim, fontSize: 12, marginTop: 2 }}>
                      {weeklyStatus?.used
                        ? 'Resets Sunday Israel time. You can still delete.'
                        : 'Edit one post each week. Deleting is always free. Resets Sunday.'}
                    </Text>
                    <Button
                      label={weeklyStatus?.used ? 'Delete post' : 'Edit or delete post'}
                      variant="secondary"
                      onPress={() => setEditingPost(todayPost)}
                      style={{ marginTop: space(3), minHeight: 42 }}
                    />
                  </View>
                </ScrollView>
              ) : (
                <PostScreen
                  userId={userId}
                  me={me}
                  onPosted={async () => {
                    await loadToday().catch(() => {});
                    setRefreshKey((k) => k + 1);
                    go('feed');
                  }}
                />
              )}
            </View>

            <View
              style={[
                { width: pageWidth, flex: 1 },
                Platform.OS === 'web'
                  ? // @ts-expect-error scrollSnapAlign is valid on react-native-web
                    { scrollSnapAlign: 'start', scrollSnapStop: 'always' }
                  : null,
              ]}
            >
              <HistoryScreen
                active={tab === 'history'}
                userId={userId}
                refreshKey={refreshKey}
                onFriendAdded={() => setRefreshKey((k) => k + 1)}
                onManagePost={setEditingPost}
                onRefresh={refreshApp}
              />
            </View>

            <View
              style={[
                { width: pageWidth, flex: 1 },
                Platform.OS === 'web'
                  ? // @ts-expect-error scrollSnapAlign is valid on react-native-web
                    { scrollSnapAlign: 'start', scrollSnapStop: 'always' }
                  : null,
              ]}
            >
              <FriendsScreen
                active={tab === 'friends'}
                me={me}
                refreshKey={refreshKey}
                onOpenSettings={() => setSettingsOpen(true)}
                onUnreadChange={setHasUnreadDms}
                onRequestsChange={setPendingReqCount}
                onRefresh={refreshApp}
                onSignOut={signOut}
              />
            </View>
          </ScrollView>
        </BlurTargetView>

        {/* Floating Liquid Glass update / friend / one-time feature banner */}
        {update || banner || showWeeklyEditBanner ? (
          <View pointerEvents="box-none" style={[styles.bannerWrap, { top: insets.top + space(2) }]}>
            <GlassView borderRadius={radius.lg} overMedia={overMedia} style={styles.banner}>
              <Text style={{ color: overMedia ? '#FFFFFF' : colors.text, fontSize: 13, fontWeight: '500', flex: 1, lineHeight: 18 }}>
                {banner
                  ?? (update
                    ? Platform.OS === 'web'
                      ? 'New update ready.'
                      : `Update ${update.versionName} is ready.`
                    : 'You can edit 1 post a week and delete any time. Edits reset Sunday.')}
              </Text>
              {banner ? (
                <Button label="OK" variant="ghost" onPress={() => setBanner(null)} />
              ) : update ? (
                <Button
                  label={Platform.OS === 'web' ? 'Reload' : 'Update'}
                  onPress={() => {
                    if (Platform.OS === 'web' && typeof window !== 'undefined') {
                      window.location.reload();
                    } else if (update) {
                      Linking.openURL(update.apkUrl);
                    }
                  }}
                  style={{ minHeight: 38, paddingHorizontal: space(4) }}
                />
              ) : (
                <Button
                  label="Got it"
                  variant="ghost"
                  onPress={dismissWeeklyEditBanner}
                  style={{ minHeight: 36, paddingHorizontal: space(3) }}
                />
              )}
            </GlassView>
          </View>
        ) : null}

        {/* Floating Liquid Glass capsule tab bar (hidden while keyboard is open so inputs never collide) */}
        {!keyboardOpen ? (
          <View pointerEvents="box-none" style={[styles.tabWrap, { bottom: Math.max(insets.bottom, 12) }]}>
            <GlassView borderRadius={999} overMedia={overMedia} style={styles.tabShadow}>
              <View style={styles.tabCapsule}>
                {TABS.map((t) => {
                  const selected = t.key === tab;
                  const needsPost = t.key === 'post' && !postedToday;
                  const showFriendDot = t.key === 'friends' && (hasUnreadDms || pendingReqCount > 0);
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
                          backgroundColor: overMedia ? 'rgba(255,255,255,0.22)' : colors.surfaceHigh,
                        },
                        pressed && { opacity: 0.78 },
                      ]}
                      accessibilityRole="tab"
                      accessibilityState={{ selected }}
                      accessibilityLabel={
                        needsPost
                          ? 'Post, not posted today'
                          : t.key === 'friends' && pendingReqCount > 0
                            ? `Friends, ${pendingReqCount} friend request${pendingReqCount === 1 ? '' : 's'}`
                            : t.key === 'friends' && hasUnreadDms
                              ? 'Friends, unread messages'
                              : t.label
                      }
                    >
                      <View style={styles.iconWrap}>
                        <TabIcon tab={t.key} color={tint} />
                        {needsPost ? <View style={[styles.badgeDot, { backgroundColor: colors.danger }]} /> : null}
                        {showFriendDot ? <View style={[styles.badgeDot, { backgroundColor: colors.accent }]} /> : null}
                      </View>
                      <Text style={[styles.tabLabel, { color: tint }]}>{t.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </GlassView>
          </View>
        ) : null}

        <EditPostModal
          visible={!!editingPost}
          post={editingPost}
          userId={userId}
          me={me}
          weeklyStatus={weeklyStatus}
          onClose={() => setEditingPost(null)}
          onSaved={async () => {
            await Promise.all([loadToday().catch(() => {}), loadWeeklyStatus()]);
            setRefreshKey((k) => k + 1);
            setBanner('Post updated.');
          }}
          onDeleted={async ({ was_today: wasToday, can_repost: canRepost = true }) => {
            await Promise.all([loadToday().catch(() => {}), loadWeeklyStatus()]);
            setRefreshKey((k) => k + 1);
            if (wasToday && !canRepost) {
              setBanner('Post deleted. You can post again tomorrow.');
            } else if (wasToday) {
              setBanner('Post deleted. You can post a new one for today.');
              go('post');
            } else {
              setBanner('Post deleted.');
            }
          }}
        />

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
    </BlurTargetContextProvider>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  pageTitle: { fontSize: 34, fontWeight: '700', letterSpacing: -0.8 },
  weeklyCard: {
    marginTop: space(4),
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: space(4),
  },
  tabWrap: {
    position: 'absolute',
    left: 14,
    right: 14,
  },
  tabShadow: {
    shadowColor: '#000',
    shadowOpacity: 0.34,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 12,
  },
  tabCapsule: {
    flexDirection: 'row',
    direction: 'ltr',
    padding: 5,
    gap: 2,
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
  bannerWrap: {
    position: 'absolute',
    left: space(3),
    right: space(3),
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(2),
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
