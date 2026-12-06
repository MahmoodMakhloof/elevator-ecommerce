/**
 * Sign in (or sign up) with a mobile number and a 6-digit code sent on
 * WhatsApp — the mobile twin of frontend-client/components/market/PhoneOtpLogin.tsx.
 * No password, no email; works for any Arab number and for an expatriate's
 * foreign number typed with "+".
 *
 * Shared by both apps' sign-in screens (which add branding around it).
 */

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { normalizeDigits } from '../format';
import { useI18n } from '../i18n/I18nProvider';
import { Button } from '../ui/Button';
import { CountryPicker } from '../ui/CountryPicker';
import { Input } from '../ui/Input';
import { Text } from '../ui/Text';
import type { AuthSession } from '../api/auth';
import { OTP_CODE_LENGTH as CODE_LENGTH, usePhoneOtp } from './usePhoneOtp';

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
  /** Business app: 403 NO_BUSINESS_ACCESS (see usePhoneOtp). */
  onNoBusinessAccess?: (kind: 'PROVIDER' | 'CUSTOMER') => void;
}

export function PhoneOtpForm({
  onSignedIn,
  askName = true,
  defaultCountry = 'EG',
  audience,
  noAccountMessage,
  onNoBusinessAccess,
}: PhoneOtpFormProps) {
  const { t } = useI18n();
  const otp = usePhoneOtp({ defaultCountry, audience, noAccountMessage, onNoBusinessAccess });
  const { countries, countryCode, setCountryCode, phone, setPhone, code, setCode, step, setStep, busy, error, resendIn, smsAvailable, sentBy, dial, cleanPhone, send } = otp;
  const [name, setName] = useState('');

  const verify = async () => {
    const session = await otp.verify({ name: askName ? name : undefined });
    if (session) onSignedIn(session);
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
