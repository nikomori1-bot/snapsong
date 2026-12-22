import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { GoogleSignin, isErrorWithCode, isSuccessResponse, statusCodes } from '@react-native-google-signin/google-signin';
import { GOOGLE_WEB_CLIENT_ID } from '../config';
import { errorMessage, supabase } from '../lib/supabase';
import { Button } from '../components/ui';
import { colors, space, type } from '../theme';

if (GOOGLE_WEB_CLIENT_ID) {
  GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID });
}

export function SignInScreen() {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function submitEmail() {
    setError(null);
    setNotice(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Enter your email and password.');
      return;
    }
    if (mode === 'signup' && password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'signin') {
        const { error: authError } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });
        if (authError) throw authError;
      } else {
        const displayName = name.trim() || trimmedEmail.split('@')[0] || 'Friend';
        const { data, error: authError } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
          options: { data: { full_name: displayName } },
        });
        if (authError) throw authError;
        if (!data.session) {
          setNotice('Check your email to confirm your account, then sign in.');
          setMode('signin');
        }
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function signInGoogle() {
    setError(null);
    setNotice(null);
    if (!GOOGLE_WEB_CLIENT_ID) {
      setError('Google sign-in is not configured in this build yet.');
      return;
    }
    setGoogleBusy(true);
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
      setGoogleBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.hero}>
          <Text style={styles.logo}>snapsong</Text>
          <Text style={[type.body, { color: colors.textDim, marginTop: space(3), lineHeight: 22 }]}>
            One photo and one song a day.{'\n'}Swipe through what your friends picked.
          </Text>
        </View>

        <View style={styles.form}>
          <View style={styles.modeRow}>
            <Pressable
              onPress={() => { setMode('signin'); setError(null); setNotice(null); }}
              style={[styles.modeTab, mode === 'signin' && styles.modeTabActive]}
            >
              <Text style={[styles.modeText, mode === 'signin' && { color: colors.text }]}>Sign in</Text>
            </Pressable>
            <Pressable
              onPress={() => { setMode('signup'); setError(null); setNotice(null); }}
              style={[styles.modeTab, mode === 'signup' && styles.modeTabActive]}
            >
              <Text style={[styles.modeText, mode === 'signup' && { color: colors.text }]}>Create account</Text>
            </Pressable>
          </View>

          {mode === 'signup' ? (
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Your name"
              placeholderTextColor={colors.textDim}
              autoCapitalize="words"
              style={styles.input}
            />
          ) : null}

          <TextInput
            value={email}
            onChangeText={setEmail}
            placeholder="Email"
            placeholderTextColor={colors.textDim}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.input}
          />

          <TextInput
            value={password}
            onChangeText={setPassword}
            placeholder="Password"
            placeholderTextColor={colors.textDim}
            secureTextEntry
            autoCapitalize="none"
            style={styles.input}
            onSubmitEditing={submitEmail}
          />

          {error ? <Text style={styles.error}>{error}</Text> : null}
          {notice ? <Text style={styles.notice}>{notice}</Text> : null}

          <Button
            label={mode === 'signin' ? 'Sign in' : 'Create account'}
            onPress={submitEmail}
            loading={busy}
            disabled={googleBusy}
          />

          {GOOGLE_WEB_CLIENT_ID ? (
            <>
              <View style={styles.dividerRow}>
                <View style={styles.divider} />
                <Text style={type.small}>or</Text>
                <View style={styles.divider} />
              </View>
              <Button
                label="Continue with Google"
                variant="secondary"
                onPress={signInGoogle}
                loading={googleBusy}
                disabled={busy}
              />
            </>
          ) : null}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  scroll: { flexGrow: 1, justifyContent: 'space-between', padding: space(6), paddingBottom: space(12) },
  hero: { paddingTop: space(16), paddingBottom: space(8) },
  logo: { fontSize: 44, fontWeight: '800', color: colors.text, letterSpacing: -1.5 },
  form: { gap: space(3) },
  modeRow: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 4,
    marginBottom: space(1),
  },
  modeTab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: space(2),
    borderRadius: 9,
  },
  modeTabActive: { backgroundColor: colors.surfaceHigh },
  modeText: { color: colors.textDim, fontSize: 14, fontWeight: '600' },
  input: {
    backgroundColor: colors.surface,
    color: colors.text,
    borderRadius: 14,
    paddingHorizontal: space(4),
    minHeight: 48,
    fontSize: 16,
  },
  error: { color: colors.danger, fontSize: 14 },
  notice: { color: colors.accent, fontSize: 14 },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: space(3), marginVertical: space(1) },
  divider: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.surfaceHigh },
});
