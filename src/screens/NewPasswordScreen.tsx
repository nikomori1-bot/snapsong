import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { Button } from '../components/ui';
import { errorMessage, supabase } from '../lib/supabase';
import { useTheme } from '../lib/theme';
import { radius, space } from '../theme';

/** Shown after opening a password-reset link, which always lands on the web app. */
export function NewPasswordScreen({ onDone }: { onDone: () => void }) {
  const { colors } = useTheme();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (err) setError(errorMessage(err));
    else onDone();
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg }]}>
      <Text style={[styles.title, { color: colors.text }]}>Choose a new password</Text>
      <TextInput
        value={password}
        onChangeText={setPassword}
        placeholder="New password"
        placeholderTextColor={colors.textDim}
        secureTextEntry
        autoCapitalize="none"
        autoComplete="new-password"
        onSubmitEditing={save}
        style={[styles.input, { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text }]}
      />
      {error ? <Text style={{ color: colors.danger }}>{error}</Text> : null}
      <Button label="Save password" onPress={save} loading={busy} disabled={!password} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: 'center', padding: space(6), gap: space(4) },
  title: { fontSize: 24, fontWeight: '700' },
  input: {
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    fontSize: 16,
    paddingHorizontal: space(4),
    paddingVertical: space(3),
  },
});
