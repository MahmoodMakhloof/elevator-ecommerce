/**
 * OWNER: agent "business-factory-shared".
 * Attach a WhatsApp-verified phone to the signed-in account
 * (POST /auth/otp/request, then POST /auth/otp/link) so an email-only trader
 * can sign in with the phone next time. Same two steps and LTR phone row as
 * core's PhoneOtpForm, which only signs in and cannot link.
 */

import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  apiErrorMessage,
  authApi,
  Button,
  CountryPicker,
  detectCountry,
  getCountries,
  Input,
  isApiError,
  normalizeDigits,
  Text,
  toast,
  useI18n,
  useSession,
  type Country,
} from '@montra/core';

const CODE_LENGTH = 6;

export function PhoneLinkForm({ onLinked }: { onLinked: (phone: string) => void }) {
  const { t } = useI18n();
  const refreshMe = useSession((s) => s.refreshMe);
  const [countries, setCountries] = useState<Country[]>([]);
  const [countryCode, setCountryCode] = useState('EG');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);

  useEffect(() => {
    let alive = true;
    Promise.all([getCountries(true), detectCountry().catch(() => null)])
      .then(([list, geo]) => {
        if (!alive) return;
        setCountries(list);
        if (geo?.detected && list.some((c) => c.code === geo.detected)) setCountryCode(geo.detected);
      })
      .catch(() => undefined); // typing "+<code>" still works without the picker
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  const cleanPhone = normalizeDigits(phone).replace(/[^\d+]/g, '');

  const send = async () => {
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      const r = await authApi.requestOtp(cleanPhone, countryCode);
      setStep('code');
      setResendIn(r.resendInSeconds);
      toast.success(t('common.auth.codeSent'));
    } catch (err) {
      setError(apiErrorMessage(err, t('common.auth.sendFailed')));
    } finally {
      setBusy(false);
    }
  };

  const link = async () => {
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      const res = await authApi.linkPhone({ phone: cleanPhone, countryCode, code });
      await refreshMe().catch(() => undefined);
      onLinked(res.phone);
    } catch (err) {
      // 409: the number already signs another account in.
      setError(isApiError(err) && err.status === 409 ? t('shared.linkPhone.inUse') : apiErrorMessage(err, t('shared.linkPhone.failed')));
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
      {step === 'phone' ? (
        <>
          <Text variant="label">{t('common.auth.phoneLabel')}</Text>
          <View style={styles.phoneRow}>
            <CountryPicker countries={countries} value={countryCode} onChange={setCountryCode} mode="dial" />
            <Input
              containerStyle={styles.flex}
              value={phone}
              onChangeText={setPhone}
              placeholder={t('common.auth.phonePlaceholder')}
              keyboardType="phone-pad"
              autoComplete="tel"
              ltr
              accessibilityLabel={t('common.auth.phoneLabel')}
            />
          </View>
          <Button
            label={t('common.auth.sendCode')}
            variant="electric"
            icon="logo-whatsapp"
            loading={busy}
            disabled={cleanPhone.length < 6}
            onPress={send}
            fullWidth
          />
        </>
      ) : (
        <>
          <Input
            label={t('common.auth.codeLabel')}
            hint={t('common.auth.codeHint')}
            value={code}
            onChangeText={(v) => setCode(normalizeDigits(v).replace(/\D/g, '').slice(0, CODE_LENGTH))}
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            autoComplete="sms-otp"
            maxLength={CODE_LENGTH}
            autoFocus
            ltr
            inputStyle={styles.code}
          />
          <Button
            label={t('shared.linkPhone.linkButton')}
            variant="electric"
            loading={busy}
            disabled={code.length !== CODE_LENGTH}
            onPress={link}
            fullWidth
          />
          <View style={styles.links}>
            <Button label={t('common.auth.changeNumber')} variant="ghost" size="sm" onPress={() => setStep('phone')} />
            <Button
              label={resendIn > 0 ? t('common.auth.resendIn', { seconds: resendIn }) : t('common.auth.resend')}
              variant="ghost"
              size="sm"
              disabled={resendIn > 0 || busy}
              onPress={send}
            />
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  phoneRow: { flexDirection: 'row', direction: 'ltr', gap: 8, alignItems: 'flex-start' },
  flex: { flex: 1 },
  code: { fontSize: 24, letterSpacing: 8, textAlign: 'center' },
  links: { flexDirection: 'row', justifyContent: 'space-between' },
});
