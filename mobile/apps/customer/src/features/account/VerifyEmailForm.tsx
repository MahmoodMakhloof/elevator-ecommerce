/**
 * «أدخل رمز التحقق المرسل لبريدك» (security audit 2026-12-07): an email
 * sign-up proves its address with the 6-digit code the API emailed
 * (POST /auth/email/verify, new code: POST /auth/email/resend). Nothing else
 * waits for it except linking a sign-in phone. `onDone` runs after a verified
 * code (or at once when there is nothing to verify); `onLater` skips.
 */

import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Button, OtpInput, Text, authApi, isApiError, toast, useI18n, useSession, useTheme } from '@montra/core';

export function VerifyEmailForm({ onDone, onLater }: { onDone?: () => void; onLater?: () => void }) {
  const theme = useTheme();
  const { t } = useI18n();
  const user = useSession((s) => s.user);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(60);
  const done = useRef(false);
  const hidden = !user?.email || !!user.emailVerifiedAt;

  useEffect(() => {
    if (resendIn <= 0) return;
    const id = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [resendIn]);

  useEffect(() => {
    if (hidden && onDone && !done.current) {
      done.current = true;
      onDone();
    }
  }, [hidden, onDone]);

  if (hidden) return null;

  const message = (err: unknown, fallback: string) =>
    isApiError(err) && typeof (err.body as { message?: unknown } | undefined)?.message === 'string'
      ? String((err.body as { message: string }).message)
      : fallback;

  const verify = async (value = code) => {
    if (value.length !== 6 || busy) return;
    setBusy(true);
    setError(null);
    try {
      await authApi.verifyEmail(value);
      await useSession.getState().refreshMe().catch(() => undefined);
      toast.success(t('onboarding.email.verifyDone'));
      if (onDone && !done.current) {
        done.current = true;
        onDone();
      }
    } catch (err) {
      setError(message(err, t('onboarding.email.verifyFailed')));
      setCode('');
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    if (resendIn > 0 || busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await authApi.resendEmailCode();
      setResendIn(r.resendInSeconds ?? 60);
      toast.success(t('onboarding.email.verifyResent'));
    } catch (err) {
      setError(message(err, t('common.errors.server')));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.wrap}>
      <Text variant="title">{t('onboarding.email.verifyTitle')}</Text>
      <Text variant="caption">{t('onboarding.email.verifyBody', { email: user?.email ?? '' })}</Text>
      <OtpInput
        value={code}
        onChange={(v) => {
          setCode(v);
          if (error) setError(null);
        }}
        onComplete={(v) => void verify(v)}
        accessibilityLabel={t('onboarding.email.verifyCodeA11y')}
        error={!!error}
      />
      {error ? (
        <View style={[styles.alert, { backgroundColor: theme.colors.dangerSoft, borderRadius: theme.radius.md }]}>
          <Text variant="caption" tone="danger" accessibilityRole="alert" accessibilityLiveRegion="polite">
            {error}
          </Text>
        </View>
      ) : null}
      <Button label={t('onboarding.email.verifyButton')} size="lg" fullWidth loading={busy} disabled={code.length !== 6} onPress={() => void verify()} />
      <Pressable
        onPress={() => void resend()}
        disabled={resendIn > 0 || busy}
        accessibilityRole="button"
        accessibilityState={{ disabled: resendIn > 0 || busy }}
        style={styles.link}
      >
        <Text variant="label" tone={resendIn > 0 ? 'muted' : 'link'} center>
          {resendIn > 0 ? t('onboarding.email.verifyResendIn', { seconds: resendIn }) : t('onboarding.email.verifyResend')}
        </Text>
      </Pressable>
      {onLater ? (
        <Pressable onPress={onLater} accessibilityRole="button" style={styles.link}>
          <Text variant="label" tone="link" center>
            {t('onboarding.email.verifyLater')}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  alert: { padding: 12 },
  link: { minHeight: 44, justifyContent: 'center' },
});
