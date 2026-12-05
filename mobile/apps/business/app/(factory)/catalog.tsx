/**
 * OWNER: agent "business-factory-shared" — Cabin catalog / prices of the factory.
 *
 * The platform owns the cabin catalog (option groups + options); a factory only
 * prices it (GET/PUT /cabin/manufacturer/price-book) and sets its base pricing,
 * size range and capacity (GET/PUT /cabin/manufacturer/pricing). The old
 * per-factory materials/floors/door-styles writes answer 410 Gone, so there is
 * no "add product" here: a factory asks support for a new option instead.
 * Coverage matters — any design using an unpriced option is never offered.
 * «منتجاتي وأسعاري» tab of the factory: standard catalog prices, base pricing and
 * dimension limits (/factory/catalog/pricing), and the used market (docs/UX_IA.md §2).
 */

import { useCallback, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import {
  Badge,
  Button,
  Card,
  cabinApi,
  EmptyState,
  ErrorState,
  formatMoney,
  ListItem,
  Loading,
  Screen,
  SectionHeader,
  Text,
  useApi,
  useI18n,
  useTheme,
  listSeparator,
} from '@montra/core';
import { pickName } from '../../src/features/factory/format';

export default function FactoryCatalogScreen() {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const first = useRef(true);
  const { data, error, loading, refreshing, refresh, reload } = useApi(async (signal) => {
    const [book, pricing] = await Promise.all([cabinApi.getPriceBook(signal), cabinApi.getPricing(signal)]);
    return { book, pricing };
  }, []);

  // Coming back from an editor: show the saved coverage without a manual pull.
  useFocusEffect(
    useCallback(() => {
      if (first.current) first.current = false;
      else void refresh();
    }, [refresh]),
  );

  if (loading) return <Loading />;
  if (error && !data) {
    return (
      <Screen>
        <ErrorState error={error} message={t('factory.catalog.loadError')} onRetry={reload} />
      </Screen>
    );
  }
  if (!data) return null;

  const { book, pricing } = data;
  const priced = book.groups.reduce((s, g) => s + g.pricedCount, 0);
  const total = book.groups.reduce((s, g) => s + g.totalCount, 0);
  const requiredGaps = book.groups.filter((g) => g.isRequired && g.totalCount > 0 && g.pricedCount === 0).map((g) => pickName(g.name, g.nameAr, locale));
  const ratio = total ? priced / total : 0;
  const currency = pricing?.currency ?? 'EGP';

  return (
    <Screen scroll refreshing={refreshing} onRefresh={refresh}>
      <Text variant="body">{t('factory.catalog.intro')}</Text>

      <Card style={styles.card} onPress={() => router.push('/factory/catalog/pricing')} accessibilityLabel={t('factory.catalog.base')}>
        <View style={styles.row}>
          <Text variant="heading" style={styles.flex}>
            {t('factory.catalog.base')}
          </Text>
          {pricing ? (
            <Badge
              label={pricing.isActive ? t('factory.catalog.baseActive') : t('factory.catalog.baseInactive')}
              tone={pricing.isActive ? 'success' : 'warning'}
            />
          ) : null}
        </View>
        {pricing ? (
          <Text variant="caption">
            {t('factory.catalog.baseSummary', {
              price: formatMoney(pricing.basePrice, currency, null, locale),
              days: t('factory.units.days', { count: pricing.leadTimeDays }),
            })}
          </Text>
        ) : (
          <Text variant="bodyStrong" tone="danger">
            {t('factory.catalog.baseNotSet')}
          </Text>
        )}
      </Card>

      {book.groups.length === 0 ? (
        <EmptyState icon="albums-outline" title={t('factory.catalog.empty')} />
      ) : (
        <>
          <Card style={styles.card}>
            <Text variant="bodyStrong">{t('factory.catalog.progress', { priced, total })}</Text>
            <View
              style={[styles.track, { backgroundColor: theme.colors.muted, borderRadius: theme.radius.full }]}
              accessibilityRole="progressbar"
              accessibilityValue={{ min: 0, max: total, now: priced }}
            >
              <View
                style={[
                  styles.fill,
                  { width: `${Math.round(ratio * 100)}%`, borderRadius: theme.radius.full, backgroundColor: ratio >= 1 ? theme.colors.success : theme.colors.electric },
                ]}
              />
            </View>
            {requiredGaps.length ? (
              <Text variant="caption" tone="danger">
                {t('factory.catalog.requiredGap', { groups: requiredGaps.join(listSeparator(locale)) })}
              </Text>
            ) : (
              <Text variant="caption">{ratio >= 1 ? t('factory.catalog.complete') : t('factory.catalog.incomplete')}</Text>
            )}
          </Card>

          <Card padded={false}>
            {book.groups.map((g) => {
              const name = pickName(g.name, g.nameAr, locale);
              const gap = g.isRequired && g.pricedCount === 0;
              return (
                <ListItem
                  key={g.groupId}
                  title={name}
                  subtitle={g.isRequired ? t('factory.catalog.required') : undefined}
                  accessibilityLabel={`${t('factory.catalog.openGroupA11y', { name })}${listSeparator()}${t('factory.catalog.groupProgress', { priced: g.pricedCount, total: g.totalCount })}`}
                  trailing={
                    <Badge
                      label={t('factory.catalog.groupProgress', { priced: g.pricedCount, total: g.totalCount })}
                      tone={gap ? 'danger' : g.pricedCount >= g.totalCount ? 'success' : 'warning'}
                    />
                  }
                  onPress={() => router.push({ pathname: '/factory/catalog/[id]', params: { id: g.groupId } })}
                />
              );
            })}
          </Card>
        </>
      )}

      <Card padded={false}>
        <ListItem leading="pricetags-outline" title={t('used.hub.title')} chevron onPress={() => router.push('/used')} />
      </Card>

      <Card style={styles.card}>
        <SectionHeader title={t('factory.catalog.requestOption')} />
        <Text variant="caption">{t('factory.catalog.addNote')}</Text>
        <Button label={t('factory.catalog.requestOption')} variant="outline" icon="add-circle-outline" onPress={() => router.push('/account/support/new')} />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  track: { height: 8, overflow: 'hidden' },
  fill: { height: 8 },
});
