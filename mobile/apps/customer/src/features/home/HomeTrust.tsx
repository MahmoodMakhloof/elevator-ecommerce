/**
 * «يثق بنا التجار والعملاء» (web v11 TrustSection parity): proof, each kind once and only
 * from real data. Nothing is padded or invented:
 *  - numbers: verified traders with a public page (GET /public/traders) and verified,
 *    listed technicians/companies (GET /providers total) from MIN_VERIFIED up; parts in
 *    the store (GET /client/items total) and brands with products (GET /brands/public);
 *    a count that fails or is too small is left out;
 *  - client logos (GET /client/showcase-clients);
 *  - Montra's public rating and up to two recent comments (GET /client/reviews/summary,
 *    from MIN_PUBLIC_REVIEWS).
 * With none of these the section is not rendered. Skeleton while the numbers load.
 * No reassurance line here: the Home says it once, under the primary button (ق١٠).
 */

import { ScrollView, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import {
  assetUrl,
  Card,
  homeApi,
  Icon,
  listSeparator,
  servicesApi,
  SkeletonBox,
  Stars,
  storeApi,
  Text,
  useApi,
  useI18n,
  useTheme,
} from '@montra/core';
import { SectionTitle } from './HomeParts';

/** Below this a verified count reads as weakness, not proof (same as the web). */
export const MIN_VERIFIED = 10;

type StatKey = 'traders' | 'providers' | 'products' | 'brands';

/** The numbers worth showing, in a fixed order (pure: unit-testable). */
export function trustNumbers(stats: Partial<Record<StatKey, number | null | undefined>>): Array<[StatKey, number]> {
  const ok = (v: number | null | undefined, min: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= min;
  const out: Array<[StatKey, number]> = [];
  if (ok(stats.traders, MIN_VERIFIED)) out.push(['traders', stats.traders]);
  if (ok(stats.providers, MIN_VERIFIED)) out.push(['providers', stats.providers]);
  if (ok(stats.products, 1)) out.push(['products', stats.products]);
  if (ok(stats.brands, 1)) out.push(['brands', stats.brands]);
  return out;
}

export function HomeTrust({ inset = 20 }: { inset?: number }) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const traders = useApi((signal) => homeApi.publicTraderCount(signal), []);
  const providers = useApi((signal) => servicesApi.directory({ limit: 1 }, signal), []);
  const products = useApi((signal) => storeApi.listItems({ limit: 1 }, signal), []);
  const brands = useApi((signal) => storeApi.listBrands(signal), []);
  const clients = useApi((signal) => homeApi.showcaseClients(signal), []);
  const reviews = useApi((signal) => storeApi.reviewSummary(signal), []);

  const numbers = trustNumbers({
    traders: traders.data,
    providers: providers.data?.total,
    products: products.data?.total,
    brands: brands.data ? brands.data.filter((b) => (b.productCount ?? 0) > 0).length : undefined,
  });
  const logos = clients.data ?? [];
  const rating = storeApi.hasPublicRating(reviews.data) ? reviews.data : null;
  const loading = [traders, providers, products, brands].some((x) => x.loading);

  if (loading && !numbers.length) {
    return (
      <View style={styles.gap} accessibilityRole="progressbar" accessibilityLabel={t('common.a11y.loading')}>
        <SectionTitle title={t('roleHome.customer.trust.title')} />
        <View style={styles.grid}>
          <SkeletonBox height={84} style={styles.cell} />
          <SkeletonBox height={84} style={styles.cell} />
        </View>
      </View>
    );
  }
  if (!numbers.length && !logos.length && !rating) return null;

  const recent = rating ? rating.recent.filter((r) => r.comment?.trim()).slice(0, 2) : [];
  return (
    <View style={styles.gap}>
      <SectionTitle title={t('roleHome.customer.trust.title')} />
      {numbers.length ? (
        <View style={styles.grid}>
          {numbers.map(([k, v]) => {
            const label = t(`roleHome.customer.trust.${k}`);
            const n = v.toLocaleString('en-US');
            return (
              <Card key={k} style={styles.cell}>
                <View accessible accessibilityLabel={`${n} ${label}`} style={styles.stat}>
                  <Text variant="title" tabular style={styles.ltr}>
                    {n}
                  </Text>
                  <Text variant="small" tone="muted">
                    {label}
                  </Text>
                </View>
              </Card>
            );
          })}
        </View>
      ) : null}

      {logos.length ? (
        <View style={styles.gap}>
          <Text variant="label" tone="muted">
            {t('roleHome.customer.trust.clients')}
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ marginHorizontal: -inset }}
            contentContainerStyle={[styles.rail, { paddingHorizontal: inset }]}
          >
            {logos.map((c) => {
              const name = locale === 'ar' ? c.nameAr || c.name : c.name;
              return (
                <Card key={c.id} style={styles.client}>
                  <View accessible accessibilityRole="image" accessibilityLabel={name} style={styles.logoBox}>
                    <Image source={{ uri: assetUrl(c.logo) ?? undefined }} style={styles.logo} contentFit="contain" transition={200} accessible={false} />
                  </View>
                </Card>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      {rating ? (
        <Card>
          <View style={styles.reviews}>
            <View
              style={styles.ratingRow}
              accessible
              accessibilityLabel={t('roleHome.customer.trust.ratingA11y', { rating: rating.average.toFixed(1), count: rating.count })}
            >
              <Icon name="star" size={20} color={theme.colors.signal} />
              <Text variant="title" tabular style={styles.ltr}>
                {rating.average.toFixed(1)}
              </Text>
              <Text variant="small" tone="muted" style={styles.flex}>
                {t('roleHome.customer.trust.rating', { count: rating.count })}
              </Text>
            </View>
            {recent.map((r, i) => (
              <View key={`${r.date}-${i}`} style={[styles.review, { borderTopColor: theme.colors.divider }]}>
                <Stars rating={r.rating} size={12} />
                <Text variant="caption">
                  {r.comment}
                </Text>
                <Text variant="small" tone="muted">
                  {[r.name, r.governorate].filter(Boolean).join(listSeparator())}
                </Text>
              </View>
            ))}
          </View>
        </Card>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gap: { gap: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  // Two per row at 360dp (inner width 320: 2 × 154 + 12).
  cell: { flexBasis: '46%', flexGrow: 1, minHeight: 84 },
  stat: { gap: 4 },
  ltr: { writingDirection: 'ltr', alignSelf: 'flex-start' },
  rail: { gap: 12, paddingBottom: 8 },
  client: { width: 112, height: 64, padding: 12 },
  logoBox: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  logo: { width: 88, height: 40 },
  reviews: { gap: 12 },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  review: { gap: 4, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12 },
});
