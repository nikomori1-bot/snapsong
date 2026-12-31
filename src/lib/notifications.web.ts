import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';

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

export async function setupNotifications(): Promise<boolean> {
  return false;
}

export async function cancelReminders(): Promise<void> {}

export async function scheduleReminders(_postedToday: boolean): Promise<void> {}

export async function registerPushToken(_userId: string): Promise<void> {}

export async function unregisterPushToken(_userId: string): Promise<void> {}

export async function notifyFriends(postId: string): Promise<void> {
  try {
    await supabase.functions.invoke('notify-friends', { body: { post_id: postId } });
  } catch {
    // A missed alert should never block posting.
  }
}

export async function notifyDm(messageId: string): Promise<void> {
  try {
    await supabase.functions.invoke('notify-dm', { body: { message_id: messageId } });
  } catch {
    // A missed DM alert should never block sending.
  }
}
