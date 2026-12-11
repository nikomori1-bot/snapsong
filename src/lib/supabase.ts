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

/** Attach short-lived signed URLs for the (private) photos. */
export async function withPhotoUrls<T extends Post>(posts: T[]): Promise<(T & { photoUrl?: string })[]> {
  if (posts.length === 0) return [];
  const { data } = await supabase.storage
    .from('photos')
    .createSignedUrls(posts.map((p) => p.photo_path), 60 * 60 * 6);
  const byPath = new Map((data ?? []).map((d) => [d.path, d.signedUrl]));
  return posts.map((p) => ({ ...p, photoUrl: byPath.get(p.photo_path) ?? undefined }));
}

export function errorMessage(e: unknown): string {
  if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message);
  return 'Something went wrong';
}
