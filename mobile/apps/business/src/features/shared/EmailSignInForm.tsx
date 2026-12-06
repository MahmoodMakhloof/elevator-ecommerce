/**
 * OWNER: agent "business-factory-shared".
 * Secondary sign-in (any business account with an email; phone + WhatsApp stays the default):
 * POST /auth/login with client:'app' (authApi.login) returns the token in the
 * body. The form does not store the session itself: the caller first asks
 * whether to link a phone (an Alert shown before the sign-in redirect fires),
 * then calls the session store's signIn like the OTP flow does.
 */

import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import {
  apiErrorMessage,
  authApi,
  Button,
  config,
  Input,
  isApiError,
  Text,
  useI18n,
  type AuthSession,
} from '@montra/core';

export type PasswordSession = Omit<AuthSession, 'isNewUser'>;

export function EmailSignInForm({ onAuthenticated }: { onAuthenticated: (session: PasswordSession) => Promise<void> }) {
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const valid = /\S+@\S+\.\S+/.test(email.trim()) && password.length > 0;

  const submit = async () => {
    if (!valid || busy) return;
    setError(null);
    setBusy(true);
    try {
      const session = await authApi.login(email.trim().toLowerCase(), password);
      await onAuthenticated(session);
    } catch (err) {
      if (isApiError(err) && err.status === 401) setError(t('shared.signIn.invalidCredentials'));
      else if (isApiError(err) && err.status === 429) setError(t('shared.signIn.tooManyAttempts'));
      else if (isApiError(err) && (err.status === 0 || err.isNetworkError || err.isTimeout)) setError(t('common.errors.network'));
      else setError(apiErrorMessage(err, t('shared.signIn.failed')));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.wrap}>
      {error ? (
        <Text variant="caption" tone="danger" accessibilityRole="alert" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
      <Input
        label={t('shared.signIn.emailLabel')}
        placeholder={t('shared.signIn.emailPlaceholder')}
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="username"
        ltr
      />
      <View>
        <Input
          label={t('shared.signIn.passwordLabel')}
          value={password}
          onChangeText={setPassword}
          secureTextEntry={!showPassword}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="password"
          textContentType="password"
          ltr
          returnKeyType="go"
          onSubmitEditing={() => void submit()}
        />
        <Button
          label={showPassword ? t('shared.signIn.hidePassword') : t('shared.signIn.showPassword')}
          icon={showPassword ? 'eye-off-outline' : 'eye-outline'}
          variant="ghost"
          size="sm"
          onPress={() => setShowPassword((v) => !v)}
          style={styles.toggle}
        />
      </View>
      <Button label={t('shared.signIn.signInButton')} variant="electric" size="lg" loading={busy} disabled={!valid} onPress={submit} fullWidth />
      <Text variant="caption">{t('shared.signIn.emailHint')}</Text>
      <Button
        label={t('shared.signIn.forgotPassword')}
        variant="ghost"
        size="sm"
        onPress={() => void Linking.openURL(`${config.traderWebUrl}/forgot-password`).catch(() => undefined)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  toggle: { alignSelf: 'flex-end' },
});
