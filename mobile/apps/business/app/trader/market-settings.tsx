/**
 * OWNER: agent "business-trader" — Categories I receive requests for and countries I export to.
 *
 * GET/PUT /trader/market/categories and /trader/market/countries, plus the
 * public category tree (/categories) and all countries (/geo/countries?all).
 * One save writes both, like the portal.
 */

import { useEffect, useMemo, useState } from 'react';
import { Stack, router } from 'expo-router';
import { View } from 'react-native';
import {
  Button,
  ErrorState,
  Loading,
  Screen,
  Text,
  getCountries,
  marketApi,
  toast,
  traderApi,
  useApi,
  useI18n,
  useTheme,
} from '@montra/core';
import { CategoryTree } from '../../src/features/trader/market/CategoryTree';
import { CountryChecklist } from '../../src/features/trader/market/CountryChecklist';
import { sameSet, toggleCategory } from '../../src/features/trader/market/categorySelection';
import { Section } from '../../src/features/trader/shared/Section';
import { actionErrorMessage } from '../../src/features/trader/shared/errors';

export default function MarketSettingsScreen() {
  const { t } = useI18n();
  const theme = useTheme();
  const { data, error, loading, reload } = useApi(
    () => Promise.all([traderApi.categoryTree(), marketApi.getTraderCategories(), getCountries(true), marketApi.getServedCountries()]),
    [],
  );
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [exportsTo, setExportsTo] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);

  // Snapshot of what the server has, to know whether there is anything to save.
  const initial = useMemo(
    () => (data ? { cats: new Set(data[1].map((c) => c.id)), countries: new Set(data[3].exportsTo) } : null),
    [data],
  );
  useEffect(() => {
    if (initial) {
      setSelected(new Set(initial.cats));
      setExportsTo(new Set(initial.countries));
    }
  }, [initial]);

  const title = <Stack.Screen options={{ title: t('trader.screens.marketSettings') }} />;
  if (loading) return <Screen padded={false}>{title}<Loading /></Screen>;
  if (error || !data || !initial) {
    return (
      <Screen padded={false}>
        {title}
        <ErrorState error={error} onRetry={reload} />
      </Screen>
    );
  }

  const [tree, , countries, served] = data;
  const dirty = !sameSet(selected, initial.cats) || !sameSet(exportsTo, initial.countries);

  const save = async () => {
    setSaving(true);
    try {
      await marketApi.setTraderCategories([...selected]);
      await marketApi.setServedCountries([...exportsTo].filter((c) => c !== served.home));
      toast.success(t('trader.settings.saved'));
      if (router.canGoBack()) router.back();
      else void reload();
    } catch (err) {
      toast.error(actionErrorMessage(err, t));
    } finally {
      setSaving(false);
    }
  };

  const toggleCountry = (code: string) =>
    setExportsTo((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });

  return (
    <Screen
      scroll
      footer={
        <View style={{ gap: theme.spacing.sm }}>
          {dirty ? <Text variant="caption" center>{t('trader.settings.unsaved')}</Text> : null}
          <Button label={t('trader.settings.save')} icon="save-outline" variant="electric" fullWidth loading={saving} disabled={!dirty} onPress={() => void save()} />
        </View>
      }
    >
      {title}
      <Section title={t('trader.settings.categoriesTitle')} icon="grid-outline">
        <Text variant="caption">{t('trader.settings.categoriesHint')}</Text>
        <Text variant="label" tone={selected.size ? 'primary' : 'warning'}>
          {t('trader.settings.selectedCount', { count: selected.size })}
        </Text>
        {!selected.size ? <Text variant="caption" tone="warning">{t('trader.settings.noCategoriesWarning')}</Text> : null}
        <CategoryTree tree={tree} selected={selected} onToggle={(id) => setSelected((prev) => toggleCategory(prev, tree, id))} />
      </Section>
      <Section title={t('trader.settings.countriesTitle')} icon="earth-outline">
        <Text variant="caption">{t('trader.settings.countriesHint')}</Text>
        <CountryChecklist countries={countries} home={served.home} selected={exportsTo} onToggle={toggleCountry} />
      </Section>
    </Screen>
  );
}
