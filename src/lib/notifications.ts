import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { REMINDER_HOUR_ISRAEL, STREAK_REMINDER_HOUR_ISRAEL } from '../config';
import { israelHourOn } from './israelTime';
import { supabase } from './supabase';

const REMINDER_KIND = 'daily-reminder';
const STREAK_REMINDER_KIND = 'streak-reminder';
const DAYS_AHEAD = 7;
const PREFS_KEY = 'snapsong.notifPrefs';

export type NotifPrefs = {
  dailyReminder: boolean;
  streakReminder: boolean;
  friendAlerts: boolean;
  dmAlerts: boolean;
};

const DEFAULT_PREFS: NotifPrefs = {
  dailyReminder: true,
  streakReminder: true,
  friendAlerts: true,
  dmAlerts: true,
};

export async function getNotifPrefs(): Promise<NotifPrefs> {
  try {
    const raw = await AsyncStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<NotifPrefs>;
    return {
      dailyReminder: parsed.dailyReminder ?? true,
      streakReminder: parsed.streakReminder ?? true,
      friendAlerts: parsed.friendAlerts ?? true,
      dmAlerts: parsed.dmAlerts ?? true,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export async function setNotifPrefs(prefs: NotifPrefs): Promise<void> {
  await AsyncStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
}

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function setupNotifications(): Promise<boolean> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Snapsong',
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted;
}

export async function cancelReminders(): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter(
        (n) =>
          n.content.data?.kind === REMINDER_KIND ||
          n.content.data?.kind === STREAK_REMINDER_KIND,
      )
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );
}

/**
 * Schedule daily reminders for the next week (Israel time):
 * - 10:00 AM if dailyReminder is enabled
 * - 9:00 PM "Last chance to save your streak" if streakReminder is enabled
 * Re-run on every app open, after posting, and when toggling settings.
 */
export async function scheduleReminders(postedToday: boolean): Promise<void> {
  await cancelReminders();
  const prefs = await getNotifPrefs();
  if (!prefs.dailyReminder && !prefs.streakReminder) return;

  const now = Date.now();
  for (let day = postedToday ? 1 : 0; day < DAYS_AHEAD; day++) {
    if (prefs.dailyReminder) {
      const at = israelHourOn(day, REMINDER_HOUR_ISRAEL);
      if (at.getTime() > now) {
        await Notifications.scheduleNotificationAsync({
          content: {
            title: 'Snapsong',
            body: "You haven't shared today's photo and song yet.",
            data: { kind: REMINDER_KIND },
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: at,
            channelId: 'default',
          },
        });
      }
    }

    if (prefs.streakReminder) {
      const atNight = israelHourOn(day, STREAK_REMINDER_HOUR_ISRAEL);
      if (atNight.getTime() > now) {
        await Notifications.scheduleNotificationAsync({
          content: {
            title: 'Snapsong',
            body: 'Last chance to save your streak',
            data: { kind: STREAK_REMINDER_KIND },
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: atNight,
            channelId: 'default',
          },
        });
      }
    }
  }
}

/** Save this phone's FCM token and push alert preferences. Needs a Firebase-enabled build. */
export async function registerPushToken(userId: string): Promise<void> {
  try {
    const prefs = await getNotifPrefs();
    if (!prefs.friendAlerts && !prefs.dmAlerts) {
      await unregisterPushToken(userId);
      return;
    }
    const { data: token } = await Notifications.getDevicePushTokenAsync();
    if (typeof token !== 'string' || !token) return;
    const { error } = await supabase.from('push_tokens').upsert({
      token,
      user_id: userId,
      updated_at: new Date().toISOString(),
      notify_friend_posts: prefs.friendAlerts,
      notify_dms: prefs.dmAlerts,
    });
    if (error) {
      // Fall back if the preference columns haven't been added yet.
      await supabase
        .from('push_tokens')
        .upsert({ token, user_id: userId, updated_at: new Date().toISOString() });
    }
  } catch {
    // Builds without google-services.json have no FCM; reminders still work.
  }
}

export async function unregisterPushToken(userId: string): Promise<void> {
  try {
    await supabase.from('push_tokens').delete().eq('user_id', userId);
  } catch {
    // Ignore network errors while toggling off.
  }
}

export async function notifyFriends(postId: string): Promise<void> {
  try {
    await supabase.functions.invoke('notify-friends', { body: { post_id: postId } });
  } catch {
    // A missed "friend posted" alert should never block posting.
  }
}

export async function notifyDm(messageId: string): Promise<void> {
  try {
    await supabase.functions.invoke('notify-dm', { body: { message_id: messageId } });
  } catch {
    // A missed DM notification should never block sending a message.
  }
}
