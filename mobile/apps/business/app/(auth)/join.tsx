/**
 * OWNER: agent "ACCOUNT" — «انضم كتاجر»: apply to sell on Montra from the business app.
 *
 * Unknown numbers get 404 at sign-in (audience=business), so this is where they
 * go. Steps: business details → phone proven by a WhatsApp/SMS code
 * (POST /auth/otp/proof; no account is created) → POST /partner-applications →
 * «تحت المراجعة» with the reference. After approval the team creates the
 * account and the applicant signs in with the same number.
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
  Icon,
  Input,
  Loading,
  marketApi,
  normalizeDigits,
  Screen,
  SectionHeader,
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

const CODE_LENGTH = 6;

export default function JoinScreen() {
  const theme = useTheme();
  const { t, locale } = useI18n();
  const countries = useCountries(true);
  const categories = useApi(() => marketApi.categories(), []);
  const [submitted, setSubmitted] = useState<SubmittedApplication | null | undefined>(undefined);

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
  const [codeSent, setCodeSent] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const [smsAvailable, setSmsAvailable] = useState(false);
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
      setCodeSent(true);
      setResendIn(r.resendInSeconds);
      setSmsAvailable(!!r.smsAvailable);
      toast.success(r.channel === 'sms' ? t('common.auth.codeSentSms') : t('common.auth.codeSent'));
    } catch (err) {
      setError(apiErrorMessage(err, t('common.auth.sendFailed')));
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await authApi.proveOtp({ phone: cleanPhone, countryCode, code });
      setVerifiedPhone(r.phone);
      setPhoneProof(r.phoneProof);
      setCode('');
    } catch (err) {
      setError(apiErrorMessage(err, t('common.auth.verifyFailed')));
    } finally {
      setBusy(false);
    }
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

  if (submitted === undefined) return <Loading />;

  if (submitted) {
    return (
      <Screen scroll edges={['top', 'bottom']}>
        <View style={styles.header}>
          <View style={[styles.badge, { backgroundColor: theme.colors.accent }]}>
            <Icon name="hourglass-outline" size={32} color={theme.colors.accentText} />
          </View>
          <Text variant="title" accessibilityRole="header" center>
            {t('shared.join.underReview')}
          </Text>
          <Text variant="caption" center>
            {t('shared.join.underReviewBody', { company: submitted.companyName })}
          </Text>
        </View>
        <Card style={styles.card}>
          <Text variant="label">{t('shared.join.reference')}</Text>
          <Text variant="heading" style={styles.ltr}>
            {submitted.reference}
          </Text>
          <Text variant="caption">{t('shared.join.next')}</Text>
        </Card>
        <Button label={t('shared.join.backToSignIn')} variant="electric" onPress={() => router.replace('/(auth)/sign-in')} fullWidth />
        <Button
          label={t('shared.join.newApplication')}
          variant="ghost"
          onPress={() => {
            void forgetJoinApplication();
            setSubmitted(null);
          }}
        />
      </Screen>
    );
  }

  return (
    <Screen scroll edges={['top', 'bottom']}>
      <View style={styles.closeRow}>
        <Button
          label={t('common.close')}
          variant="ghost"
          size="sm"
          icon="close"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(auth)/sign-in'))}
        />
      </View>
      <View style={styles.header}>
        <Text variant="title" accessibilityRole="header">
          {t('shared.join.title')}
        </Text>
        <Text variant="caption">{t('shared.join.subtitle')}</Text>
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
        <CountryPicker
          countries={countries.data ?? []}
          value={countryCode}
          onChange={(c) => {
            setCountryCode(c);
            setRegionId(null);
            setGovernorate('');
            setVerifiedPhone(null);
            setCodeSent(false);
          }}
          label={t('shared.join.country')}
          disabled={!!verifiedPhone}
        />
        {(regions.data ?? []).length > 0 ? (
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
        <Text variant="caption">{t('shared.join.categoriesHint')}</Text>
        {categories.loading ? (
          <Loading />
        ) : (
          <View style={styles.chips}>
            {categoryOptions.map((c) => (
              <Chip key={c.id} label={c.label} selected={categoryIds.includes(c.id)} onPress={() => toggleCategory(c.id)} />
            ))}
          </View>
        )}
      </Card>

      <Card style={styles.card}>
        <SectionHeader title={t('shared.join.phoneTitle')} />
        {verifiedPhone ? (
          <View style={styles.verified}>
            <Icon name="checkmark-circle" size={20} color={theme.colors.success} />
            <Text variant="bodyStrong" style={styles.ltr}>
              {verifiedPhone}
            </Text>
            <Button label={t('common.auth.changeNumber')} variant="ghost" size="sm" onPress={() => setVerifiedPhone(null)} />
          </View>
        ) : (
          <>
            <Input
              label={t('common.auth.phoneLabel')}
              value={phone}
              onChangeText={(v) => {
                setPhone(v);
                setCodeSent(false);
              }}
              placeholder={t('common.auth.phonePlaceholder')}
              keyboardType="phone-pad"
              textContentType="telephoneNumber"
              autoComplete="tel"
              ltr
            />
            {!codeSent ? (
              <Button
                label={t('common.auth.sendCode')}
                variant="outline"
                icon="logo-whatsapp"
                loading={busy}
                disabled={cleanPhone.length < 6}
                onPress={() => void sendCode()}
              />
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
                />
                <Button label={t('shared.join.verifyPhone')} variant="outline" loading={busy} disabled={code.length !== CODE_LENGTH} onPress={() => void verify()} />
                <Button
                  label={resendIn > 0 ? t('common.auth.resendIn', { seconds: resendIn }) : t('common.auth.resend')}
                  variant="ghost"
                  size="sm"
                  disabled={resendIn > 0 || busy}
                  onPress={() => void sendCode()}
                />
                {smsAvailable && resendIn <= 0 ? (
                  <Button label={t('common.auth.sendSms')} variant="ghost" size="sm" disabled={busy} onPress={() => void sendCode('sms')} />
                ) : null}
              </>
            )}
          </>
        )}
      </Card>

      <Button label={t('shared.join.submit')} variant="electric" size="lg" loading={busy} disabled={!canSubmit} onPress={() => void submit()} fullWidth />
      <Text variant="small" center>
        {t('shared.join.consent')}
      </Text>
      <LegalLinks />
    </Screen>
  );
}

const styles = StyleSheet.create({
  closeRow: { flexDirection: 'row', justifyContent: 'flex-end' },
  header: { gap: 6, marginBottom: 8, alignItems: 'center' },
  badge: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  card: { gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  regions: { gap: 6 },
  verified: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  ltr: { writingDirection: 'ltr' },
});
