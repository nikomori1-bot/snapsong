import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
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
import { useTheme } from '../lib/theme';
import { Button } from '../components/ui';
import { radius, space } from '../theme';

if (GOOGLE_WEB_CLIENT_ID) {
  GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID });
}

export function SignInScreen() {
  const { colors } = useTheme();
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
      style={[styles.screen, { backgroundColor: colors.bg }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={0}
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
          <View
            style={[
              styles.brandBadge,
              { backgroundColor: colors.surface, borderColor: colors.borderStrong },
            ]}
          >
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
          <Text style={[styles.logo, { color: colors.text }, keyboardOpen && { fontSize: 34 }]}>snapsong</Text>
          {!keyboardOpen ? (
            <Text style={{ color: colors.textDim, fontSize: 15, marginTop: space(2), lineHeight: 22 }}>
              One photo and one song a day.{'\n'}Swipe through what your friends picked.
            </Text>
          ) : null}
        </View>

        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View
            style={[
              styles.modeRow,
              { backgroundColor: colors.bg, borderColor: colors.border },
            ]}
          >
            <Pressable
              onPress={() => { setMode('signin'); setError(null); setNotice(null); }}
              style={[
                styles.modeTab,
                mode === 'signin' && {
                  backgroundColor: colors.surfaceHigh,
                  borderWidth: StyleSheet.hairlineWidth,
                  borderColor: colors.borderStrong,
                },
              ]}
            >
              <Text style={[styles.modeText, { color: mode === 'signin' ? colors.text : colors.textDim }]}>
                Sign in
              </Text>
            </Pressable>
            <Pressable
              onPress={() => { setMode('signup'); setError(null); setNotice(null); }}
              style={[
                styles.modeTab,
                mode === 'signup' && {
                  backgroundColor: colors.surfaceHigh,
                  borderWidth: StyleSheet.hairlineWidth,
                  borderColor: colors.borderStrong,
                },
              ]}
            >
              <Text style={[styles.modeText, { color: mode === 'signup' ? colors.text : colors.textDim }]}>
                Create account
              </Text>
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
              style={[
                styles.input,
                {
                  backgroundColor: colors.bg,
                  color: colors.text,
                  borderColor: focused === 'name' ? colors.accent : colors.border,
                },
              ]}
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
            style={[
              styles.input,
              {
                backgroundColor: colors.bg,
                color: colors.text,
                borderColor: focused === 'email' ? colors.accent : colors.border,
              },
            ]}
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
            style={[
              styles.input,
              {
                backgroundColor: colors.bg,
                color: colors.text,
                borderColor: focused === 'password' ? colors.accent : colors.border,
              },
            ]}
            onSubmitEditing={submitEmail}
          />

          {error ? (
            <View style={[styles.alert, { backgroundColor: colors.dangerSoft }]}>
              <Text style={{ color: colors.danger, fontSize: 13, lineHeight: 18 }}>{error}</Text>
            </View>
          ) : null}
          {notice ? (
            <View style={[styles.alert, { backgroundColor: colors.accentSoft }]}>
              <Text style={{ color: colors.accent, fontSize: 13, lineHeight: 18 }}>{notice}</Text>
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
                <View style={[styles.divider, { backgroundColor: colors.borderStrong }]} />
                <Text style={{ color: colors.textDim, fontSize: 12, fontWeight: '500' }}>OR</Text>
                <View style={[styles.divider, { backgroundColor: colors.borderStrong }]} />
              </View>
              <Pressable
                onPress={signInGoogle}
                disabled={busy || googleBusy}
                accessibilityRole="button"
                accessibilityLabel="Continue with Google"
                style={({ pressed }) => [
                  styles.googleBtn,
                  (busy || googleBusy) && { opacity: 0.5 },
                  pressed && !busy && !googleBusy && { transform: [{ scale: 0.98 }], opacity: 0.92 },
                ]}
              >
                {googleBusy ? (
                  <ActivityIndicator color="#1F1F1F" />
                ) : (
                  <>
                    <Svg width={20} height={20} viewBox="0 0 48 48">
                      <Path
                        fill="#EA4335"
                        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                      />
                      <Path
                        fill="#4285F4"
                        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                      />
                      <Path
                        fill="#FBBC05"
                        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                      />
                      <Path
                        fill="#34A853"
                        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                      />
                    </Svg>
                    <Text style={styles.googleBtnText}>Continue with Google</Text>
                  </>
                )}
              </Pressable>
            </>
          ) : null}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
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
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space(4),
  },
  logo: { fontSize: 42, fontWeight: '800', letterSpacing: -1.6 },
  card: {
    gap: space(3),
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: space(4),
  },
  modeRow: {
    flexDirection: 'row',
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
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
  modeText: { fontSize: 14, fontWeight: '600' },
  input: {
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: space(4),
    minHeight: 50,
    fontSize: 16,
  },
  alert: {
    borderRadius: radius.sm,
    paddingHorizontal: space(3),
    paddingVertical: space(2),
  },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: space(3), marginVertical: space(1) },
  divider: { flex: 1, height: StyleSheet.hairlineWidth },
  googleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    minHeight: 50,
    paddingHorizontal: space(5),
    borderRadius: radius.md,
    backgroundColor: '#FFFFFF',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(0,0,0,0.14)',
  },
  googleBtnText: {
    color: '#1F1F1F',
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: -0.1,
  },
});
