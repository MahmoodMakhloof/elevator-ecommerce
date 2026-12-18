/**
 * OWNER: agent "business-factory-shared" — Business sign-in, after A-Phone → A-Otp
 * (docs/design/montra-v2): the number first, then the 6-digit WhatsApp code.
 *
 * Primary: phone + WhatsApp code (core usePhoneOtp with audience="business", so an
 * unknown number gets a clear "no business account" message instead of silently
 * creating a customer account). Secondary (a text link under the number): email +
 * password for accounts with no verified phone yet (authApi.login, client:'app');
 * right after it we offer to link a phone so next time is passwordless. Business
 * accounts are created after a join application («انضم كتاجر», (auth)/join), so a
 * link to it is always on the number step. The entry gate (app/index.tsx) then
 * picks trader or factory mode from the role.
 * One primary per step (premium ق١): «أرسل الرمز على واتساب» · «تأكيد» · «دخول».
 */

import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Button, OTP_CODE_LENGTH, Text, useI18n, useMarketCopy, usePhoneOtp, useSession, useTheme } from '@montra/core';
import { confirmAction } from '../../src/features/shared/confirm';
import { EmailSignInForm, type PasswordSession } from '../../src/features/shared/EmailSignInForm';
import { LegalLinks } from '../../src/features/account/LegalLinks';
import { AuthHeading, AuthLayout, AuthLink, OtpPanel, PhoneField, PrivacyLine, useHardwareBack } from '../../src/features/account/auth/AuthKit';

type Method = 'phone' | 'email';

