/**
 * Coverage areas (web dashboard settings → sections): the governorates this
 * trader serves for store orders (GET/POST /traders/me/sections, legacy
 * Sections — Egypt today). Saving replaces the list (all active); an empty
 * list means "every governorate", as on the backend. Open-market countries
 * are separate (trader/market-settings).
 */

import { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { Stack } from 'expo-router';
import { Button, ErrorState, Icon, Loading, Screen, Text, toast, traderApi, useApi, useI18n, useTheme } from '@montra/core';
import { SearchBar } from '../../src/features/trader/shared/SearchBar';
import { actionErrorMessage } from '../../src/features/trader/shared/errors';
import { matchesQuery } from '../../src/features/trader/shared/format';

export default function TraderCoverageScreen() {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const sections = useApi((signal) => traderApi.allSections(signal), []);
  const mine = useApi((signal) => traderApi.myCoverage(signal), []);
  const [selected, setSelected] = useState<Set<string> | null>(null);
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (mine.data) setSelected(new Set(mine.data.filter((s) => s.isActive).map((s) => s.sectionId)));
  }, [mine.data]);

  const label = (s: traderApi.CoverageSection) => (locale === 'ar' ? s.nameAr || s.name : s.name || s.nameAr || '');
  const list = useMemo(
    () => (sections.data ?? []).filter((s) => matchesQuery(search, s.name, s.nameAr)),
    [sections.data, search],
  );

  const header = <Stack.Screen options={{ title: t('trader.coverage.title') }} />;
  if (sections.loading || mine.loading || !selected) {
    if (sections.error || mine.error) {
      return (
        <Screen padded={false}>
          {header}
          <ErrorState error={sections.error ?? mine.error} onRetry={() => { void sections.reload(); void mine.reload(); }} />
        </Screen>
      );
    }
    return <Screen padded={false}>{header}<Loading /></Screen>;
  }

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev ?? []);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const save = async () => {
    setSaving(true);
    try {
      const saved = await traderApi.setMyCoverage([...selected]);
      mine.setData(saved);
      toast.success(t('trader.coverage.saved'));
    } catch (err) {
      toast.error(actionErrorMessage(err, t));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen
      padded={false}
      footer={<Button label={t('trader.coverage.save', { count: selected.size })} variant="electric" icon="checkmark" loading={saving} onPress={() => void save()} fullWidth />}
    >
      {header}
      <FlatList
        data={list}
        keyExtractor={(s: traderApi.CoverageSection) => s.id}
        contentContainerStyle={{ padding: theme.spacing.md, gap: theme.spacing.sm }}
        ListHeaderComponent={
          <View style={{ gap: theme.spacing.sm, paddingBottom: theme.spacing.sm }}>
            <Text variant="caption">{t('trader.coverage.intro')}</Text>
            <Text variant="caption" tone={selected.size ? 'muted' : 'warning'}>
              {selected.size ? t('trader.coverage.count', { count: selected.size }) : t('trader.coverage.all')}
            </Text>
            <SearchBar value={search} onChange={setSearch} placeholder={t('trader.coverage.search')} />
          </View>
        }
        renderItem={({ item: s }: { item: traderApi.CoverageSection }) => {
          const on = selected.has(s.id);
          return (
            <Pressable
              onPress={() => toggle(s.id)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              accessibilityLabel={label(s)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: theme.spacing.md,
                minHeight: 52,
                paddingHorizontal: theme.spacing.md,
                borderRadius: theme.radius.lg,
                borderWidth: 1,
                borderColor: on ? c.electric : c.border,
                backgroundColor: c.card,
              }}
            >
              <Icon name={on ? 'checkbox' : 'square-outline'} size={22} color={on ? c.electric : c.textMuted} />
              <Text variant="body" style={{ flex: 1 }}>
                {label(s)}
              </Text>
              {s.ordersEnabled === false ? <Text variant="small" tone="muted">{t('trader.coverage.closed')}</Text> : null}
            </Pressable>
          );
        }}
      />
    </Screen>
  );
}
