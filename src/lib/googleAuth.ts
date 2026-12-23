import { GoogleSignin, isErrorWithCode, isSuccessResponse, statusCodes } from '@react-native-google-signin/google-signin';
import { GOOGLE_WEB_CLIENT_ID } from '../config';
import { supabase } from './supabase';

export function configureGoogleAuth() {
  if (GOOGLE_WEB_CLIENT_ID) {
    GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID });
  }
}

export async function signInWithGoogle(): Promise<boolean> {
  if (!GOOGLE_WEB_CLIENT_ID) {
    throw new Error('Google sign-in is not configured in this build yet.');
  }
  await GoogleSignin.hasPlayServices();
  const res = await GoogleSignin.signIn();
  if (!isSuccessResponse(res)) return false; // cancelled
  const idToken = res.data.idToken;
  if (!idToken) throw new Error('Google did not return a sign-in token.');
  const { error } = await supabase.auth.signInWithIdToken({ provider: 'google', token: idToken });
  if (error) throw error;
  return true;
}

export async function signOutGoogle(): Promise<void> {
  await GoogleSignin.signOut().catch(() => {});
}

export function isGoogleInProgressError(e: unknown): boolean {
  return isErrorWithCode(e) && e.code === statusCodes.IN_PROGRESS;
}