export default function BusinessSignInScreen() {
  const theme = useTheme();
  const { t, locale, locales, dir, setLocale } = useI18n();
  const { t: mt } = useMarketCopy();
  const [method, setMethod] = useState<Method>('phone');
  const signIn = useSession((s) => s.signIn);
  const otp = usePhoneOtp({
    audience: 'business',
    noAccountMessage: t('shared.signIn.noAccount'),
    // An account with no business access (403 NO_BUSINESS_ACCESS) gets the friendly
    // screens: providers → "your account is in the Montra app", customers → "this app is for businesses".
    onNoBusinessAccess: (kind) =>
      router.push({ pathname: '/unsupported', params: { kind: kind === 'PROVIDER' ? 'provider' : 'customer' } }),
  });

  // Ask before storing the session: once signed in, the (auth) layout redirects away.
  const afterPassword = async (session: PasswordSession) => {
    const link =
      !session.user.loginPhone &&
      (await confirmAction({
        title: t('shared.signIn.linkPhoneTitle'),
        message: t('shared.signIn.linkPhoneBody'),
        confirmLabel: t('shared.signIn.linkPhoneNow'),
        cancelLabel: t('shared.signIn.later'),
      }));
    await signIn({ token: session.token, user: session.user, traderProfile: session.traderProfile });
    // link-phone falls back to "/" when there is nothing to go back to.
    router.replace(link ? '/account/link-phone' : '/');
  };

  const confirm = async (code?: string) => {
    if ((code ?? otp.code).length !== OTP_CODE_LENGTH) return;
    const session = await otp.verify({ code });
    if (session) router.replace('/');
  };

  const backToNumber = () => {
    otp.setStep('phone');
    otp.setCode('');
    otp.setError(null);
  };

  // Android back: the code step and the email form go back to the number.
  useHardwareBack(() => {
    if (method === 'email') {
      setMethod('phone');
      return true;
    }
    if (otp.step !== 'code') return false;
    backToNumber();
    return true;
  });

  const switchLanguage = () => {
    const other = locales.find((l) => l.code !== locale);
    if (!other) return;
    const apply = () => void setLocale(other.code);
    if (other.dir !== dir) {
      Alert.alert(t('common.language'), t('common.languageChangeRestart'), [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('common.confirm'), onPress: apply },
      ]);
    } else apply();
  };

  const languageButton =
    locales.length > 1 ? (
      <Pressable
        onPress={switchLanguage}
        accessibilityRole="button"
        accessibilityLabel={t('common.language')}
        style={[styles.lang, { borderColor: theme.colors.borderStrong, borderRadius: theme.radius.md, backgroundColor: theme.colors.card }]}
      >
        <Text variant="label" style={styles.langText}>
          {locales.find((l) => l.code !== locale)?.name ?? ''}
        </Text>
      </Pressable>
    ) : null;

  if (method === 'email') {
    return (
      <AuthLayout onBack={() => setMethod('phone')} headerEnd={languageButton}>
        <AuthHeading title={t('shared.auth.emailTitle')} body={t('shared.auth.emailBody')} />
        <EmailSignInForm onAuthenticated={afterPassword} />
      </AuthLayout>
    );
  }

  if (otp.step === 'code') {
    const fullPhone = otp.cleanPhone.startsWith('+') ? otp.cleanPhone : `+${otp.dial} ${otp.cleanPhone.replace(/^0+/, '')}`;
    return (
      <AuthLayout
        onBack={backToNumber}
        step={{ n: 2, total: 2 }}
        footer={
          <Button
            label={t('shared.auth.confirm')}
            size="lg"
            fullWidth
            loading={otp.busy}
            disabled={otp.code.length !== OTP_CODE_LENGTH}
            onPress={() => void confirm()}
          />
        }
      >
        <OtpPanel
          phone={fullPhone}
          sentBy={otp.sentBy}
          code={otp.code}
          onCode={(v) => {
            otp.setCode(v);
            if (otp.error) otp.setError(null);
          }}
          onComplete={(code) => void confirm(code)}
          error={otp.error}
          resendIn={otp.resendIn}
          busy={otp.busy}
          onResend={() => void otp.send(otp.sentBy)}
          smsAvailable={otp.smsAvailable}
          onSms={() => void otp.send('sms')}
          onEdit={backToNumber}
        />
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      headerEnd={languageButton}
      step={{ n: 1, total: 2 }}
      footer={
        <>
          <PrivacyLine text={mt('shared.auth.privacy')} />
          <Button label={t('common.auth.sendCode')} size="lg" fullWidth loading={otp.busy} disabled={!otp.canSend} onPress={() => void otp.send()} />
        </>
      }
    >
      {/* The app's name above the title, as the customer welcome does (the screen had no brand mark). */}
      <Text style={[styles.brand, { color: theme.colors.action }]} accessibilityRole="header">
        {t('nav.signIn.title')}
      </Text>
      <AuthHeading title={t('shared.auth.phoneTitle')} body={t('shared.auth.phoneBody')} />
      <PhoneField
        label={t('shared.auth.phoneLabel')}
        hint={t('shared.auth.phoneHint')}
        countries={otp.countries}
        countryCode={otp.countryCode}
        onCountry={otp.setCountryCode}
        value={otp.phone}
        onChange={(v) => {
          otp.setPhone(v);
          if (otp.error) otp.setError(null);
        }}
        error={otp.error}
        onSubmit={() => otp.canSend && void otp.send()}
      />
      {/* Secondary method: a text link, so «أرسل الرمز» stays the only primary here. */}
      <AuthLink label={t('shared.auth.useEmail')} icon="mail-outline" onPress={() => setMethod('email')} />
      <View style={[styles.join, { borderTopColor: theme.colors.divider }]}>
        <Text variant="caption" tone="muted">
          {t('shared.auth.joinPrompt')}
        </Text>
        {/* In-app join form (ACCOUNT): phone proven by OTP, then «تحت المراجعة». */}
        <AuthLink label={t('shared.auth.joinLink')} icon="storefront-outline" onPress={() => router.push('/(auth)/join')} />
      </View>
      <LegalLinks withDeletion />
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  lang: { minHeight: 44, paddingHorizontal: 12, borderWidth: 1.5, justifyContent: 'center' },
  langText: { fontSize: 13, fontWeight: '500' },
  brand: { fontSize: 22, fontWeight: '700', lineHeight: 30 },
  join: { borderTopWidth: 1, paddingTop: 16, gap: 4 },
});
