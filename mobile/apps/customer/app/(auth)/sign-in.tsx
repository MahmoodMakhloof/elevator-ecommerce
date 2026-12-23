/**
 * A-Phone → A-Otp: sign in (or sign up) with a mobile number and a 6-digit code
 * on WhatsApp (core's usePhoneOtp: same API, cooldown and SMS fallback as
 * PhoneOtpForm). Two steps on one screen so the code step can go back to the
 * number without losing it. After the code:
 *   new account, or one without a name yet → A-Profile (step 3) → A-Verify for technicians/companies (step 4);
 *   existing account → finishSignIn (back to the screen that asked, drafts kept).
 * Secondary method: «الدخول بالبريد الإلكتروني» (text button under the number) → (auth)/sign-in-email
 * (email + password sign-in or sign-up, same continuation). Phone stays the default.
 * Params: `returnTo`, `from` (requireAuth), `role` (A-Welcome's answer).
 * Android back is the header button: the code step goes back to the number, the number step closes.
 * A-Phone carries one reassurance line (premium ق١٠), next to the button.
 */

import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import {
  Button,
  CountryPicker,
  Icon,
  OTP_CODE_LENGTH,
  OtpInput,
  Text,
  authApi,
  formatPhone,
  toast,
  useFontFamily,
  useI18n,
  usePhoneOtp,
  useSession,
  useTheme,
  type AuthSession,
  useMarketCopy,
} from '@montra/core';
import { finish, goStep, type FlowParams } from '../../src/features/onboarding/flow';
import { OnboardingHeading, OnboardingLayout } from '../../src/features/onboarding/OnboardingLayout';
import { onboardingTotal, parseRole, useAppRole } from '../../src/features/onboarding/role';
import { openWebPage } from '../../src/features/account/links';
import { useHardwareBack } from '../../src/features/onboarding/useHardwareBack';

