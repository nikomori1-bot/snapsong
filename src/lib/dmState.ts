import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';

const READ_KEY = 'snapsong.dmReadAt';

export type DmSummary = {
  body: string;
  created_at: string;
  fromMe: boolean;
  unread: boolean;
};

async function getReadMap(): Promise<Record<string, string>> {
  try {
    const raw = await AsyncStorage.getItem(READ_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export async function markThreadRead(friendId: string): Promise<void> {
  try {
    const map = await getReadMap();
    map[friendId] = new Date().toISOString();
    await AsyncStorage.setItem(READ_KEY, JSON.stringify(map));
  } catch {
    // Non-fatal.
  }
}

export async function fetchDmSummaries(
  userId: string,
): Promise<{ unreadIds: Set<string>; latestByFriend: Record<string, DmSummary> }> {
  const unreadIds = new Set<string>();
  const latestByFriend: Record<string, DmSummary> = {};
  try {
    const [readMap, msgRes] = await Promise.all([
      getReadMap(),
      supabase
        .from('messages')
        .select('sender_id, recipient_id, body, created_at')
        .or(`sender_id.eq.${userId},recipient_id.eq.${userId}`)
        .order('created_at', { ascending: false })
        .limit(200),
    ]);
    if (msgRes.error) return { unreadIds, latestByFriend };

    for (const row of (msgRes.data ?? []) as {
      sender_id: string;
      recipient_id: string;
      body: string;
      created_at: string;
    }[]) {
      const fromMe = row.sender_id === userId;
      const friendId = fromMe ? row.recipient_id : row.sender_id;
      const lastRead = readMap[friendId];
      const isUnread = !fromMe && (!lastRead || row.created_at > lastRead);
      if (isUnread) unreadIds.add(friendId);
      if (!latestByFriend[friendId]) {
        latestByFriend[friendId] = {
          body: row.body,
          created_at: row.created_at,
          fromMe,
          unread: isUnread,
        };
      }
    }
  } catch {
    // Non-fatal.
  }
  return { unreadIds, latestByFriend };
}
