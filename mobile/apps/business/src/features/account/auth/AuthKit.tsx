/**
 * The business app's sign-in and join frame, after the approved references
 * A-Phone / A-Otp / A-Profile (docs/design/montra-v2): a 60 px header (back or
 * close at the start, an optional action at the end), the step bar, a calm
 * 20 px body on `bg`, and the one primary action in the thumb zone. Same
 * shape as the customer app's onboarding so both apps feel like one product.
 */

import { useCallback, useRef, useState, type ReactNode } from 'react';
import { BackHandler, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import {
  CountryPicker,
  Icon,
  OtpInput,
  Rise,
  StepProgress,
  Text,
  formatPhone,
  useFontFamily,
  useI18n,
  useTheme,
  type Country,
} from '@montra/core';

export interface AuthLayoutProps {
  onBack?: () => void;
  backIcon?: 'back' | 'close';
  headerEnd?: ReactNode;
  step?: { n: number; total: number };
  children: ReactNode;
  footer?: ReactNode;
}

export function AuthLayout({ onBack, backIcon = 'back', headerEnd, step, children, footer }: AuthLayoutProps) {
  const theme = useTheme();
  const { t } = useI18n();
  const c = theme.colors;
  return (
    <SafeAreaView edges={['top', 'bottom']} style={[styles.flex, { backgroundColor: c.background }]}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.header}>
          {onBack ? (
            <Pressable
              onPress={onBack}
              accessibilityRole="button"
              accessibilityLabel={backIcon === 'close' ? t('common.a11y.close') : t('common.back')}
              style={styles.iconBtn}
            >
              <Icon name={backIcon === 'close' ? 'close' : 'chevron-back'} size={24} color={c.text} flipRTL={backIcon !== 'close'} />
            </Pressable>
          ) : (
            <View style={styles.iconSpacer} />
          )}
          <View style={styles.flex} />
          {headerEnd}
        </View>
        {step ? <StepProgress step={step.n} total={step.total} style={styles.progress} /> : null}
        <ScrollView style={styles.flex} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <Rise style={styles.gap}>{children}</Rise>
        </ScrollView>
        {footer ? <View style={styles.footer}>{footer}</View> : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** 24/700 title + one 14 px muted line (ق٥ three levels). */
export function AuthHeading({ title, body }: { title: string; body?: ReactNode }) {
  return (
    <View style={styles.heading}>
      <Text variant="title" accessibilityRole="header" style={styles.h1}>
        {title}
      </Text>
      {body ? (
        typeof body === 'string' ? (
          <Text variant="caption" tone="muted">
            {body}
          </Text>
        ) : (
          body
        )
      ) : null}
    </View>
  );
}

/** A text action (≥ 44 tall) that never competes with the primary button. */
export function AuthLink({ label, onPress, icon, muted }: { label: string; onPress: () => void; icon?: 'mail-outline' | 'storefront-outline'; muted?: boolean }) {
  const theme = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={[styles.linkBtn, styles.linkRow]} hitSlop={4}>
      {icon ? <Icon name={icon} size={20} color={muted ? theme.colors.textMuted : theme.colors.actionText} /> : null}
      <Text variant="label" tone={muted ? 'muted' : 'link'} style={styles.medium}>
        {label}
      </Text>
    </Pressable>
  );
}

export interface PhoneFieldProps {
  label: string;
  hint: string;
  countries: Country[];
  countryCode: string;
  onCountry: (code: string) => void;
  value: string;
  onChange: (v: string) => void;
  error?: string | null;
  onSubmit?: () => void;
  disabled?: boolean;
}

/** A-Phone's field: 56 px, dial code first, digits read left-to-right. */
export function PhoneField({ label, hint, countries, countryCode, onCountry, value, onChange, error, onSubmit, disabled }: PhoneFieldProps) {
  const theme = useTheme();
  const { t } = useI18n();
  const c = theme.colors;
  const [focused, setFocused] = useState(true);
  const fontFamily = useFontFamily()('500');
  const ref = useRef<TextInput>(null);
  return (
    <View style={styles.field}>
      <Text variant="label" nativeID="authPhoneLabel" style={styles.label}>
        {label}
      </Text>
      <Pressable
        onPress={() => ref.current?.focus()}
        accessible={false}
        style={[
          styles.phoneBox,
          {
            borderRadius: theme.radius.md,
            backgroundColor: c.card,
            borderColor: error ? c.danger : focused ? c.action : c.borderStrong,
            borderWidth: focused || error ? 2 : 1.5,
          },
        ]}
      >
        <CountryPicker countries={countries} value={countryCode} onChange={onCountry} mode="code" disabled={disabled} />
        <TextInput
          ref={ref}
          value={value}
          onChangeText={onChange}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder={t('common.auth.phonePlaceholder')}
          placeholderTextColor={c.textFaint}
          keyboardType="phone-pad"
          textContentType="telephoneNumber"
          autoComplete="tel"
          autoFocus
          editable={!disabled}
          accessibilityLabel={label}
          accessibilityLabelledBy="authPhoneLabel"
          returnKeyType="send"
          onSubmitEditing={onSubmit}
          style={[styles.phoneInput, { color: c.text, includeFontPadding: false }, fontFamily ? { fontFamily, fontWeight: 'normal' } : { fontWeight: '500' }]}
        />
      </Pressable>
      <Text variant="small" tone={error ? 'danger' : 'muted'} accessibilityRole={error ? 'alert' : undefined}>
        {error ?? hint}
      </Text>
    </View>
  );
}

/** The single reassurance line of A-Phone, next to the primary button (ق١٠). */
export function PrivacyLine({ text }: { text: string }) {
  const theme = useTheme();
  return (
    <View style={styles.privacy}>
      <Icon name="logo-whatsapp" size={20} color={theme.colors.whatsapp} />
      <Text variant="small" tone="muted" style={styles.flex}>
        {text}
      </Text>
    </View>
  );
}

export interface OtpPanelProps {
  /** E.164 or local digits as typed; shown LTR. */
  phone: string;
  sentBy: 'whatsapp' | 'sms';
  code: string;
  onCode: (v: string) => void;
  onComplete: (code: string) => void;
  error?: string | null;
  resendIn: number;
  busy: boolean;
  onResend: () => void;
  smsAvailable: boolean;
  onSms: () => void;
  onEdit: () => void;
}

/** A-Otp: heading with the number and «تعديل», six boxes, resend timer, SMS fallback, autofill note. */
export function OtpPanel({ phone, sentBy, code, onCode, onComplete, error, resendIn, busy, onResend, smsAvailable, onSms, onEdit }: OtpPanelProps) {
  const theme = useTheme();
  const { t } = useI18n();
  const c = theme.colors;
  const minutes = Math.floor(resendIn / 60);
  const seconds = String(resendIn % 60).padStart(2, '0');
  return (
    <>
      <AuthHeading
        title={t('shared.auth.otpTitle')}
        body={
          <Text variant="caption" tone="muted">
            {sentBy === 'sms' ? t('shared.auth.sentSms') : t('shared.auth.sentWhatsapp')}{' '}
            <Text variant="caption" tabular style={[styles.ltr, { color: c.text, fontWeight: '700' }]}>
              {formatPhone(phone) || phone}
            </Text>
            {' · '}
            <Text variant="caption" tone="link" style={styles.medium} onPress={onEdit} accessibilityRole="link">
              {t('shared.auth.edit')}
            </Text>
          </Text>
        }
      />
      <OtpInput value={code} onChange={onCode} onComplete={onComplete} accessibilityLabel={t('common.auth.codeLabel')} error={!!error} />
      {error ? (
        <Text variant="caption" tone="danger" accessibilityRole="alert" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
      <View style={styles.resendRow}>
        {resendIn > 0 ? (
          <Text variant="small" tone="muted" accessibilityLiveRegion="polite">
            {t('shared.auth.resendIn')}{' '}
            <Text variant="small" tabular style={{ color: c.text, fontWeight: '700' }}>{`${minutes}:${seconds}`}</Text>
          </Text>
        ) : (
          <Pressable onPress={onResend} disabled={busy} accessibilityRole="button" style={styles.linkBtn}>
            <Text variant="label" tone="link">
              {t('shared.auth.resend')}
            </Text>
          </Pressable>
        )}
        {smsAvailable && sentBy !== 'sms' && resendIn <= 0 ? (
          <Pressable onPress={onSms} disabled={busy} accessibilityRole="button" style={styles.linkBtn}>
            <Text variant="label" tone="muted">
              {t('shared.auth.bySms')}
            </Text>
          </Pressable>
        ) : null}
      </View>
      <View style={[styles.note, { backgroundColor: c.signalSoft, borderRadius: theme.radius.md }]}>
        <Text variant="small" style={{ color: c.signalSoftText }}>
          {t('shared.auth.autofill')}
        </Text>
      </View>
    </>
  );
}

/** Android hardware back while the screen is focused; return true when handled. */
export function useHardwareBack(handler: () => boolean): void {
  const ref = useRef(handler);
  ref.current = handler;
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => ref.current());
      return () => sub.remove();
    }, []),
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  ltr: { writingDirection: 'ltr' },
  medium: { fontWeight: '500' },
  header: { height: 60, paddingStart: 8, paddingEnd: 16, flexDirection: 'row', alignItems: 'center', gap: 4 },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  iconSpacer: { width: 44, height: 44 },
  progress: { paddingHorizontal: 20 },
  body: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 24, paddingBottom: 24 },
  gap: { gap: 20 },
  heading: { gap: 8 },
  h1: { fontSize: 24, lineHeight: 32 },
  footer: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 16, gap: 12 },
  field: { gap: 8 },
  label: { fontSize: 13 },
  phoneBox: { height: 56, flexDirection: 'row', direction: 'ltr', alignItems: 'stretch', overflow: 'hidden' },
  phoneInput: { flex: 1, paddingHorizontal: 16, fontSize: 18, letterSpacing: 0.5, writingDirection: 'ltr', textAlign: 'left' },
  privacy: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  resendRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 44 },
  linkBtn: { minHeight: 44, justifyContent: 'center' },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start' },
  note: { padding: 12 },
});