export default function SignInScreen() {
  const theme = useTheme();
  const { t, locale, locales, dir, setLocale } = useI18n();
  const { t: mt } = useMarketCopy();
  const c = theme.colors;
  const params = useLocalSearchParams<{ returnTo?: string; from?: string; role?: string }>();
  const flow: FlowParams = { returnTo: params.returnTo, from: params.from };
  const storedRole = useAppRole((s) => s.chosen);
  const role = parseRole(params.role) ?? storedRole;
  const total = onboardingTotal(role);
  const otp = usePhoneOtp();
  const [focused, setFocused] = useState(true);
  const fontFamily = useFontFamily()('600');
  const phoneRef = useRef<TextInput>(null);

  useEffect(() => {
    void useAppRole.getState().hydrate();
  }, []);

  const afterSignIn = (session: AuthSession) => {
    // New here, or opened by the WhatsApp bot or an admin and never given a name.
    if (session.isNewUser || !session.user.name) {
      goStep('profile', flow, role);
      return;
    }
    // An older account that never said who it is keeps the answer just given to «من أنت؟».
    if (role && !session.user.declaredRole) {
      void authApi
        .updateProfile({ declaredRole: role })
        .then(() => useSession.getState().refreshMe())
        .catch(() => undefined);
    }
    toast.success(t('common.auth.welcome', { name: session.user.name }));
    finish(flow);
  };

  const confirm = async (code?: string) => {
    if ((code ?? otp.code).length !== OTP_CODE_LENGTH) return;
    // The role picked on A-Welcome becomes the new account's declaredRole (optional, unverified).
    const session = await otp.verify({ code, declaredRole: role });
    if (session) afterSignIn(session);
  };

  const back = () => {
    if (otp.step === 'code') {
      otp.setStep('phone');
      otp.setCode('');
      otp.setError(null);
      return;
    }
    // Came from A-Welcome: back to the role choice; otherwise close the modal.
    if (params.role) goStep('welcome', flow, role);
    else finish(flow);
  };

  // Android back does what the header button does: code → number (same as «تعديل») → out of the modal.
  useHardwareBack(() => {
    back();
    return true;
  });

  const switchLanguage = () => {
    const other = locales.find((l) => l.code !== locale);
    if (!other) return;
    const apply = () => void setLocale(other.code);
    if (other.dir !== dir) {
      Alert.alert(t('common.language'), t('account.language.restart'), [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('common.confirm'), onPress: apply },
      ]);
    } else apply();
  };

  const minutes = Math.floor(otp.resendIn / 60);
  const seconds = String(otp.resendIn % 60).padStart(2, '0');
  const fullPhone = otp.cleanPhone.startsWith('+') ? otp.cleanPhone : `+${otp.dial} ${otp.cleanPhone.replace(/^0+/, '')}`;

  if (otp.step === 'code') {
    return (
      <OnboardingLayout
        onBack={back}
        step={{ n: 2, total }}
        footer={
          <Button
            label={t('onboarding.otp.confirm')}
            size="lg"
            fullWidth
            loading={otp.busy}
            disabled={otp.code.length !== OTP_CODE_LENGTH}
            onPress={() => void confirm()}
          />
        }
      >
        <OnboardingHeading
          title={t('onboarding.otp.title')}
          body={
            <Text variant="caption" tone="muted">
              {otp.sentBy === 'sms' ? t('onboarding.otp.sentSms') : t('onboarding.otp.sentWhatsapp')}{' '}
              <Text variant="caption" tabular style={[styles.ltr, { color: c.text, fontWeight: '700' }]}>
                {formatPhone(fullPhone) || fullPhone}
              </Text>
              {' · '}
              <Text variant="caption" tone="link" style={styles.bold} onPress={back} accessibilityRole="link">
                {t('onboarding.otp.edit')}
              </Text>
            </Text>
          }
        />
        <OtpInput
          value={otp.code}
          onChange={(v) => {
            otp.setCode(v);
            if (otp.error) otp.setError(null);
          }}
          onComplete={(code) => void confirm(code)}
          accessibilityLabel={t('common.auth.codeLabel')}
          error={!!otp.error}
        />
        {otp.error ? (
          <Text variant="caption" tone="danger" accessibilityRole="alert" accessibilityLiveRegion="polite">
            {otp.error}
          </Text>
        ) : null}
        <View style={styles.resendRow}>
          {otp.resendIn > 0 ? (
            <Text variant="small" tone="muted" accessibilityLiveRegion="polite">
              {t('onboarding.otp.resendIn')}{' '}
              <Text variant="small" tabular style={{ color: c.text, fontWeight: '700' }}>{`${minutes}:${seconds}`}</Text>
            </Text>
          ) : (
            <Pressable onPress={() => void otp.send(otp.sentBy)} disabled={otp.busy} accessibilityRole="button" style={styles.linkBtn}>
              <Text variant="label" tone="link">
                {t('onboarding.otp.resend')}
              </Text>
            </Pressable>
          )}
          {otp.smsAvailable && otp.sentBy !== 'sms' && otp.resendIn <= 0 ? (
            <Pressable onPress={() => void otp.send('sms')} disabled={otp.busy} accessibilityRole="button" style={styles.linkBtn}>
              <Text variant="label" tone="muted">
                {t('onboarding.otp.bySms')}
              </Text>
            </Pressable>
          ) : null}
        </View>
        <View style={[styles.note, { backgroundColor: c.signalSoft, borderRadius: theme.radius.md }]}>
          <Text variant="small" style={{ color: c.signalSoftText }}>
            {t('onboarding.otp.autofill')}
          </Text>
        </View>
      </OnboardingLayout>
    );
  }

  return (
    <OnboardingLayout
      onBack={back}
      backIcon={params.role ? 'back' : 'close'}
      headerEnd={
        <>
          {/* The arrow goes back to «من أنت؟»: the way out of the sign-in stays on this screen too. */}
          {params.role ? (
            <Pressable onPress={() => finish(flow)} accessibilityRole="button" style={styles.later}>
              <Text variant="label" tone="link">
                {t('onboarding.welcome.later')}
              </Text>
            </Pressable>
          ) : null}
          {locales.length > 1 ? (
            <Pressable
              onPress={switchLanguage}
              accessibilityRole="button"
              accessibilityLabel={t('common.language')}
              style={[styles.lang, { borderColor: c.borderStrong, borderRadius: theme.radius.md, backgroundColor: c.card }]}
            >
              <Text variant="label" style={styles.langText}>
                {locales.find((l) => l.code !== locale)?.name ?? ''}
              </Text>
            </Pressable>
          ) : null}
        </>
      }
      step={{ n: 1, total }}
      footer={
        <>
          <View style={styles.privacy}>
            <Icon name="logo-whatsapp" size={18} color={c.whatsapp} />
            <Text variant="small" tone="muted" style={styles.flex}>
              {mt('onboarding.phone.privacy')}
            </Text>
          </View>
          <Button
            label={t('common.auth.sendCode')}
            size="lg"
            fullWidth
            loading={otp.busy}
            disabled={!otp.canSend}
            onPress={() => void otp.send()}
          />
          <Text variant="small" tone="muted" center>
            {t('account.signIn.terms')}{' '}
            <Text variant="small" tone="link" onPress={() => void openWebPage('/terms')} accessibilityRole="link">
              {t('account.signIn.termsLink')}
            </Text>{' '}
            {t('account.signIn.and')}
            <Text variant="small" tone="link" onPress={() => void openWebPage('/privacy')} accessibilityRole="link">
              {t('account.signIn.privacyLink')}
            </Text>
          </Text>
        </>
      }
    >
      <OnboardingHeading title={t('onboarding.phone.title')} body={t('onboarding.phone.body')} />
      <View style={styles.field}>
        <Text variant="label" nativeID="phoneLabel" style={styles.label}>
          {t('onboarding.phone.label')}
        </Text>
        <Pressable
          onPress={() => phoneRef.current?.focus()}
          accessible={false}
          style={[
            styles.phoneBox,
            {
              borderRadius: theme.radius.md,
              backgroundColor: c.card,
              borderColor: otp.error ? c.danger : focused ? c.action : c.borderStrong,
              borderWidth: focused || otp.error ? 2 : 1.5,
            },
          ]}
        >
          <CountryPicker countries={otp.countries} value={otp.countryCode} onChange={otp.setCountryCode} mode="code" />
          <TextInput
            ref={phoneRef}
            value={otp.phone}
            onChangeText={(v) => {
              otp.setPhone(v);
              if (otp.error) otp.setError(null);
            }}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder={t('common.auth.phonePlaceholder')}
            placeholderTextColor={c.textFaint}
            keyboardType="phone-pad"
            textContentType="telephoneNumber"
            autoComplete="tel"
            autoFocus
            accessibilityLabel={t('onboarding.phone.label')}
            accessibilityLabelledBy="phoneLabel"
            returnKeyType="send"
            onSubmitEditing={() => otp.canSend && void otp.send()}
            style={[styles.phoneInput, { color: c.text, includeFontPadding: false }, fontFamily ? { fontFamily, fontWeight: 'normal' } : { fontWeight: '600' }]}
          />
        </Pressable>
        <Text variant="small" tone={otp.error ? 'danger' : 'muted'} accessibilityRole={otp.error ? 'alert' : undefined}>
          {otp.error ?? mt('onboarding.phone.countryHint')}
        </Text>
      </View>
      {/* Secondary method: email + password (sign in or sign up) on its own screen.
          A text button, so «أرسل الرمز» stays the only primary action here. */}
      <Pressable
        onPress={() => goStep('sign-in-email', flow, parseRole(params.role))}
        accessibilityRole="button"
        accessibilityLabel={t('onboarding.phone.useEmail')}
        style={[styles.linkBtn, styles.emailRow]}
      >
        <Icon name="mail-outline" size={20} color={c.actionText} />
        <Text variant="label" tone="link" style={styles.bold}>
          {t('onboarding.phone.useEmail')}
        </Text>
      </Pressable>
    </OnboardingLayout>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  ltr: { writingDirection: 'ltr' },
  bold: { fontWeight: '600' },
  later: { minHeight: 44, minWidth: 44, paddingHorizontal: 8, justifyContent: 'center', alignItems: 'center' },
  lang: { minHeight: 44, paddingHorizontal: 12, borderWidth: 1.5, justifyContent: 'center' },
  langText: { fontSize: 13, fontWeight: '500' },
  field: { gap: 8 },
  label: { fontSize: 13 },
  // The number always reads left-to-right: dial code first, then the digits.
  phoneBox: { height: 56, flexDirection: 'row', direction: 'ltr', alignItems: 'stretch', overflow: 'hidden' },
  phoneInput: { flex: 1, paddingHorizontal: 16, fontSize: 18, letterSpacing: 0.5, writingDirection: 'ltr', textAlign: 'left' },
  privacy: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  resendRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 44 },
  linkBtn: { minHeight: 44, justifyContent: 'center' },
  emailRow: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start' },
  note: { padding: 12 },
});
