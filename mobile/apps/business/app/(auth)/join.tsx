/**
 * OWNER: agent "ACCOUNT" — «انضم كتاجر»: apply to sell on Montra from the business app.
 *
 * Unknown numbers get 404 at sign-in (audience=business), so this is where they
 * go. Phone first, as A-Phone → A-Otp → A-Profile (docs/design/montra-v2):
 *   1. the business mobile, 2. the 6-digit WhatsApp/SMS code (POST /auth/otp/proof;
 *   no account is created), 3. business details → POST /partner-applications →
 *   «تحت المراجعة» with the reference (A-Status), or «حسابك جاهز» with a sign-in
 *   CTA when the backend approved the supplier at once (`autoApproved`, v10).
 * After approval the team creates the account and the applicant signs in with
 * the same number. One primary per step (premium ق١).
 */

import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import {
  apiErrorMessage,
  authApi,
  Button,
  Card,
  Chip,
  CountryPicker,
  DetailSkeleton,
  formatPhone,
  Icon,
  Input,
  marketApi,
  normalizeDigits,
  OTP_CODE_LENGTH,
  Screen,
  SectionHeader,
  SkeletonBox,
  Text,
  toast,
  useApi,
  useCountries,
  useI18n,
  useRegions,
  useTheme,
  type OtpChannel,
} from '@montra/core';
import {
  forgetJoinApplication,
  lastJoinApplication,
  submitJoinApplication,
  type PartnerKind,
  type SubmittedApplication,
} from '../../src/features/account/joinApi';
import { LegalLinks } from '../../src/features/account/LegalLinks';
import { AuthHeading, AuthLayout, OtpPanel, PhoneField, useHardwareBack } from '../../src/features/account/auth/AuthKit';

type Step = 'phone' | 'code' | 'details';

