/**
 * OWNER: agent "USED-MARKET". Post a «مطلوب» ad: matching sellers in the
 * country are notified (push) and reply with a listing or a note.
 */
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Stack, router, type Href } from 'expo-router';
import { Button, Chip, CountryPicker, Input, Screen, Text, apiErrorMessage, normalizeDigits, toast, useCountries, useI18n, usedApi } from '@montra/core';
import { GuestGate } from '../../../src/components/GuestGate';
import { useCategoryName, useSignedInUser, useUsedCategories } from '../../../src/features/used/kit';

export default function NewWantedScreen() {
  const { t } = useI18n();
  const user = useSignedInUser();
  const { data: countries } = useCountries();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState<string | undefined>();
  const cats = useUsedCategories();
  const catName = useCategoryName();
  const [brand, setBrand] = useState('');
  const [budget, setBudget] = useState('');
  const [countryCode, setCountryCode] = useState<string | null>(user?.countryCode ?? 'EG');
  const [busy, setBusy] = useState(false);
  if (!user) return <GuestGate title={t('used.wanted.formTitle')} />;
  const currency = countries?.find((c) => c.code === countryCode)?.currency ?? '';

  const submit = async () => {
    if (title.trim().length < 3) return toast.error(t('used.form.needTitle'));
    setBusy(true);
    try {
      const b = Number(normalizeDigits(budget));
      const w = await usedApi.wantedCreate({
        title: title.trim(),
        description: description.trim() || undefined,
        categoryId,
        brand: brand.trim() || undefined,
        maxBudget: b > 0 ? b : null,
        countryCode: countryCode ?? 'EG',
      });
      toast.success(t('used.wanted.created'));
      router.replace({ pathname: '/used/wanted/[id]', params: { id: w.id } } as Href);
    } catch (err) {
      toast.error(apiErrorMessage(err, t('used.listing.failed')));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen scroll footer={<Button label={t('used.wanted.submit')} fullWidth loading={busy} onPress={() => void submit()} />}>
      <Stack.Screen options={{ title: t('used.wanted.formTitle') }} />
      <View style={styles.gap}>
        <Text variant="caption" tone="muted">{t('used.wanted.intro')}</Text>
        <Input label={t('used.wanted.what')} placeholder={t('used.wanted.whatPlaceholder')} value={title} onChangeText={setTitle} maxLength={150} />
        <Text variant="label">{t('used.wanted.kind')}</Text>
        <View style={styles.wrap}>
          {(cats.data ?? []).map((c) => (
            <Chip key={c.id} label={catName(c)} selected={categoryId === c.id} onPress={() => setCategoryId(categoryId === c.id ? undefined : c.id)} />
          ))}
        </View>
        <Input label={t('used.wanted.brand')} value={brand} onChangeText={setBrand} maxLength={80} />
        {countries ? <CountryPicker countries={countries} value={countryCode} onChange={setCountryCode} label={t('used.form.country')} /> : null}
        <Input label={`${t('used.wanted.budget')} ${currency}`} value={budget} onChangeText={setBudget} keyboardType="decimal-pad" ltr />
        <Input label={t('used.wanted.details')} value={description} onChangeText={setDescription} multiline maxLength={2000} hint={t('used.form.descriptionHint')} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({ gap: { gap: 10 }, wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 } });
