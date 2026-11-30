/**
 * Self-service account deletion (App Store 5.1.1(v), Google Play account
 * deletion policy), shared by both apps' account screens. Mobile twin of
 * frontend-client/components/account/DeleteAccountCard.tsx.
 *
 * Flow: GET /auth/me/deletion shows what blocks it (open orders, wallet
 * balance, a trader's assigned orders…) and what happens; the user confirms
 * with a code sent to the sign-in phone (or the password of an email-only
 * account) and by typing the confirm word; POST /auth/me/delete anonymizes the
 * account server-side; the local session is then cleared.
 */

import { useEffect, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import * as authApi from '../api/auth';
import { apiErrorMessage } from '../api/http';
import { normalizeDigits } from '../format';
import { useApi } from '../hooks/useApi';
import { useI18n } from '../i18n/I18nProvider';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { ErrorState } from '../ui/ErrorState';
import { Input } from '../ui/Input';
import { Loading } from '../ui/Loading';
import { Text } from '../ui/Text';
import { toast } from '../ui/Toast';
import { useSession } from './session';

export interface DeleteAccountFormProps {
  /** 'business' explains the trader-side effects (offers withdrawn, no new requests). */
  audience?: 'customer' | 'business';
  /** Opens the public explanation page (`/account/delete` on the storefront). */
  onLearnMore?: () => void;
  /** Called after the account is gone and the local session is cleared. */
  onDeleted?: () => void;
}

const CODE_LENGTH = 6;

export function DeleteAccountForm({ audience = 'customer', onLearnMore, onDeleted }: DeleteAccountFormProps) {
  const { t } = useI18n();
  const signOut = useSession((s) => s.signOut);
  const { data: preview, error, loading, reload, setData } = useApi((signal) => {
    void signal;
    return authApi.accountDeletionPreview();
  }, []);
  const [busy, setBusy] = useState(false);
  const [codeSent, setCodeSent] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const [smsAvailable, setSmsAvailable] = useState(false);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmText, setConfirmText] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  if (loading) return <Loading />;
  if (error || !preview) return <ErrorState error={error} onRetry={reload} />;

  const blockers = preview.issues.filter((i) => i.severity === 'BLOCK');
  const warnings = preview.issues.filter((i) => i.severity === 'WARN');
  const confirmWord = t('common.deleteAccount.confirmWord');
  const confirmed = confirmText.trim().toUpperCase() === confirmWord.toUpperCase();
  const credentialOk = preview.confirmWith === 'otp' ? code.length === CODE_LENGTH : password.length > 0;

  const sendCode = async (channel?: authApi.OtpChannel) => {
    if (busy) return;
    setBusy(true);
    setFormError(null);
    try {
      const r = await authApi.sendAccountDeletionCode(channel);
      setCodeSent(true);
      setResendIn(r.resendInSeconds);
      setSmsAvailable(!!r.smsAvailable);
      toast.success(r.channel === 'sms' ? t('common.auth.codeSentSms') : t('common.auth.codeSent'));
    } catch (err) {
      setFormError(apiErrorMessage(err, t('common.auth.sendFailed')));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    setFormError(null);
    try {
      await authApi.deleteAccount(preview.confirmWith === 'otp' ? { code } : { password });
      await signOut();
      toast.success(t('common.deleteAccount.deleted'));
      onDeleted?.();
    } catch (err) {
      setFormError(apiErrorMessage(err, t('common.deleteAccount.failed')));
      // A blocker may have appeared since the preview (a new order).
      authApi.accountDeletionPreview().then(setData).catch(() => undefined);
    } finally {
      setBusy(false);
    }
  };

  const askAndRemove = () =>
    Alert.alert(t('common.deleteAccount.confirmTitle'), t('common.deleteAccount.confirmBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('common.deleteAccount.submit'), style: 'destructive', onPress: () => void remove() },
    ]);

  return (
    <View style={styles.wrap}>
      <Card style={styles.card}>
        <Text variant="body">{t(audience === 'business' ? 'common.deleteAccount.introBusiness' : 'common.deleteAccount.intro')}</Text>
        <Text variant="caption">{t('common.deleteAccount.kept')}</Text>
        {onLearnMore ? <Button label={t('common.deleteAccount.learnMore')} variant="ghost" size="sm" icon="open-outline" onPress={onLearnMore} /> : null}
      </Card>

      {blockers.length > 0 ? (
        <Card style={styles.card}>
          <Text variant="bodyStrong" tone="danger" accessibilityRole="header">
            {t('common.deleteAccount.blockedTitle')}
          </Text>
          {blockers.map((b) => (
            <Text key={b.code} variant="caption" tone="danger">
              • {b.message}
            </Text>
          ))}
        </Card>
      ) : null}

      {warnings.length > 0 ? (
        <Card style={styles.card}>
          <Text variant="bodyStrong">{t('common.deleteAccount.warningsTitle')}</Text>
          {warnings.map((w) => (
            <Text key={w.code} variant="caption">
              • {w.message}
            </Text>
          ))}
        </Card>
      ) : null}

      {formError ? (
        <Text variant="caption" tone="danger" accessibilityRole="alert" accessibilityLiveRegion="polite">
          {formError}
        </Text>
      ) : null}

      {preview.canDelete ? (
        <Card style={styles.card}>
          {preview.confirmWith === 'otp' ? (
            <>
              <Text variant="label">{t('common.deleteAccount.codeTitle', { phone: preview.phone ?? '' })}</Text>
              {!codeSent ? (
                <Button label={t('common.deleteAccount.sendCode')} variant="outline" icon="logo-whatsapp" loading={busy} onPress={() => void sendCode()} />
              ) : (
                <>
                  <Input
                    label={t('common.auth.codeLabel')}
                    value={code}
                    onChangeText={(v) => setCode(normalizeDigits(v).replace(/\D/g, '').slice(0, CODE_LENGTH))}
                    keyboardType="number-pad"
                    textContentType="oneTimeCode"
                    autoComplete="sms-otp"
                    maxLength={CODE_LENGTH}
                    ltr
                    inputStyle={styles.code}
                  />
                  <Button
                    label={resendIn > 0 ? t('common.auth.resendIn', { seconds: resendIn }) : t('common.auth.resend')}
                    variant="ghost"
                    size="sm"
                    disabled={resendIn > 0 || busy}
                    onPress={() => void sendCode()}
                  />
                  {smsAvailable && resendIn <= 0 ? (
                    <Button label={t('common.auth.sendSms')} variant="ghost" size="sm" icon="chatbox-ellipses-outline" disabled={busy} onPress={() => void sendCode('sms')} />
                  ) : null}
                </>
              )}
            </>
          ) : (
            <Input
              label={t('common.deleteAccount.passwordLabel')}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete="current-password"
              textContentType="password"
            />
          )}
          <Input
            label={t('common.deleteAccount.confirmLabel', { word: confirmWord })}
            value={confirmText}
            onChangeText={setConfirmText}
            autoCapitalize="characters"
            autoCorrect={false}
          />
          <Button
            label={t('common.deleteAccount.submit')}
            variant="destructive"
            icon="trash-outline"
            loading={busy}
            disabled={!confirmed || !credentialOk}
            onPress={askAndRemove}
            fullWidth
          />
        </Card>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  card: { gap: 8 },
  code: { fontSize: 22, letterSpacing: 8, textAlign: 'center' },
});
