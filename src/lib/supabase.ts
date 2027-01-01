import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '../config';

/** True when the web app was opened from a password-reset email. Read before the client clears the URL. */
export const openedFromRecoveryLink =
  Platform.OS === 'web' && typeof window !== 'undefined' && window.location.hash.includes('type=recovery');

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    // On web, Google sign-in and password-reset links come back with the session in the URL.
    detectSessionInUrl: Platform.OS === 'web',
  },
});

// Only refresh the session while the app is in the foreground.
AppState.addEventListener('change', (state) => {
  if (state === 'active') supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});

export type Profile = {
  id: string;
  display_name: string;
  avatar_url: string | null;
  friend_code: string;
};

export type Post = {
  id: string;
  user_id: string;
  post_date: string;
  photo_path: string;
  track_id: number;
  track_name: string;
  artist_name: string;
  artwork_url: string | null;
  preview_url: string;
  track_view_url: string | null;
  caption?: string | null;
  created_at: string;
};

export type PostWithAuthor = Post & {
  author: Pick<Profile, 'display_name' | 'avatar_url'> | null;
  photoUrl?: string;
};

export type PostComment = {
  id: string;
  post_id: string;
  user_id: string;
  body: string;
  created_at: string;
  author: Pick<Profile, 'display_name' | 'avatar_url'> | null;
};

/** Fetch comment counts for a list of post IDs in a single query. */
export async function fetchCommentCounts(postIds: string[]): Promise<Record<string, number>> {
  if (postIds.length === 0) return {};
  const { data } = await supabase.from('comments').select('post_id').in('post_id', postIds);
  const counts: Record<string, number> = {};
  for (const row of (data ?? []) as { post_id: string }[]) {
    counts[row.post_id] = (counts[row.post_id] ?? 0) + 1;
  }
  return counts;
}

const SIGNED_URL_TTL_SEC = 60 * 60 * 6; // 6 hours
const CACHE_MARGIN_MS = 60 * 60 * 1000; // refresh 1 hour before expiry
const signedUrlCache = new Map<string, { url: string; expiresAt: number }>();

/** Attach short-lived signed URLs for the (private) photos, cached in memory. */
export async function withPhotoUrls<T extends Post>(posts: T[]): Promise<(T & { photoUrl?: string })[]> {
  if (posts.length === 0) return [];
  const now = Date.now();
  const missing: string[] = [];
  for (const p of posts) {
    const hit = signedUrlCache.get(p.photo_path);
    if (!hit || hit.expiresAt <= now) {
      missing.push(p.photo_path);
    }
  }
  if (missing.length > 0) {
    const uniqueMissing = [...new Set(missing)];
    const { data } = await supabase.storage
      .from('photos')
      .createSignedUrls(uniqueMissing, SIGNED_URL_TTL_SEC);
    const expiresAt = now + SIGNED_URL_TTL_SEC * 1000 - CACHE_MARGIN_MS;
    for (const d of data ?? []) {
      if (d.path && d.signedUrl) {
        signedUrlCache.set(d.path, { url: d.signedUrl, expiresAt });
      }
    }
  }
  return posts.map((p) => ({ ...p, photoUrl: signedUrlCache.get(p.photo_path)?.url }));
}

export type FriendRequestStatus = 'requested' | 'accepted' | 'already_friends';

export type FriendRequestResult = {
  status: FriendRequestStatus;
  profile: Profile;
};

export type FriendRequestRow = {
  id: string;
  sender_id: string;
  receiver_id: string;
  created_at: string;
  profile: Profile;
};

export async function sendFriendRequestByCode(code: string): Promise<FriendRequestResult> {
  const { data, error } = await supabase.rpc('send_friend_request', { code });
  if (error) throw error;
  return data as FriendRequestResult;
}

export async function sendFriendRequestById(targetId: string): Promise<FriendRequestResult> {
  const { data, error } = await supabase.rpc('send_friend_request_by_id', { target_id: targetId });
  if (error) throw error;
  return data as FriendRequestResult;
}

export async function acceptFriendRequest(requestId: string): Promise<Profile> {
  const { data, error } = await supabase.rpc('accept_friend_request', { request_id: requestId });
  if (error) throw error;
  return data as Profile;
}

