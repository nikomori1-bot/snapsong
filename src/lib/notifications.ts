import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { REMINDER_HOUR_ISRAEL } from '../config';
import { israelHourOn } from './israelTime';
import { supabase } from './supabase';

const REMINDER_KIND = 'daily-reminder';
const DAYS_AHEAD = 7;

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

/**
 * Schedule "post today" reminders at 10:00 Israel time for the next week.
 * Re-run on every app open and after posting, so today's is skipped once you've posted.
 */
export async function scheduleReminders(postedToday: boolean): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter((n) => n.content.data?.kind === REMINDER_KIND)
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );

  const now = Date.now();
  for (let day = postedToday ? 1 : 0; day < DAYS_AHEAD; day++) {
    const at = israelHourOn(day, REMINDER_HOUR_ISRAEL);
    if (at.getTime() <= now) continue;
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

/** Save this phone's FCM token so friends' posts can notify it. Needs a Firebase-enabled build. */
export async function registerPushToken(userId: string): Promise<void> {
  try {
    const { data: token } = await Notifications.getDevicePushTokenAsync();
    if (typeof token !== 'string' || !token) return;
    await supabase
      .from('push_tokens')
      .upsert({ token, user_id: userId, updated_at: new Date().toISOString() });
  } catch {
    // Builds without google-services.json have no FCM; reminders still work.
  }
}

export async function notifyFriends(postId: string): Promise<void> {
  try {
    await supabase.functions.invoke('notify-friends', { body: { post_id: postId } });
  } catch {
    // A missed "friend posted" alert should never block posting.
  }
}
