/**
 * Change the password — the trader portal's Settings › Security flow:
 * PATCH /auth/change-password { currentPassword, newPassword }
 * (authApi.changePassword). Same rules as the portal: 8+ characters, confirm
 * must match, must differ from the current one. A wrong current password is a
 * 401 that must not sign the user out (holdSessionWhile); success revokes
 * every session, so the app signs in again with the new password.
 *
 * Only for accounts with an email (the only way to sign in with a password).
 */

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { authApi, Button, Card, isApiError, SectionHeader, Text, toast, useI18n, useSession, useTheme } from '@montra/core';
import { classifyCredentialError, PASSWORD_MIN, passwordFormIssues, passwordStrength, type PasswordField, type PasswordIssue } from './credentials';
import { PasswordInput } from './PasswordInput';
import { changeCredentialsAndRenew } from './renewSession';

type Errors = Partial<Record<PasswordField, string>>;

export function PasswordCard() {
  const { t } = useI18n();
  const theme = useTheme();
  const email = useSession((s) => s.user?.email ?? null);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!email) return null;

  const issueText = (issue: PasswordIssue): string =>
    issue === 'tooShort'
      ? t('shared.settings.passwordTooShort', { min: PASSWORD_MIN })
      : issue === 'mismatch'
        ? t('shared.settings.passwordMismatch')
        : issue === 'same'
          ? t('shared.settings.passwordSame')
          : t('shared.settings.fieldRequired');

  const strength = next ? passwordStrength(next) : null;
  const strengthColor =
    strength === 'strong' ? theme.colors.success : strength === 'fair' ? theme.colors.warning : theme.colors.danger;
  const strengthSteps = strength === 'strong' ? 3 : strength === 'fair' ? 2 : 1;

  const clear = (field: PasswordField) => {
    setFormError(null);
    setErrors((e) => (e[field] ? { ...e, [field]: undefined } : e));
  };

  const submit = async () => {
    if (busy) return;
    setFormError(null);
    const issues = passwordFormIssues({ current, next, confirm });
    const found: Errors = {};
    (Object.keys(issues) as PasswordField[]).forEach((f) => {
      const issue = issues[f];
      if (issue) found[f] = issueText(issue);
    });
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setBusy(true);
    try {
      const outcome = await changeCredentialsAndRenew(
        () => authApi.changePassword({ currentPassword: current, newPassword: next }),
        () => ({ email, password: next }),
      );
      if (outcome === 'signedOut') {
        toast.info(t('shared.settings.changedSignInAgain'));
        return;
      }
      setCurrent('');
      setNext('');
      setConfirm('');
      toast.success(t('shared.settings.passwordChanged'));
    } catch (err) {
      const kind = isApiError(err) ? classifyCredentialError(err.status, err.message) : 'other';
      if (kind === 'wrongPassword') setErrors({ current: t('shared.settings.currentPasswordWrong') });
      else if (kind === 'network') setFormError(t('common.errors.network'));
      else if (kind === 'tooMany') setFormError(t('shared.signIn.tooManyAttempts'));
      else setFormError(t('shared.settings.saveFailed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card style={styles.card}>
      <SectionHeader title={t('shared.settings.securityTitle')} />
      <Text variant="caption">{t('shared.settings.securityIntro')}</Text>
      <PasswordInput
        label={t('shared.settings.currentPassword')}
        value={current}
        onChangeText={(v) => {
          setCurrent(v);
          clear('current');
        }}
        autoComplete="current-password"
        error={errors.current ?? null}
      />
      <View style={styles.gap}>
        <PasswordInput
          label={t('shared.settings.newPassword')}
          hint={t('shared.settings.passwordHint', { min: PASSWORD_MIN })}
          value={next}
          onChangeText={(v) => {
            setNext(v);
            clear('next');
          }}
          autoComplete="new-password"
          error={errors.next ?? null}
        />
        {strength ? (
          <View
            style={styles.strength}
            accessible
            accessibilityLabel={t('shared.settings.strengthA11y', { level: t(`shared.settings.strength.${strength}`) })}
          >
            <View style={styles.bars}>
              {[1, 2, 3].map((i) => (
                <View key={i} style={[styles.bar, { backgroundColor: i <= strengthSteps ? strengthColor : theme.colors.muted }]} />
              ))}
            </View>
            <Text variant="small" style={{ color: strengthColor }}>
              {t(`shared.settings.strength.${strength}`)}
            </Text>
          </View>
        ) : null}
      </View>
      <PasswordInput
        label={t('shared.settings.confirmPassword')}
        value={confirm}
        onChangeText={(v) => {
          setConfirm(v);
          clear('confirm');
        }}
        autoComplete="new-password"
        error={errors.confirm ?? null}
        returnKeyType="done"
        onSubmitEditing={() => void submit()}
      />
      {formError ? (
        <View accessibilityLiveRegion="polite">
          <Text variant="caption" tone="danger" accessibilityRole="alert">
            {formError}
          </Text>
        </View>
      ) : null}
      <Button
        label={t('shared.settings.changePassword')}
        variant="outline"
        icon="lock-closed-outline"
        loading={busy}
        disabled={busy || !current || !next || !confirm}
        onPress={() => void submit()}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  gap: { gap: 8 },
  strength: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bars: { flexDirection: 'row', gap: 4, flex: 1 },
  bar: { flex: 1, height: 4, borderRadius: 2 },
});