export async function declineFriendRequest(requestId: string): Promise<void> {
  const { error } = await supabase.rpc('decline_friend_request', { request_id: requestId });
  if (error) throw error;
}

export async function fetchFriendRequests(
  userId: string,
): Promise<{ incoming: FriendRequestRow[]; outgoing: FriendRequestRow[] }> {
  const [inRes, outRes] = await Promise.all([
    supabase
      .from('friend_requests')
      .select('id, sender_id, receiver_id, created_at, sender:profiles!friend_requests_sender_id_fkey(id, display_name, avatar_url, friend_code)')
      .eq('receiver_id', userId)
      .order('created_at', { ascending: false }),
    supabase
      .from('friend_requests')
      .select('id, sender_id, receiver_id, created_at, receiver:profiles!friend_requests_receiver_id_fkey(id, display_name, avatar_url, friend_code)')
      .eq('sender_id', userId)
      .order('created_at', { ascending: false }),
  ]);

  const incoming: FriendRequestRow[] = ((inRes.data ?? []) as unknown as {
    id: string;
    sender_id: string;
    receiver_id: string;
    created_at: string;
    sender: Profile | null;
  }[])
    .filter((r) => !!r.sender)
    .map((r) => ({
      id: r.id,
      sender_id: r.sender_id,
      receiver_id: r.receiver_id,
      created_at: r.created_at,
      profile: r.sender!,
    }));

  const outgoing: FriendRequestRow[] = ((outRes.data ?? []) as unknown as {
    id: string;
    sender_id: string;
    receiver_id: string;
    created_at: string;
    receiver: Profile | null;
  }[])
    .filter((r) => !!r.receiver)
    .map((r) => ({
      id: r.id,
      sender_id: r.sender_id,
      receiver_id: r.receiver_id,
      created_at: r.created_at,
      profile: r.receiver!,
    }));

  return { incoming, outgoing };
}

export async function fetchIncomingRequestCount(userId: string): Promise<number> {
  const { count } = await supabase
    .from('friend_requests')
    .select('id', { count: 'exact', head: true })
    .eq('receiver_id', userId);
  return count ?? 0;
}

export async function addFriendById(targetId: string): Promise<Profile> {
  const res = await sendFriendRequestById(targetId);
  return res.profile;
}

export async function fetchPostLikes(
  postIds: string[],
  currentUserId: string,
): Promise<{ counts: Record<string, number>; likedIds: Set<string> }> {
  const counts: Record<string, number> = {};
  const likedIds = new Set<string>();
  if (postIds.length === 0) return { counts, likedIds };
  const { data } = await supabase
    .from('post_likes')
    .select('post_id, user_id')
    .in('post_id', postIds);
  for (const row of (data ?? []) as { post_id: string; user_id: string }[]) {
    counts[row.post_id] = (counts[row.post_id] ?? 0) + 1;
    if (row.user_id === currentUserId) likedIds.add(row.post_id);
  }
  return { counts, likedIds };
}

export async function togglePostLike(postId: string, userId: string, liked: boolean): Promise<void> {
  if (liked) {
    const { error } = await supabase.from('post_likes').delete().eq('post_id', postId).eq('user_id', userId);
    if (error) throw error;
  } else {
    const { error } = await supabase.from('post_likes').insert({ post_id: postId, user_id: userId });
    if (error) throw error;
  }
}

export async function fetchCommentLikes(
  commentIds: string[],
  currentUserId: string,
): Promise<{ counts: Record<string, number>; likedIds: Set<string> }> {
  const counts: Record<string, number> = {};
  const likedIds = new Set<string>();
  if (commentIds.length === 0) return { counts, likedIds };
  const { data } = await supabase
    .from('comment_likes')
    .select('comment_id, user_id')
    .in('comment_id', commentIds);
  for (const row of (data ?? []) as { comment_id: string; user_id: string }[]) {
    counts[row.comment_id] = (counts[row.comment_id] ?? 0) + 1;
    if (row.user_id === currentUserId) likedIds.add(row.comment_id);
  }
  return { counts, likedIds };
}

