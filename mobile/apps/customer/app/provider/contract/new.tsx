/**
 * OWNER: agent "COMPLETE-SERVICES". Offer a maintenance contract: to a customer
 * who contacted me (job or profile; GET /provider/contracts/candidates) or by
 * the customer's Montra phone. `?jobId=` pre-selects that job.
 */

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import {
  Button,
  Chip,
  Input,
  Screen,
  Text,
  apiErrorMessage,
  contractsApi,
  formatDate,
  normalizeDigits,
  toast,
  useApi,
  useI18n,
} from '@montra/core';
import { signedInOnly } from '../../../src/components/signedInOnly';

function ProposeContractScreen() {
  const { jobId } = useLocalSearchParams<{ jobId?: string }>();
  const { t, locale } = useI18n();
  const { data } = useApi((signal) => contractsApi.candidates(signal), []);
  const [target, setTarget] = useState<string>(jobId ? `job:${jobId}` : 'phone');
  const [phone, setPhone] = useState('');
  const [f, setF] = useState({ elevators: '1', address: '', brand: '', price: '', visits: '1', months: '12', start: new Date().toISOString().slice(0, 10), terms: '' });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const num = (v: string) => Number(normalizeDigits(v));
  const valid = f.address.trim().length >= 5 && f.price.trim() !== '' && Number.isFinite(num(f.price)) && (target !== 'phone' || phone.trim().length >= 8);

  const send = async () => {
    const start = new Date(`${normalizeDigits(f.start)}T00:00:00Z`);
    if (Number.isNaN(start.getTime())) {
      toast.error(t('contracts.toast.failed'));
      return;
    }
    setBusy(true);
    try {
      const [kind, id] = target.split(':');
      const c = await contractsApi.propose({
        ...(kind === 'job' ? { jobId: id } : kind === 'reveal' ? { revealId: id } : { customerPhone: normalizeDigits(phone.trim()) }),
        elevatorsCount: num(f.elevators),
        buildingAddress: f.address.trim(),
        brand: f.brand.trim() || undefined,
        monthlyPrice: num(f.price),
        visitsPerMonth: num(f.visits),
        months: num(f.months),
        startDate: start.toISOString(),
        terms: f.terms.trim() || undefined,
      });
      toast.success(t('contracts.toast.sent'));
      router.replace({ pathname: '/provider/contract/[id]', params: { id: c.id } });
    } catch (err) {
      toast.error(apiErrorMessage(err, t('contracts.toast.failed')));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen scroll footer={<Button label={t('contracts.action.send')} variant="electric" loading={busy} disabled={!valid} onPress={() => void send()} />}>
      <Stack.Screen options={{ title: t('contracts.screens.propose') }} />
      <View style={styles.gap}>
        <Text variant="label">{t('contracts.field.customer')}</Text>
        <View style={styles.wrap}>
          <Chip label={t('contracts.target.phone')} selected={target === 'phone'} onPress={() => setTarget('phone')} />
          {(data?.items ?? []).map((c) =>
            c.kind === 'JOB' ? (
              <Chip key={`job:${c.jobId}`} label={`${t('contracts.target.job', { reference: c.reference ?? '' })} — ${c.title ?? ''}`} selected={target === `job:${c.jobId}`} onPress={() => setTarget(`job:${c.jobId}`)} />
            ) : (
              <Chip key={`reveal:${c.revealId}`} label={t('contracts.target.profile', { date: formatDate(c.contactedAt, locale) })} selected={target === `reveal:${c.revealId}`} onPress={() => setTarget(`reveal:${c.revealId}`)} />
            ),
          )}
        </View>
        {target === 'phone' ? <Input label={t('contracts.field.phone')} value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="01xxxxxxxxx" /> : null}
        <Input label={t('contracts.field.address')} value={f.address} onChangeText={set('address')} />
        <View style={styles.row}>
          <View style={styles.flex}>
            <Input label={t('contracts.field.elevators')} value={f.elevators} onChangeText={set('elevators')} keyboardType="number-pad" />
          </View>
          <View style={styles.flex}>
            <Input label={t('contracts.field.brand')} value={f.brand} onChangeText={set('brand')} />
          </View>
        </View>
        <Input label={t('contracts.field.price')} value={f.price} onChangeText={set('price')} keyboardType="decimal-pad" />
        <View style={styles.row}>
          <View style={styles.flex}>
            <Input label={t('contracts.field.visits')} value={f.visits} onChangeText={set('visits')} keyboardType="number-pad" />
          </View>
          <View style={styles.flex}>
            <Input label={t('contracts.field.months')} value={f.months} onChangeText={set('months')} keyboardType="number-pad" />
          </View>
        </View>
        <Input label={t('contracts.field.start')} value={f.start} onChangeText={set('start')} />
        <Input label={t('contracts.field.terms')} value={f.terms} onChangeText={set('terms')} multiline />
      </View>
    </Screen>
  );
}

export default signedInOnly('contracts.screens.propose', ProposeContractScreen);

const styles = StyleSheet.create({
  gap: { gap: 10 },
  row: { flexDirection: 'row', gap: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  flex: { flex: 1 },
});
