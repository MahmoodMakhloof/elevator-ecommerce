/**
 * OWNER: agent "business-factory-shared" — Base pricing, size range and capacity
 * (GET/PUT /cabin/manufacturer/pricing, UpsertCabinPricingDto).
 *
 * Without this profile a factory is never offered work, so an empty profile opens
 * with the backend's own defaults (CabinPricingProfile in schema.prisma) ready to
 * adjust. Validation mirrors the DTO and the service (min ≤ max per dimension).
 */

import { useEffect, useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';
import { Stack } from 'expo-router';
import {
  apiErrorMessage,
  Button,
  Card,
  cabinApi,
  ErrorState,
  Input,
  Loading,
  normalizeDigits,
  Screen,
  SectionHeader,
  Text,
  toast,
  useApi,
  useI18n,
  useTheme,
  currencyLabel,
} from '@montra/core';

type NumKey =
  | 'basePrice'
  | 'pricePerCubicMeter'
  | 'pricePerExtraDoor'
  | 'minWidthMm'
  | 'maxWidthMm'
  | 'minDepthMm'
  | 'maxDepthMm'
  | 'minHeightMm'
  | 'maxHeightMm'
  | 'leadTimeDays'
  | 'maxOpenOrders';

/** Backend defaults (schema.prisma CabinPricingProfile), used before the first save. */
const DEFAULTS: Record<NumKey, number> = {
  basePrice: 0,
  pricePerCubicMeter: 0,
  pricePerExtraDoor: 0,
  minWidthMm: 800,
  maxWidthMm: 2500,
  minDepthMm: 800,
  maxDepthMm: 3000,
  minHeightMm: 2000,
  maxHeightMm: 3000,
  leadTimeDays: 14,
  maxOpenOrders: 10,
};
const MONEY: NumKey[] = ['basePrice', 'pricePerCubicMeter', 'pricePerExtraDoor'];
/** Integer fields that must be ≥ 1 (DTO @Min(1)); leadTimeDays may be 0. */
const AT_LEAST_ONE: NumKey[] = ['minWidthMm', 'maxWidthMm', 'minDepthMm', 'maxDepthMm', 'minHeightMm', 'maxHeightMm', 'maxOpenOrders'];
const PAIRS: Array<[NumKey, NumKey]> = [
  ['minWidthMm', 'maxWidthMm'],
  ['minDepthMm', 'maxDepthMm'],
  ['minHeightMm', 'maxHeightMm'],
];

type Form = Record<NumKey, string>;

function toForm(p: cabinApi.CabinPricingProfile | null): Form {
  return Object.fromEntries(
    (Object.keys(DEFAULTS) as NumKey[]).map((k) => [k, String(p ? Number(p[k]) : DEFAULTS[k])]),
  ) as Form;
}

function num(text: string): number | null {
  const clean = normalizeDigits(text).replace(/,/g, '').trim();
  if (!clean) return null;
  const n = Number(clean);
  return Number.isFinite(n) ? n : NaN;
}

export default function FactoryPricingScreen() {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const { data, error, loading, refreshing, refresh, reload, setData } = useApi((signal) => cabinApi.getPricing(signal), []);
  const [form, setForm] = useState<Form>(() => toForm(null));
  const [active, setActive] = useState(true);
  const [errors, setErrors] = useState<Partial<Record<NumKey, string>>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (data === undefined) return;
    setForm(toForm(data));
    setActive(data?.isActive ?? true);
  }, [data]);

  const validate = (): Partial<Record<NumKey, string>> => {
    const e: Partial<Record<NumKey, string>> = {};
    for (const key of Object.keys(DEFAULTS) as NumKey[]) {
      const v = num(form[key]);
      if (v === null) e[key] = t('factory.pricing.required');
      else if (Number.isNaN(v) || v < 0) e[key] = t('factory.pricing.nonNegative');
      else if (!MONEY.includes(key) && !Number.isInteger(v)) e[key] = t('factory.pricing.wholeNumber');
      else if (AT_LEAST_ONE.includes(key) && v < 1) e[key] = t('factory.pricing.atLeastOne');
    }
    for (const [min, max] of PAIRS) {
      const a = num(form[min]);
      const b = num(form[max]);
      if (!e[min] && !e[max] && a !== null && b !== null && a > b) e[min] = t('factory.pricing.minAboveMax');
    }
    return e;
  };

  const save = async () => {
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) {
      toast.error(t('factory.pricing.fixErrors'));
      return;
    }
    setSaving(true);
    try {
      const input: cabinApi.CabinPricingInput = { isActive: active };
      for (const key of Object.keys(DEFAULTS) as NumKey[]) input[key] = num(form[key]) as number;
      setData(await cabinApi.savePricing(input));
      toast.success(t('factory.pricing.saved'));
    } catch (err) {
      toast.error(apiErrorMessage(err, t('factory.pricing.saveFailed')));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Loading />;
  if (error && data === undefined) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('factory.screens.pricing') }} />
        <ErrorState error={error} onRetry={reload} />
      </Screen>
    );
  }

  const field = (key: NumKey, label: string, hint?: string) => (
    <Input
      key={key}
      containerStyle={styles.field}
      label={label}
      hint={hint}
      value={form[key]}
      onChangeText={(v) => setForm((f) => ({ ...f, [key]: v }))}
      keyboardType={MONEY.includes(key) ? 'decimal-pad' : 'number-pad'}
      ltr
      error={errors[key]}
    />
  );

  return (
    <Screen
      scroll
      refreshing={refreshing}
      onRefresh={refresh}
      footer={
        <View style={{ padding: theme.spacing.lg }}>
          <Button label={t('factory.pricing.save')} variant="electric" loading={saving} onPress={save} fullWidth />
        </View>
      }
    >
      <Stack.Screen options={{ title: t('factory.screens.pricing') }} />
      <Text variant="body">{t('factory.pricing.intro')}</Text>

      <Card style={styles.card}>
        <View style={styles.row}>
          <View style={styles.flex}>
            <Text variant="bodyStrong">{t('factory.pricing.acceptingOffers')}</Text>
            <Text variant="caption">{t('factory.pricing.acceptingOffersHint')}</Text>
          </View>
          <Switch
            value={active}
            onValueChange={setActive}
            accessibilityRole="switch"
            accessibilityLabel={t('factory.pricing.acceptingOffers')}
            accessibilityState={{ checked: active }}
            trackColor={{ true: theme.colors.success, false: theme.colors.borderStrong }}
          />
        </View>
      </Card>

      <Card style={styles.card}>
        <SectionHeader title={t('factory.pricing.prices')} />
        <Text variant="small">{t('factory.pricing.currency', { currency: currencyLabel(data?.currency ?? 'EGP', locale) })}</Text>
        {field('basePrice', t('factory.pricing.basePrice'))}
        {field('pricePerCubicMeter', t('factory.pricing.pricePerCubicMeter'))}
        {field('pricePerExtraDoor', t('factory.pricing.pricePerExtraDoor'))}
      </Card>

      <Card style={styles.card}>
        <SectionHeader title={t('factory.pricing.sizes')} />
        <View style={styles.pair}>
          {field('minWidthMm', t('factory.pricing.minWidth'))}
          {field('maxWidthMm', t('factory.pricing.maxWidth'))}
        </View>
        <View style={styles.pair}>
          {field('minDepthMm', t('factory.pricing.minDepth'))}
          {field('maxDepthMm', t('factory.pricing.maxDepth'))}
        </View>
        <View style={styles.pair}>
          {field('minHeightMm', t('factory.pricing.minHeight'))}
          {field('maxHeightMm', t('factory.pricing.maxHeight'))}
        </View>
      </Card>

      <Card style={styles.card}>
        <SectionHeader title={t('factory.pricing.capacity')} />
        {field('leadTimeDays', t('factory.pricing.leadTimeDays'))}
        {field('maxOpenOrders', t('factory.pricing.maxOpenOrders'), t('factory.pricing.maxOpenOrdersHint'))}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1, gap: 2 },
  pair: { flexDirection: 'row', gap: 8 },
  field: { flex: 1 },
});
