/**
 * Sign in (or sign up) with a mobile number and a 6-digit code sent on
 * WhatsApp — the mobile twin of frontend-client/components/market/PhoneOtpLogin.tsx.
 * No password, no email; works for any Arab number and for an expatriate's
 * foreign number typed with "+".
 *
 * Shared by both apps' sign-in screens (which add branding around it).
 */

import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import * as authApi from '../api/auth';
import type { AuthSession } from '../api/auth';
import type { Country } from '../api/geo';
import { apiErrorMessage, isApiError } from '../api/http';
import { normalizeDigits } from '../format';
import { detectCountry, getCountries } from '../hooks/useGeo';
import { useI18n } from '../i18n/I18nProvider';
import { Button } from '../ui/Button';
import { CountryPicker } from '../ui/CountryPicker';
import { Input } from '../ui/Input';
import { Text } from '../ui/Text';
import { toast } from '../ui/Toast';
import { useSession } from './session';

export interface PhoneOtpFormProps {
  /** Called after the session is stored. */
  onSignedIn: (session: AuthSession) => void;
  /** Show the "your name (first time)" field. Customers yes; business accounts already exist. */
  askName?: boolean;
  /** Preselected dial-code country before detection finishes. */
  defaultCountry?: string;
  /** 'business': an unknown number is refused (404) instead of creating a customer account. */
  audience?: 'customer' | 'business';
  /**
   * Message to show for the business-app 404 (no account with this number).
   * Defaults to the API's message.
   */
  noAccountMessage?: string;
}

const CODE_LENGTH = 6;

export function PhoneOtpForm({
  onSignedIn,
  askName = true,
  defaultCountry = 'EG',
  audience,
  noAccountMessage,
}: PhoneOtpFormProps) {
  const { t, locale } = useI18n();
  const signIn = useSession((s) => s.signIn);
  const [countries, setCountries] = useState<Country[]>([]);
  const [countryCode, setCountryCode] = useState(defaultCountry);
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);
  // SMS fallback: offered after the cooldown when the API has it configured.
  const [smsAvailable, setSmsAvailable] = useState(false);
  const [sentBy, setSentBy] = useState<authApi.OtpChannel>('whatsapp');

  useEffect(() => {
    let alive = true;
    Promise.all([getCountries(true), detectCountry().catch(() => null)])
      .then(([list, geo]) => {
        if (!alive) return;
        setCountries(list);
        if (geo?.detected && list.some((c) => c.code === geo.detected)) setCountryCode(geo.detected);
      })
      .catch(() => {
        // The picker stays on the default; typing "+<code>" still works.
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  const dial = countries.find((c) => c.code === countryCode)?.dialCode ?? '';
  const cleanPhone = normalizeDigits(phone).replace(/[^\d+]/g, '');

  const send = async (channel?: authApi.OtpChannel) => {
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      const r = await authApi.requestOtp(cleanPhone, countryCode, channel);
      setStep('code');
      setResendIn(r.resendInSeconds);
      setSmsAvailable(!!r.smsAvailable);
      const via = r.channel ?? 'whatsapp';
      setSentBy(via);
      toast.success(via === 'sms' ? t('common.auth.codeSentSms') : t('common.auth.codeSent'));
    } catch (err) {
      setError(apiErrorMessage(err, isApiError(err) && err.status === 0 ? t('common.errors.network') : t('common.auth.sendFailed')));
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      const session = await authApi.verifyOtp({
        phone: cleanPhone,
        countryCode,
        code,
        name: askName && name.trim() ? name.trim() : undefined,
        locale,
        ...(audience ? { audience } : {}),
      });
      await signIn(session);
      onSignedIn(session);
    } catch (err) {
      if (audience === 'business' && isApiError(err) && err.status === 404 && noAccountMessage) {
        setError(noAccountMessage);
        return;
      }
      setError(apiErrorMessage(err, isApiError(err) && err.status === 0 ? t('common.errors.network') : t('common.auth.verifyFailed')));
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
          {/* Dial code then number always read left-to-right, even in Arabic. */}
          <View style={styles.phoneRow}>
            <CountryPicker countries={countries} value={countryCode} onChange={setCountryCode} mode="dial" />
            <Input
              containerStyle={styles.flex}
              value={phone}
              onChangeText={setPhone}
              placeholder={t('common.auth.phonePlaceholder')}
              keyboardType="phone-pad"
              textContentType="telephoneNumber"
              autoComplete="tel"
              autoFocus
              ltr
              accessibilityLabel={t('common.auth.phoneLabel')}
              returnKeyType="send"
              onSubmitEditing={() => cleanPhone.length >= 6 && void send()}
            />
          </View>
          {dial ? <Text variant="caption">{t('common.auth.phoneHint', { dial })}</Text> : null}
          <Button
            label={t('common.auth.sendCode')}
            variant="electric"
            size="lg"
            icon="logo-whatsapp"
            loading={busy}
            disabled={cleanPhone.length < 6}
            onPress={() => void send()}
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
          {askName ? (
            <Input label={t('common.auth.nameLabel')} hint={t('common.auth.nameHint')} value={name} onChangeText={setName} maxLength={100} autoComplete="name" />
          ) : null}
          <Button
            label={t('common.auth.verify')}
            variant="electric"
            size="lg"
            loading={busy}
            disabled={code.length !== CODE_LENGTH}
            onPress={verify}
            fullWidth
          />
          <View style={styles.links}>
            <Button label={t('common.auth.changeNumber')} variant="ghost" size="sm" onPress={() => setStep('phone')} />
            <Button
              label={resendIn > 0 ? t('common.auth.resendIn', { seconds: resendIn }) : t('common.auth.resend')}
              variant="ghost"
              size="sm"
              disabled={resendIn > 0 || busy}
              onPress={() => void send()}
            />
          </View>
          {smsAvailable && sentBy !== 'sms' && resendIn <= 0 ? (
            <Button label={t('common.auth.sendSms')} variant="outline" size="sm" icon="chatbox-ellipses-outline" disabled={busy} onPress={() => void send('sms')} fullWidth />
          ) : null}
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
