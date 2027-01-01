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
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';
import { GOOGLE_WEB_CLIENT_ID, WEB_APP_URL } from '../config';
import {
  configureGoogleAuth,
  isGoogleInProgressError,
  signInWithGoogle,
} from '../lib/googleAuth';
import { errorMessage, supabase } from '../lib/supabase';
import { useTheme } from '../lib/theme';
import { Button } from '../components/ui';
import { radius, space } from '../theme';

configureGoogleAuth();
const showGoogleBtn = Platform.OS === 'web' || !!GOOGLE_WEB_CLIENT_ID;

function InputIcon({ kind, color }: { kind: 'name' | 'email' | 'password'; color: string }) {
  if (kind === 'name') {
    return (
      <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
        <Circle cx={12} cy={8.5} r={3.5} stroke={color} strokeWidth={2} />
        <Path d="M5 19.5c0-3.2 3.1-5.5 7-5.5s7 2.3 7 5.5" stroke={color} strokeWidth={2} strokeLinecap="round" />
      </Svg>
    );
  }
  if (kind === 'email') {
    return (
      <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
        <Circle cx={12} cy={12} r={3.5} stroke={color} strokeWidth={2} />
        <Path
          d="M15.5 12v1.2a2.3 2.3 0 0 0 4.6 0V12a8.1 8.1 0 1 0-4 7"
          stroke={color}
          strokeWidth={2}
          strokeLinecap="round"
        />
      </Svg>
    );
  }
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
      <Circle cx={9} cy={15} r={4} stroke={color} strokeWidth={2} />
      <Path d="M12 12l7-7M16.5 7.5l2.5 2.5" stroke={color} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

export function SignInScreen() {
  const { colors, isDark } = useTheme();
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

  async function forgotPassword() {
    setError(null);
    setNotice(null);
    if (!email.trim()) {
      setError('Enter your email first, then tap "Forgot password?".');
      return;
    }
    setBusy(true);
    const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: WEB_APP_URL });
    setBusy(false);
    if (err) setError(errorMessage(err));
    else setNotice('If that email has an account, a reset link is on its way. Set the new password, then log in here.');
  }

  async function signInGoogle() {
    Keyboard.dismiss();
    setError(null);
    setNotice(null);
    setGoogleBusy(true);
    try {
      await signInWithGoogle();
    } catch (e) {
      if (isGoogleInProgressError(e)) return;
      setError(errorMessage(e));
    } finally {
      setGoogleBusy(false);
    }
  }

  const keyboardOpen = keyboardHeight > 0;
  const now = new Date();
  const weekday = now.toLocaleDateString('en-US', { weekday: 'short' });
  const dayNum = now.getDate();

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { backgroundColor: colors.bg }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={0}
    >
      {/* Atmospheric glowing orb inspired by the warm frosted-glass reference */}
      <View pointerEvents="none" style={styles.orbWrap}>
        <Svg width={380} height={380} viewBox="0 0 380 380">
          <Defs>
            <RadialGradient id="orbGlow" cx="50%" cy="50%" r="50%">
              <Stop offset="0%" stopColor={colors.orb} stopOpacity={isDark ? '0.45' : '0.62'} />
              <Stop offset="55%" stopColor={colors.orb} stopOpacity={isDark ? '0.18' : '0.24'} />
              <Stop offset="100%" stopColor={colors.orb} stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Circle cx={190} cy={190} r={185} fill="url(#orbGlow)" />
        </Svg>
      </View>

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[
          styles.scroll,
          {
            paddingTop: insets.top + space(keyboardOpen ? 3 : 6),
            paddingBottom: keyboardOpen ? keyboardHeight + space(8) : insets.bottom + space(6),
          },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        automaticallyAdjustKeyboardInsets
      >
        {/* Top bar */}
        <View style={styles.topRow}>
          <View style={styles.brandRow}>
            <View style={[styles.brandDot, { backgroundColor: colors.accent }]} />
            <Text style={[styles.brandName, { color: colors.textDim }]}>snapsong</Text>
          </View>
          <Pressable
            onPress={() => {
              setMode(mode === 'signin' ? 'signup' : 'signin');
              setError(null);
              setNotice(null);
            }}
            style={({ pressed }) => [
              styles.modePill,
              { backgroundColor: colors.surface, borderColor: colors.border },
              pressed && { opacity: 0.78 },
            ]}
          >
            <Text style={{ color: colors.text, fontSize: 13, fontWeight: '600' }}>
              {mode === 'signin' ? 'Sign up' : 'Log in'}
            </Text>
          </Pressable>
        </View>

        {/* Main frosted card */}
        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.glass,
              borderColor: colors.borderStrong,
            },
          ]}
        >
          <View style={styles.cardTitleRow}>
            <View>
              <Text style={[styles.title, { color: colors.text }]}>
                {mode === 'signin' ? 'Log in' : 'Sign up'}
              </Text>
              {!keyboardOpen ? (
                <Text style={{ color: colors.textDim, fontSize: 13, marginTop: 2 }}>
                  {weekday} {dayNum} · Daily photo + song
                </Text>
              ) : null}
            </View>

            {showGoogleBtn ? (
              <Pressable
                onPress={signInGoogle}
                disabled={busy || googleBusy}
                accessibilityRole="button"
                accessibilityLabel="Continue with Google"
                style={({ pressed }) => [
                  styles.googlePill,
                  (busy || googleBusy) && { opacity: 0.5 },
                  pressed && !busy && !googleBusy && { transform: [{ scale: 0.96 }], opacity: 0.9 },
                ]}
              >
                {googleBusy ? (
                  <ActivityIndicator color="#1F1F1F" size="small" />
                ) : (
                  <>
                    <Svg width={16} height={16} viewBox="0 0 48 48">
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
                    <Text style={styles.googlePillText}>Google</Text>
                  </>
                )}
              </Pressable>
            ) : null}
          </View>

          {mode === 'signup' ? (
            <View
              style={[
                styles.inputPill,
                {
                  backgroundColor: colors.surface,
                  borderColor: focused === 'name' ? colors.accent : colors.border,
                },
              ]}
            >
              <View style={[styles.iconChip, { backgroundColor: colors.surfaceHigh }]}>
                <InputIcon kind="name" color={focused === 'name' ? colors.accent : colors.textDim} />
              </View>
              <TextInput
                value={name}
                onChangeText={setName}
                maxLength={32}
                onFocus={() => {
                  setFocused('name');
                  setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 120);
                }}
                onBlur={() => setFocused(null)}
                placeholder="your name"
                placeholderTextColor={colors.textDim}
                autoCapitalize="words"
                style={[styles.inputField, { color: colors.text }]}
              />
            </View>
          ) : null}

          <View
            style={[
              styles.inputPill,
              {
                backgroundColor: colors.surface,
                borderColor: focused === 'email' ? colors.accent : colors.border,
              },
            ]}
          >
            <View style={[styles.iconChip, { backgroundColor: colors.surfaceHigh }]}>
              <InputIcon kind="email" color={focused === 'email' ? colors.accent : colors.textDim} />
            </View>
            <TextInput
              value={email}
              onChangeText={setEmail}
              onFocus={() => {
                setFocused('email');
                setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 120);
              }}
              onBlur={() => setFocused(null)}
              placeholder="e-mail address"
              placeholderTextColor={colors.textDim}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              style={[styles.inputField, { color: colors.text }]}
            />
          </View>

          <View
            style={[
              styles.inputPill,
              {
                backgroundColor: colors.surface,
                borderColor: focused === 'password' ? colors.accent : colors.border,
              },
            ]}
          >
            <View style={[styles.iconChip, { backgroundColor: colors.surfaceHigh }]}>
              <InputIcon kind="password" color={focused === 'password' ? colors.accent : colors.textDim} />
            </View>
            <TextInput
              value={password}
              onChangeText={setPassword}
              onFocus={() => {
                setFocused('password');
                setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 120);
              }}
              onBlur={() => setFocused(null)}
              placeholder="password"
              placeholderTextColor={colors.textDim}
              secureTextEntry
              autoCapitalize="none"
              style={[styles.inputField, { color: colors.text }]}
              onSubmitEditing={submitEmail}
            />
          </View>

          {mode === 'signin' ? (
            <Pressable
              onPress={forgotPassword}
              disabled={busy || googleBusy}
              hitSlop={8}
              style={{ alignSelf: 'flex-start' }}
              accessibilityRole="button"
            >
              <Text style={{ color: colors.textDim, fontSize: 13, fontWeight: '600' }}>Forgot password?</Text>
            </Pressable>
          ) : null}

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

          <View style={styles.ctaRow}>
            <Text style={{ color: colors.textDim, fontSize: 12, flex: 1, lineHeight: 17 }}>
              {mode === 'signin'
                ? 'One photo and song a day with your friends.'
                : 'Posts reset daily at midnight Israel time.'}
            </Text>
            <Button
              label={mode === 'signin' ? 'Log in' : 'Join in'}
              onPress={submitEmail}
              loading={busy}
              disabled={googleBusy}
              variant="ink"
              arrow
            />
          </View>
        </View>

        {/* Bottom obsidian editorial card inspired by reference */}
        {!keyboardOpen ? (
          <View style={[styles.bentoFooter, { backgroundColor: colors.surfaceInk }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.bentoTitle, { color: colors.surfaceInkText }]}>
                Today's drop
              </Text>
              <Text style={[styles.bentoSub, { color: colors.surfaceInkDim }]}>
                Snap a moment · Pick a soundtrack
              </Text>
            </View>
            <View style={[styles.bentoBadge, { backgroundColor: colors.accent }]}>
              <Text style={{ color: colors.accentText, fontSize: 12, fontWeight: '700' }}>
                30s
              </Text>
            </View>
          </View>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  orbWrap: {
    position: 'absolute',
    top: -40,
    right: -85,
  },
  scroll: {
    flexGrow: 1,
    justifyContent: 'space-between',
    paddingHorizontal: space(4),
    gap: space(5),
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space(1),
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  brandName: {
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  modePill: {
    paddingHorizontal: space(4),
    paddingVertical: 8,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  card: {
    gap: space(3),
    borderRadius: 28,
    borderWidth: 1,
    padding: space(5),
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space(3),
    marginBottom: space(2),
  },
  title: {
    fontSize: 32,
    fontWeight: '700',
    letterSpacing: -0.8,
  },
  googlePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(0,0,0,0.14)',
  },
  googlePillText: {
    color: '#1F1F1F',
    fontSize: 13,
    fontWeight: '600',
  },
  inputPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingLeft: 7,
    paddingRight: space(4),
    minHeight: 54,
  },
  iconChip: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputField: {
    flex: 1,
    fontSize: 16,
    paddingVertical: 12,
  },
  alert: {
    borderRadius: radius.md,
    paddingHorizontal: space(4),
    paddingVertical: space(2.5),
  },
  ctaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    marginTop: space(2),
  },
  bentoFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    borderRadius: 28,
    padding: space(5),
  },
  bentoTitle: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  bentoSub: {
    fontSize: 14,
    marginTop: 4,
  },
  bentoBadge: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.pill,
  },
});
