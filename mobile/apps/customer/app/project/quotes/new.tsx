/**
 * OWNER: agent "customer-projects" — New quote request (طلب عرض سعر).
 * Pick the parts, say where to deliver and how you will pay; the Montra team
 * prices it and answers (POST /quote-requests — guests allowed, signed-in
 * requests are linked to the account). On success we open the request with
 * its private token so even a guest can come back to it.
 *
 * Validation mirrors dto/quote-request.dto.ts: name 2–100, Egyptian mobile,
 * governorate 2–60, address 5–500, optional https location link.
 */

import { useState } from 'react';
import { router, Stack } from 'expo-router';
import { View } from 'react-native';
import {
  Button,
  Input,
  Screen,
  Text,
  apiErrorMessage,
  projectsApi,
  toast,
  useApi,
  useI18n,
  useSession,
  useTheme,
} from '@montra/core';
import { ChoiceChips } from '../../../src/features/projects/shared/ChoiceChips';
import { QuoteLinesEditor, type QuoteDraftLine } from '../../../src/features/projects/quotes/QuoteLinesEditor';
import { isEgyptianMobile, toEgyptianLocal } from '../../../src/features/projects/quotes/phone';

type Errors = Partial<Record<'name' | 'phone' | 'governorate' | 'address' | 'locationUrl' | 'email', string>>;

export default function ProjectQuotesNewScreen() {
  const { t } = useI18n();
  const theme = useTheme();
  const user = useSession((s) => s.user);
  const [lines, setLines] = useState<QuoteDraftLine[]>([]);
  const [name, setName] = useState(user?.name ?? '');
  const [phone, setPhone] = useState(toEgyptianLocal(user?.loginPhone ?? user?.phone));
  const [email, setEmail] = useState(user?.email ?? '');
  const [governorate, setGovernorate] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [locationUrl, setLocationUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [payment, setPayment] = useState<projectsApi.QuotePaymentPreference>('BANK_TRANSFER');
  const [errors, setErrors] = useState<Errors>({});
  const [submitting, setSubmitting] = useState(false);

  // The deposit choice exists only while the team has deposits switched on.
  const { data: options } = useApi((signal) => projectsApi.paymentOptions(signal), []);
  const prefs: projectsApi.QuotePaymentPreference[] = ['BANK_TRANSFER', 'INSTAPAY', ...(options?.depositEnabled ? (['DEPOSIT'] as const) : [])];

  const validate = (): Errors => {
    const e: Errors = {};
    if (name.trim().length < 2) e.name = t('projects.quotes.form.nameInvalid');
    if (!isEgyptianMobile(phone)) e.phone = t('projects.quotes.form.phoneInvalid');
    if (email.trim() && !/^\S+@\S+\.\S+$/.test(email.trim())) e.email = t('projects.quotes.form.emailInvalid');
    if (governorate.trim().length < 2) e.governorate = t('projects.quotes.form.governorateInvalid');
    if (address.trim().length < 5) e.address = t('projects.quotes.form.addressInvalid');
    if (locationUrl.trim() && !/^https:\/\/\S+$/i.test(locationUrl.trim())) e.locationUrl = t('projects.quotes.form.urlInvalid');
    return e;
  };

  const submit = async () => {
    if (!lines.length) {
      toast.error(t('projects.quotes.form.noLines'));
      return;
    }
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) {
      toast.error(t('projects.quotes.form.fixErrors'));
      return;
    }
    setSubmitting(true);
    try {
      const res = await projectsApi.submitQuoteRequest({
        items: lines.map((l) => ({ itemId: l.item.id, quantity: l.quantity })),
        contactName: name.trim(),
        phone: toEgyptianLocal(phone),
        email: email.trim() || undefined,
        governorate: governorate.trim(),
        city: city.trim() || undefined,
        address: address.trim(),
        locationUrl: locationUrl.trim() || undefined,
        notes: notes.trim() || undefined,
        paymentPreference: payment === 'DEPOSIT' && !options?.depositEnabled ? 'BANK_TRANSFER' : payment,
      });
      router.replace({ pathname: '/project/quotes/[id]', params: { id: 'new', token: res.token, created: '1' } });
    } catch (err) {
      toast.error(apiErrorMessage(err, t('projects.quotes.form.failed')));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Screen
      scroll
      footer={<Button label={t('projects.quotes.form.submit')} variant="electric" icon="send-outline" onPress={submit} loading={submitting} fullWidth />}
    >
      <Stack.Screen options={{ title: t('projects.screens.newQuote') }} />
      <Text variant="caption">{t('projects.quotes.form.intro')}</Text>

      <Text variant="subheading" accessibilityRole="header">{t('projects.quotes.form.partsTitle')}</Text>
      <QuoteLinesEditor lines={lines} onChange={setLines} />

      <Text variant="subheading" accessibilityRole="header">{t('projects.quotes.form.contactTitle')}</Text>
      <View style={{ gap: theme.spacing.md }}>
        <Input label={t('projects.quotes.form.name')} value={name} onChangeText={setName} error={errors.name} maxLength={100} autoComplete="name" />
        <Input label={t('projects.quotes.form.phone')} placeholder="01xxxxxxxxx" value={phone} onChangeText={setPhone} error={errors.phone} keyboardType="phone-pad" ltr />
        <Input label={`${t('projects.quotes.form.email')} (${t('common.optional')})`} value={email} onChangeText={setEmail} error={errors.email} keyboardType="email-address" autoCapitalize="none" ltr />
        <Input label={t('projects.quotes.form.governorate')} placeholder={t('projects.quotes.form.governoratePlaceholder')} value={governorate} onChangeText={setGovernorate} error={errors.governorate} maxLength={60} />
        <Input label={`${t('projects.quotes.form.city')} (${t('common.optional')})`} value={city} onChangeText={setCity} maxLength={80} />
        <Input label={t('projects.quotes.form.address')} value={address} onChangeText={setAddress} error={errors.address} multiline maxLength={500} />
        <Input
          label={`${t('projects.quotes.form.locationUrl')} (${t('common.optional')})`}
          placeholder="https://maps.google.com/…"
          value={locationUrl}
          onChangeText={setLocationUrl}
          error={errors.locationUrl}
          autoCapitalize="none"
          keyboardType="url"
          ltr
        />
        <ChoiceChips
          label={t('projects.quotes.payment')}
          options={prefs.map((p) => ({ key: p, label: t(`projects.quotes.paymentPref.${p}`) }))}
          value={payment}
          onChange={(p) => p && setPayment(p)}
        />
        <Input label={`${t('projects.quotes.form.notes')} (${t('common.optional')})`} value={notes} onChangeText={setNotes} multiline maxLength={1000} />
      </View>
    </Screen>
  );
}
