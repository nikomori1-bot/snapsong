import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '../config';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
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

export async function addFriendById(targetId: string): Promise<Profile> {
  const { data, error } = await supabase.rpc('add_friend_by_id', { target_id: targetId });
  if (error) throw error;
  return data as Profile;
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
};

export async function fetchProfileStats(targetUserId: string): Promise<ProfileStats | null> {
  const { data, error } = await supabase.rpc('get_profile_stats', { target_user: targetUserId });
  if (error || !data) return null;
  const row = data as Partial<ProfileStats>;
  return {
    days_in_app: typeof row.days_in_app === 'number' ? row.days_in_app : 1,
    current_streak: typeof row.current_streak === 'number' ? row.current_streak : 0,
    total_posts: typeof row.total_posts === 'number' ? row.total_posts : 0,
  };
}

export function errorMessage(e: unknown): string {
  if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message);
  return 'Something went wrong';
}
