import { useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { GoogleSignin, isErrorWithCode, isSuccessResponse, statusCodes } from '@react-native-google-signin/google-signin';
import { GOOGLE_WEB_CLIENT_ID } from '../config';
import { errorMessage, supabase } from '../lib/supabase';
import { Button } from '../components/ui';
import { colors, radius, space, type } from '../theme';

if (GOOGLE_WEB_CLIENT_ID) {
  GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID });
}

export function SignInScreen() {
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [focused, setFocused] = useState<'name' | 'email' | 'password' | null>(null);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const onShow = Keyboard.addListener(showEvent, (e) => {
      setKeyboardHeight(e.endCoordinates.height);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
    });
    const onHide = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });
    return () => {
      onShow.remove();
      onHide.remove();
    };
  }, []);

  async function submitEmail() {
    Keyboard.dismiss();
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
    Keyboard.dismiss();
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

  const keyboardOpen = keyboardHeight > 0;

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
    >
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[
          styles.scroll,
          {
            paddingTop: insets.top + space(keyboardOpen ? 4 : 10),
            paddingBottom: keyboardOpen ? keyboardHeight + space(8) : insets.bottom + space(8),
          },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        automaticallyAdjustKeyboardInsets
      >
        <View style={[styles.hero, keyboardOpen && styles.heroCompact]}>
          <View style={styles.brandBadge}>
            <Svg width={28} height={28} viewBox="0 0 32 32">
              <Circle cx={16} cy={16} r={12.5} stroke={colors.accent} strokeWidth={2} fill="none" />
              <Path
                d="M18.5 9.5v9.2a3 3 0 1 1-1.8-2.75V11.3l4.6-1.2v2.1l-2.8.75"
                stroke={colors.text}
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
            </Svg>
          </View>
          <Text style={[styles.logo, keyboardOpen && { fontSize: 34 }]}>snapsong</Text>
          {!keyboardOpen ? (
            <Text style={[type.body, styles.tagline]}>
              One photo and one song a day.{'\n'}Swipe through what your friends picked.
            </Text>
          ) : null}
        </View>

        <View style={styles.card}>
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
              onFocus={() => {
                setFocused('name');
                setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 120);
              }}
              onBlur={() => setFocused(null)}
              placeholder="Your name"
              placeholderTextColor={colors.textDim}
              autoCapitalize="words"
              style={[styles.input, focused === 'name' && styles.inputFocused]}
            />
          ) : null}

          <TextInput
            value={email}
            onChangeText={setEmail}
            onFocus={() => {
              setFocused('email');
              setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 120);
            }}
            onBlur={() => setFocused(null)}
            placeholder="Email"
            placeholderTextColor={colors.textDim}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            style={[styles.input, focused === 'email' && styles.inputFocused]}
          />

          <TextInput
            value={password}
            onChangeText={setPassword}
            onFocus={() => {
              setFocused('password');
              setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 120);
            }}
            onBlur={() => setFocused(null)}
            placeholder="Password"
            placeholderTextColor={colors.textDim}
            secureTextEntry
            autoCapitalize="none"
            style={[styles.input, focused === 'password' && styles.inputFocused]}
            onSubmitEditing={submitEmail}
          />

          {error ? (
            <View style={styles.alertError}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}
          {notice ? (
            <View style={styles.alertNotice}>
              <Text style={styles.noticeText}>{notice}</Text>
            </View>
          ) : null}

          <Button
            label={mode === 'signin' ? 'Sign in' : 'Create account'}
            onPress={submitEmail}
            loading={busy}
            disabled={googleBusy}
            style={{ marginTop: space(1) }}
          />

          {GOOGLE_WEB_CLIENT_ID ? (
            <>
              <View style={styles.dividerRow}>
                <View style={styles.divider} />
                <Text style={type.caption}>OR</Text>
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
  scroll: {
    flexGrow: 1,
    justifyContent: 'space-between',
    paddingHorizontal: space(5),
  },
  hero: { paddingBottom: space(6) },
  heroCompact: { paddingBottom: space(4), flexDirection: 'row', alignItems: 'center', gap: space(3) },
  brandBadge: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space(4),
  },
  logo: { fontSize: 42, fontWeight: '800', color: colors.text, letterSpacing: -1.6 },
  tagline: { color: colors.textDim, marginTop: space(2), lineHeight: 22 },
  card: {
    gap: space(3),
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: space(4),
  },
  modeRow: {
    flexDirection: 'row',
    backgroundColor: colors.bg,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: 4,
    marginBottom: space(1),
  },
  modeTab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: space(2),
    borderRadius: radius.sm,
  },
  modeTabActive: {
    backgroundColor: colors.surfaceHigh,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderStrong,
  },
  modeText: { color: colors.textDim, fontSize: 14, fontWeight: '600' },
  input: {
    backgroundColor: colors.bg,
    color: colors.text,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: space(4),
    minHeight: 50,
    fontSize: 16,
  },
  inputFocused: {
    borderColor: colors.accent,
  },
  alertError: {
    backgroundColor: colors.dangerSoft,
    borderRadius: radius.sm,
    paddingHorizontal: space(3),
    paddingVertical: space(2),
  },
  errorText: { color: colors.danger, fontSize: 13, lineHeight: 18 },
  alertNotice: {
    backgroundColor: colors.accentSoft,
    borderRadius: radius.sm,
    paddingHorizontal: space(3),
    paddingVertical: space(2),
  },
  noticeText: { color: colors.accent, fontSize: 13, lineHeight: 18 },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: space(3), marginVertical: space(1) },
  divider: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.borderStrong },
});
