import { supabase } from './supabase';

export function configureGoogleAuth() {
  // No native Google Sign-In SDK setup needed on web.
}

export async function signInWithGoogle(): Promise<boolean> {
  const redirectTo =
    typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : undefined;
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: redirectTo ? { redirectTo } : undefined,
  });
  if (error) throw error;
  return true;
}

export async function signOutGoogle(): Promise<void> {
  // Supabase signOut handles the session on web.
}

export function isGoogleInProgressError(_e: unknown): boolean {
  return false;
}
