/**
 * Change the sign-in email — the trader portal's Settings › Account flow:
 * PATCH /auth/me { email, currentPassword } (authApi.changeEmail). The current
 * password is the confirmation the server requires; it also emails a notice to
 * the previous address. The change revokes every session, so the app signs in
 * again with the new email right after (renewSession.ts).
 *
 * Only for accounts that have an email: an account created by WhatsApp sign-in
 * has no email and no password it knows, so the server could not confirm the
 * change; it gets a short note instead.
 */

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { authApi, Button, Card, Input, isApiError, SectionHeader, Text, toast, useI18n, useSession } from '@montra/core';
import { classifyCredentialError, isValidEmail, normalizeEmail } from './credentials';
import { PasswordInput } from './PasswordInput';
import { changeCredentialsAndRenew } from './renewSession';

export function EmailCard() {
  const { t } = useI18n();
  const savedEmail = useSession((s) => s.user?.email ?? null);
  const refreshMe = useSession((s) => s.refreshMe);
  const [email, setEmail] = useState(savedEmail ?? '');
  const [password, setPassword] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!savedEmail) {
    return (
      <Card style={styles.card}>
        <SectionHeader title={t('shared.settings.emailTitle')} />
        <Text variant="caption">{t('shared.settings.noEmailHint')}</Text>
      </Card>
    );
  }

  const next = normalizeEmail(email);
  const changed = next !== normalizeEmail(savedEmail);

  const submit = async () => {
    if (busy) return;
    setFormError(null);
    setEmailError(null);
    setPasswordError(null);
    if (!isValidEmail(next)) {
      setEmailError(t('shared.settings.emailInvalid'));
      return;
    }
    if (!password) {
      setPasswordError(t('shared.settings.currentPasswordRequired'));
      return;
    }
    setBusy(true);
    try {
      const outcome = await changeCredentialsAndRenew(
        () => authApi.changeEmail({ email: next, currentPassword: password }),
        () => ({ email: next, password }),
      );
      if (outcome === 'signedOut') {
        toast.info(t('shared.settings.changedSignInAgain'));
        return;
      }
      setPassword('');
      setEmail(next);
      await refreshMe().catch(() => undefined);
      toast.success(t('shared.settings.emailChanged'));
    } catch (err) {
      const kind = isApiError(err) ? classifyCredentialError(err.status, err.message) : 'other';
      if (kind === 'wrongPassword') setPasswordError(t('shared.settings.currentPasswordWrong'));
      else if (kind === 'emailTaken') setEmailError(t('shared.settings.emailTaken'));
      else if (kind === 'network') setFormError(t('common.errors.network'));
      else if (kind === 'tooMany') setFormError(t('shared.signIn.tooManyAttempts'));
      else setFormError(t('shared.settings.saveFailed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card style={styles.card}>
      <SectionHeader title={t('shared.settings.emailTitle')} />
      <Text variant="caption">{t('shared.settings.emailIntro')}</Text>
      <Input
        label={t('shared.settings.email')}
        value={email}
        onChangeText={(v) => {
          setEmail(v);
          setEmailError(null);
        }}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        ltr
        error={emailError}
      />
      {changed ? (
        <PasswordInput
          label={t('shared.settings.currentPassword')}
          hint={t('shared.settings.emailPasswordHint')}
          value={password}
          onChangeText={(v) => {
            setPassword(v);
            setPasswordError(null);
          }}
          autoComplete="current-password"
          error={passwordError}
          returnKeyType="done"
          onSubmitEditing={() => void submit()}
        />
      ) : null}
      {formError ? (
        <View accessibilityLiveRegion="polite">
          <Text variant="caption" tone="danger" accessibilityRole="alert">
            {formError}
          </Text>
        </View>
      ) : null}
      <Button
        label={t('shared.settings.changeEmail')}
        variant="outline"
        icon="mail-outline"
        loading={busy}
        disabled={!changed || busy}
        onPress={() => void submit()}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
});
