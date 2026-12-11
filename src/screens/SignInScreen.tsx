import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { GoogleSignin, isErrorWithCode, isSuccessResponse, statusCodes } from '@react-native-google-signin/google-signin';
import { GOOGLE_WEB_CLIENT_ID } from '../config';
import { errorMessage, supabase } from '../lib/supabase';
import { Button } from '../components/ui';
import { colors, space, type } from '../theme';

GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID });

export function SignInScreen() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signIn() {
    setError(null);
    if (!GOOGLE_WEB_CLIENT_ID) {
      setError('Google sign-in is not configured in this build yet.');
      return;
    }
    setBusy(true);
    try {
      await GoogleSignin.hasPlayServices();
      const res = await GoogleSignin.signIn();
      if (!isSuccessResponse(res)) return; // cancelled
      const idToken = res.data.idToken;
      if (!idToken) throw new Error('Google did not return a sign-in token.');
      const { error: authError } = await supabase.auth.signInWithIdToken({ provider: 'google', token: idToken });
      if (authError) throw authError;
    } catch (e) {
      if (isErrorWithCode(e) && e.code === statusCodes.IN_PROGRESS) return;
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.screen}>
      <View style={{ flex: 1, justifyContent: 'center' }}>
        <Text style={styles.logo}>snapsong</Text>
        <Text style={[type.body, { color: colors.textDim, marginTop: space(3), lineHeight: 22 }]}>
          One photo and one song a day.{'\n'}Swipe through what your friends picked.
        </Text>
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Button label="Continue with Google" onPress={signIn} loading={busy} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, padding: space(6), paddingBottom: space(12) },
  logo: { fontSize: 44, fontWeight: '800', color: colors.text, letterSpacing: -1.5 },
  error: { color: colors.danger, marginBottom: space(4), fontSize: 14 },
});
