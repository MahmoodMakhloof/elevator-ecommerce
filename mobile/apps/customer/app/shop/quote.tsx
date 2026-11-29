/**
 * OWNER: agent "customer-store" — Send the cart as a quote request.
 *
 * A cart holding a product with no online price cannot be checked out: the
 * whole cart goes to the Montra team (POST /quote-requests, guests welcome),
 * who source it and call back with a price. Same fields and rules as the
 * web's quote form (lib/quotes/quote-request): Egyptian mobile, governorate,
 * address ≥ 5 characters, payment preference (deposit only when enabled).
 * Viewing and answering quotes lives in the projects area (/project/quotes).
 */

import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, Stack } from 'expo-router';
import {
  apiErrorMessage,
  Button,
  Card,
  Chip,
  EmptyState,
  Icon,
  Input,
  normalizeDigits,
  Screen,
  SectionHeader,
  storeApi,
  Text,
  toast,
  useApi,
  useI18n,
  useSession,
  useTheme,
} from '@montra/core';
import { cartCount, useCart } from '../../src/features/store/cart/cartStore';
import { GovernoratePicker } from '../../src/features/store/components/GovernoratePicker';

/** Backend EGYPTIAN_MOBILE after normalisation (01xxxxxxxxx; +20 accepted). */
function egyptMobile(v: string): string | null {
  let d = normalizeDigits(v).replace(/[^\d+]/g, '');
  if (d.startsWith('+20')) d = `0${d.slice(3)}`;
  else if (d.startsWith('0020')) d = `0${d.slice(4)}`;
  else if (/^20\d{10}$/.test(d)) d = `0${d.slice(2)}`;
  else if (/^1\d{9}$/.test(d)) d = `0${d}`;
  return /^01[0125]\d{8}$/.test(d) ? d : null;
}

export default function ShopQuoteScreen() {
  const { t } = useI18n();
  const theme = useTheme();
  const user = useSession((s) => s.user);
  const lines = useCart((s) => s.lines);
  const cartNotes = useCart((s) => s.notes);
  const sections = useApi((signal) => storeApi.shippingSections(signal), []);
  const options = useApi((signal) => storeApi.paymentOptions(signal), []);

  const [name, setName] = useState(user?.name ?? '');
  const [phone, setPhone] = useState(user?.loginPhone ?? user?.phone ?? '');
  const [sectionId, setSectionId] = useState<string | null>(null);
  const [governorate, setGovernorate] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState(cartNotes);
  const [pref, setPref] = useState<storeApi.QuotePaymentPreference>('BANK_TRANSFER');
  const [showErrors, setShowErrors] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | null>(null);

  useEffect(() => {
    void useCart.getState().hydrate();
  }, []);

  const mobile = egyptMobile(phone);
  const errors = {
    name: name.trim().length < 2 ? t('store.checkout.errors.name') : null,
    phone: !mobile ? t('store.quote.phoneError') : null,
    governorate: !governorate ? t('store.checkout.errors.governorate') : null,
    address: address.trim().length < 5 ? t('store.checkout.errors.street') : null,
  };
  const valid = !Object.values(errors).some(Boolean);

  const submit = async () => {
    setShowErrors(true);
    if (!valid || !mobile) return;
    setBusy(true);
    try {
      const res = await storeApi.submitCartQuote({
        items: lines.map((l) => ({ itemId: l.itemId, quantity: l.quantity })),
        contactName: name.trim(),
        phone: mobile,
        governorate,
        city: city.trim() || undefined,
        address: address.trim(),
        notes: notes.trim() || undefined,
        paymentPreference: pref,
      });
      useCart.getState().clear();
      setSent(res.reference);
    } catch (err) {
      toast.error(apiErrorMessage(err, t('store.quote.failed')));
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('store.screens.quote') }} />
        <View style={styles.done}>
          <Icon name="checkmark-circle" size={64} color={theme.colors.success} />
          <Text variant="title" center>
            {t('store.quote.sentTitle')}
          </Text>
          <Text variant="body" center selectable>
            {t('store.quote.sentRef', { ref: sent })}
          </Text>
          <Text variant="caption" center>
            {t('store.quote.sentHint')}
          </Text>
          {user ? <Button label={t('store.quote.myQuotes')} variant="outline" icon="document-text-outline" onPress={() => router.replace('/project/quotes')} fullWidth /> : null}
          <Button label={t('store.quote.backToStore')} variant="electric" onPress={() => router.replace('/(tabs)/store')} fullWidth />
        </View>
      </Screen>
    );
  }

  if (lines.length === 0) {
    return (
      <Screen padded={false}>
        <Stack.Screen options={{ title: t('store.screens.quote') }} />
        <EmptyState icon="cart-outline" title={t('store.cart.emptyTitle')} action={{ label: t('store.cart.browse'), onPress: () => router.replace('/shop/search') }} />
      </Screen>
    );
  }

  return (
    <Screen scroll footer={<Button label={t('store.quote.submit')} variant="electric" size="lg" icon="send" loading={busy} onPress={submit} fullWidth />}>
      <Stack.Screen options={{ title: t('store.screens.quote') }} />
      <Card style={{ backgroundColor: theme.colors.accent, borderColor: theme.colors.accent }}>
        <Text variant="body" style={{ color: theme.colors.accentText }}>
          {t('store.quote.intro', { count: cartCount(lines) })}
        </Text>
      </Card>

      <SectionHeader title={t('store.quote.contactTitle')} />
      <Input label={t('store.checkout.fullName')} value={name} onChangeText={setName} error={showErrors ? errors.name : null} maxLength={100} autoComplete="name" />
      <Input label={t('store.checkout.phone')} value={phone} onChangeText={setPhone} error={showErrors ? errors.phone : null} hint={t('store.quote.phoneHint')} keyboardType="phone-pad" ltr maxLength={16} />
      <GovernoratePicker
        sections={sections.data ?? []}
        value={sectionId}
        onChange={(s) => {
          setSectionId(s.id);
          setGovernorate(s.nameAr || s.name);
        }}
        error={showErrors ? errors.governorate : null}
      />
      <Input label={`${t('store.checkout.city')} (${t('common.optional')})`} value={city} onChangeText={setCity} maxLength={80} />
      <Input label={t('store.checkout.street')} value={address} onChangeText={setAddress} error={showErrors ? errors.address : null} maxLength={500} multiline />

      <SectionHeader title={t('store.quote.paymentTitle')} />
      <View style={styles.chips}>
        <Chip label={t('store.quote.pref.BANK_TRANSFER')} selected={pref === 'BANK_TRANSFER'} onPress={() => setPref('BANK_TRANSFER')} />
        <Chip label={t('store.quote.pref.INSTAPAY')} selected={pref === 'INSTAPAY'} onPress={() => setPref('INSTAPAY')} />
        {options.data?.depositEnabled ? <Chip label={t('store.quote.pref.DEPOSIT')} selected={pref === 'DEPOSIT'} onPress={() => setPref('DEPOSIT')} /> : null}
      </View>

      <Input label={`${t('store.cart.notes')} (${t('common.optional')})`} value={notes} onChangeText={setNotes} multiline maxLength={1000} />
      <Text variant="small">{t('store.quote.nothingToPay')}</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  done: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 16 },
});