export default function JoinScreen() {
  const theme = useTheme();
  const { t, locale } = useI18n();
  const countries = useCountries(true);
  const categories = useApi(() => marketApi.categories(), []);
  const [submitted, setSubmitted] = useState<SubmittedApplication | null | undefined>(undefined);
  const [step, setStep] = useState<Step>('phone');

  const [kind, setKind] = useState<PartnerKind>('SUPPLIER');
  const [companyName, setCompanyName] = useState('');
  const [contactName, setContactName] = useState('');
  const [countryCode, setCountryCode] = useState('EG');
  const [governorate, setGovernorate] = useState('');
  // Regions come from the geo API (docs/GEOGRAPHY.md); free text only when a country has none.
  const [regionId, setRegionId] = useState<string | null>(null);
  const regions = useRegions(countryCode);
  const [city, setCity] = useState('');
  const [categoryIds, setCategoryIds] = useState<string[]>([]);

  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [resendIn, setResendIn] = useState(0);
  const [smsAvailable, setSmsAvailable] = useState(false);
  const [sentBy, setSentBy] = useState<OtpChannel>('whatsapp');
  const [verifiedPhone, setVerifiedPhone] = useState<string | null>(null);
  /** 30-minute proof from POST /auth/otp/proof, sent with the application (phoneVerifiedAt). */
  const [phoneProof, setPhoneProof] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void lastJoinApplication().then(setSubmitted);
  }, []);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  const cleanPhone = normalizeDigits(phone).replace(/[^\d+]/g, '');
  const dial = countries.data?.find((c) => c.code === countryCode)?.dialCode ?? '';
  const categoryOptions = useMemo(() => {
    const flat: Array<{ id: string; label: string }> = [];
    for (const c of categories.data ?? []) {
      flat.push({ id: c.id, label: (locale === 'ar' ? c.nameAr : null) || c.name });
      for (const child of c.children ?? []) flat.push({ id: child.id, label: (locale === 'ar' ? child.nameAr : null) || child.name });
    }
    return flat;
  }, [categories.data, locale]);

  const toggleCategory = (id: string) =>
    setCategoryIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const sendCode = async (channel?: OtpChannel) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await authApi.requestOtp(cleanPhone, countryCode, channel);
      setStep('code');
      setCode('');
      setResendIn(r.resendInSeconds);
      setSmsAvailable(!!r.smsAvailable);
      setSentBy(r.channel === 'sms' ? 'sms' : 'whatsapp');
      if (channel) toast.success(r.channel === 'sms' ? t('common.auth.codeSentSms') : t('common.auth.codeSent'));
    } catch (err) {
      setError(apiErrorMessage(err, t('common.auth.sendFailed')));
    } finally {
      setBusy(false);
    }
  };

  const verify = async (value?: string) => {
    const typed = value ?? code;
    if (busy || typed.length !== OTP_CODE_LENGTH) return;
    setBusy(true);
    setError(null);
    try {
      const r = await authApi.proveOtp({ phone: cleanPhone, countryCode, code: typed });
      setVerifiedPhone(r.phone);
      setPhoneProof(r.phoneProof);
      setCode('');
      setStep('details');
    } catch (err) {
      setError(apiErrorMessage(err, t('common.auth.verifyFailed')));
    } finally {
      setBusy(false);
    }
  };

  const changeNumber = () => {
    setStep('phone');
    setCode('');
    setError(null);
    setVerifiedPhone(null);
    setPhoneProof(null);
  };

  const canSubmit =
    !!verifiedPhone && companyName.trim().length >= 2 && contactName.trim().length >= 2 && governorate.trim().length >= 2;

  const submit = async () => {
    if (!verifiedPhone || busy) return;
    setBusy(true);
    setError(null);
    try {
      const saved = await submitJoinApplication({
        kind,
        companyName: companyName.trim(),
        contactName: contactName.trim(),
        phone: verifiedPhone,
        phoneProof: phoneProof ?? undefined,
        countryCode,
        governorate: governorate.trim(),
        regionId: regionId ?? undefined,
        city: city.trim() || undefined,
        categoryIds: categoryIds.length ? categoryIds : undefined,
      });
      setSubmitted(saved);
    } catch (err) {
      setError(apiErrorMessage(err, t('shared.join.failed')));
    } finally {
      setBusy(false);
    }
  };

  const close = () => (router.canGoBack() ? router.back() : router.replace('/(auth)/sign-in'));

  // Android back walks the steps backwards before leaving the form.
  useHardwareBack(() => {
    if (submitted) return false;
    if (step === 'code') {
      setStep('phone');
      setError(null);
      return true;
    }
    if (step === 'details') {
      changeNumber();
      return true;
    }
    return false;
  });

  if (submitted === undefined) {
    return (
      <Screen edges={['top', 'bottom']}>
        <DetailSkeleton blocks={2} />
      </Screen>
    );
  }

  if (submitted) {
    const ready = !!submitted.autoApproved;
    return (
      <AuthLayout
        onBack={() => router.replace('/(auth)/sign-in')}
        backIcon="close"
        footer={
          <>
            <Button
              label={ready ? t('seller.join.signIn') : t('shared.join.backToSignIn')}
              icon={ready ? 'arrow-forward' : undefined}
              size="lg"
              onPress={() => {
                // A ready account has nothing left to wait for: forget it so the form opens fresh next time.
                if (ready) void forgetJoinApplication();
                router.replace('/(auth)/sign-in');
              }}
              fullWidth
            />
            <Button
              label={t('shared.join.newApplication')}
              variant="ghost"
              onPress={() => {
                void forgetJoinApplication();
                changeNumber();
                setSubmitted(null);
              }}
              fullWidth
            />
          </>
        }
      >
        <View style={[styles.badge, { backgroundColor: ready ? theme.colors.successSoft : theme.colors.signalSoft }]}>
          <Icon name={ready ? 'checkmark-circle' : 'hourglass-outline'} size={24} color={ready ? theme.colors.success : theme.colors.signalSoftText} />
        </View>
        {ready ? (
          <AuthHeading title={t('seller.join.readyTitle')} body={t('seller.join.readyBody', { company: submitted.companyName })} />
        ) : (
          <AuthHeading title={t('shared.join.underReview')} body={t('shared.join.underReviewBody', { company: submitted.companyName })} />
        )}
        <Card style={styles.card}>
          <Text variant="label" tone="muted">
            {t('shared.join.reference')}
          </Text>
          <Text variant="heading" tabular selectable style={styles.ltr}>
            {submitted.reference}
          </Text>
          <Text variant="caption" tone="muted">
            {ready ? t('seller.join.readyNext') : t('shared.join.next')}
          </Text>
        </Card>
      </AuthLayout>
    );
  }

  if (step === 'phone') {
    return (
      <AuthLayout
        onBack={close}
        backIcon="close"
        step={{ n: 1, total: 3 }}
        footer={
          <Button
            label={t('common.auth.sendCode')}
            size="lg"
            fullWidth
            loading={busy}
            disabled={cleanPhone.length < 6}
            onPress={() => void sendCode()}
          />
        }
      >
        <AuthHeading title={t('shared.auth.joinPhoneTitle')} body={t('shared.auth.joinPhoneBody')} />
        <PhoneField
          label={t('shared.auth.phoneLabel')}
          hint={t('shared.join.subtitle')}
          countries={countries.data ?? []}
          countryCode={countryCode}
          onCountry={(c) => {
            setCountryCode(c);
            setRegionId(null);
            setGovernorate('');
          }}
          value={phone}
          onChange={(v) => {
            setPhone(v);
            if (error) setError(null);
          }}
          error={error}
          onSubmit={() => cleanPhone.length >= 6 && void sendCode()}
        />
        <LegalLinks />
      </AuthLayout>
    );
  }

  if (step === 'code') {
    const fullPhone = cleanPhone.startsWith('+') ? cleanPhone : `+${dial} ${cleanPhone.replace(/^0+/, '')}`;
    return (
      <AuthLayout
        onBack={() => {
          setStep('phone');
          setError(null);
        }}
        step={{ n: 2, total: 3 }}
        footer={
          <Button
            label={t('shared.auth.confirm')}
            size="lg"
            fullWidth
            loading={busy}
            disabled={code.length !== OTP_CODE_LENGTH}
            onPress={() => void verify()}
          />
        }
      >
        <OtpPanel
          phone={fullPhone}
          sentBy={sentBy}
          code={code}
          onCode={(v) => {
            setCode(v);
            if (error) setError(null);
          }}
          onComplete={(v) => void verify(v)}
          error={error}
          resendIn={resendIn}
          busy={busy}
          onResend={() => void sendCode(sentBy)}
          smsAvailable={smsAvailable}
          onSms={() => void sendCode('sms')}
          onEdit={() => {
            setStep('phone');
            setError(null);
          }}
        />
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      onBack={changeNumber}
      step={{ n: 3, total: 3 }}
      footer={
        <>
          <Button label={t('shared.join.submit')} size="lg" loading={busy} disabled={!canSubmit} onPress={() => void submit()} fullWidth />
          <Text variant="small" tone="muted" center>
            {t('shared.join.consent')}
          </Text>
        </>
      }
    >
      <AuthHeading title={t('shared.auth.joinDetailsTitle')} body={t('shared.auth.joinDetailsBody')} />

      <View style={[styles.verified, { backgroundColor: theme.colors.successSoft, borderRadius: theme.radius.md }]}>
        <Icon name="checkmark-circle" size={20} color={theme.colors.success} />
        <View style={styles.flex}>
          <Text variant="small" tone="muted">
            {t('shared.auth.verifiedNumber')}
          </Text>
          <Text variant="bodyStrong" tabular style={styles.ltr}>
            {verifiedPhone ? formatPhone(verifiedPhone) || verifiedPhone : ''}
          </Text>
        </View>
        <Button label={t('shared.auth.edit')} variant="ghost" size="sm" onPress={changeNumber} />
      </View>

      {error ? (
        <Text variant="caption" tone="danger" accessibilityRole="alert" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}

      <Card style={styles.card}>
        <SectionHeader title={t('shared.join.kindTitle')} />
        <View style={styles.chips}>
          <Chip label={t('shared.join.kindSupplier')} selected={kind === 'SUPPLIER'} onPress={() => setKind('SUPPLIER')} />
          <Chip label={t('shared.join.kindFactory')} selected={kind === 'CABIN_FACTORY'} onPress={() => setKind('CABIN_FACTORY')} />
        </View>
        <Input label={t('shared.join.companyName')} value={companyName} onChangeText={setCompanyName} maxLength={150} autoComplete="organization" />
        <Input label={t('shared.join.contactName')} value={contactName} onChangeText={setContactName} maxLength={100} autoComplete="name" />
      </Card>

      <Card style={styles.card}>
        <SectionHeader title={t('shared.join.whereTitle')} />
        {/* The country follows the verified number; changing it means a new number. */}
        <CountryPicker
          countries={countries.data ?? []}
          value={countryCode}
          onChange={setCountryCode}
          label={t('shared.join.country')}
          disabled
        />
        {regions.loading ? (
          <SkeletonBox height={44} />
        ) : (regions.data ?? []).length > 0 ? (
          <View style={styles.regions}>
            <Text variant="label">{t('shared.join.region')}</Text>
            <View style={styles.chips}>
              {(regions.data ?? []).map((r) => (
                <Chip
                  key={r.id}
                  label={(locale === 'ar' ? r.nameAr : r.nameEn) || r.nameAr}
                  selected={regionId === r.id}
                  onPress={() => {
                    setRegionId(r.id);
                    setGovernorate(r.nameAr);
                  }}
                />
              ))}
            </View>
          </View>
        ) : (
          <Input label={t('shared.join.region')} value={governorate} onChangeText={setGovernorate} maxLength={60} />
        )}
        <Input label={t('shared.join.city')} value={city} onChangeText={setCity} maxLength={80} />
      </Card>

      <Card style={styles.card}>
        <SectionHeader title={t('shared.join.categoriesTitle')} />
        <Text variant="caption" tone="muted">
          {t('shared.join.categoriesHint')}
        </Text>
        {categories.loading ? (
          <View style={styles.chips}>
            {[96, 120, 80, 104].map((w) => (
              <SkeletonBox key={w} width={w} height={40} />
            ))}
          </View>
        ) : (
          <View style={styles.chips}>
            {categoryOptions.map((c) => (
              <Chip key={c.id} label={c.label} selected={categoryIds.includes(c.id)} onPress={() => toggleCategory(c.id)} />
            ))}
          </View>
        )}
      </Card>
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  badge: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  card: { gap: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  regions: { gap: 8 },
  verified: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingHorizontal: 12 },
  ltr: { writingDirection: 'ltr' },
});