export async function toggleCommentLike(commentId: string, userId: string, liked: boolean): Promise<void> {
  if (liked) {
    const { error } = await supabase.from('comment_likes').delete().eq('comment_id', commentId).eq('user_id', userId);
    if (error) throw error;
  } else {
    const { error } = await supabase.from('comment_likes').insert({ comment_id: commentId, user_id: userId });
    if (error) throw error;
  }
}

export type ProfileStats = {
  days_in_app: number;
  current_streak: number;
  total_posts: number;
  freeze_dates: string[];
};

export async function fetchProfileStats(targetUserId: string): Promise<ProfileStats | null> {
  const { data, error } = await supabase.rpc('get_profile_stats', { target_user: targetUserId });
  if (error || !data) return null;
  const row = data as Partial<ProfileStats>;
  return {
    days_in_app: typeof row.days_in_app === 'number' ? row.days_in_app : 1,
    current_streak: typeof row.current_streak === 'number' ? row.current_streak : 0,
    total_posts: typeof row.total_posts === 'number' ? row.total_posts : 0,
    freeze_dates: Array.isArray(row.freeze_dates) ? row.freeze_dates.filter((d): d is string => typeof d === 'string') : [],
  };
}

export type WeeklyPostChangeStatus = {
  week_start: string;
  used: boolean;
  action: 'edit' | 'delete' | null;
  post_date: string | null;
  used_at: string | null;
};

export async function fetchWeeklyPostChangeStatus(): Promise<WeeklyPostChangeStatus | null> {
  const { data, error } = await supabase.rpc('get_weekly_post_change_status');
  if (error || !data) return null;
  const row = data as Partial<WeeklyPostChangeStatus>;
  return {
    week_start: typeof row.week_start === 'string' ? row.week_start : '',
    used: !!row.used,
    action: row.action === 'edit' || row.action === 'delete' ? row.action : null,
    post_date: typeof row.post_date === 'string' ? row.post_date : null,
    used_at: typeof row.used_at === 'string' ? row.used_at : null,
  };
}

export async function editMyPost(params: {
  postId: string;
  photoPath: string;
  trackId: number;
  trackName: string;
  artistName: string;
  artworkUrl: string | null;
  previewUrl: string;
  trackViewUrl: string | null;
  caption: string | null;
}): Promise<{ post: Post; old_photo_path: string }> {
  const { data, error } = await supabase.rpc('edit_my_post', {
    target_post_id: params.postId,
    new_photo_path: params.photoPath,
    new_track_id: params.trackId,
    new_track_name: params.trackName,
    new_artist_name: params.artistName,
    new_artwork_url: params.artworkUrl,
    new_preview_url: params.previewUrl,
    new_track_view_url: params.trackViewUrl,
    new_caption: params.caption,
  });
  if (error) throw error;
  return data as { post: Post; old_photo_path: string };
}

export type DeletedPost = {
  deleted: boolean;
  photo_path: string;
  post_date: string;
  was_today: boolean;
  /** Missing until the review_fixes migration has been applied. */
  can_repost?: boolean;
};

export async function deleteMyPost(
  postId: string,
): Promise<DeletedPost> {
  const { data, error } = await supabase.rpc('delete_my_post', { target_post_id: postId });
  if (error) throw error;
  return data as DeletedPost;
}

export async function blockUser(userId: string): Promise<void> {
  const { error } = await supabase.rpc('block_user', { target: userId });
  if (error) throw error;
}

export async function unblockUser(userId: string): Promise<void> {
  const { error } = await supabase.rpc('unblock_user', { target: userId });
  if (error) throw error;
}

export async function fetchBlockedUsers(): Promise<{ id: string; display_name: string }[]> {
  const { data } = await supabase.rpc('my_blocked_users');
  return (data ?? []) as { id: string; display_name: string }[];
}

export async function reportUser(userId: string, commentId?: string): Promise<void> {
  const { error } = await supabase.rpc('report_user', { target: userId, target_comment: commentId ?? null });
  if (error) throw error;
}

export async function deleteMyAccount(): Promise<void> {
  const { error } = await supabase.functions.invoke('delete-account', { method: 'POST' });
  if (error) throw new Error("Couldn't delete your account. Please try again.");
}

export function errorMessage(e: unknown): string {
  if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message);
  return 'Something went wrong';
}
