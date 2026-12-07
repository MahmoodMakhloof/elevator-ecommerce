/**
 * The catalogue on the Homes (web v11 BrowseSection parity): categories, featured
 * products and brands, right under the hero so browsing starts on the first screen.
 *
 * Same data as the web:
 *   categories → GET /categories (storeApi.listCategories)          → /shop/category/[id]
 *   featured   → GET /client/items?featured=true&limit=8            → /shop/item/[id]
 *   brands     → GET /brands/public (top 12 by productCount)        → /shop/brand/[slug]
 *
 * Speed (premium ق١٢): the blocks hold their place with skeletons in their own shape
 * from the first frame, and start loading once the first paint and the hero's entrance
 * are done. A block that fails or comes back empty hides itself (the store tab still
 * has the full catalogue). No primary buttons here (ق١); every tile is the core Card.
 * Client logos and the rating moved to HomeTrust; the cabin studio and the technicians
 * live once in HomeFeatures; completed projects stay inside /project (Montra does not
 * install, so they are not shown as Montra's work).
 */

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { assetUrl, Card, localizedName, SkeletonBox, storeApi, Text, useApi, useI18n } from '@montra/core';
import { BrandChip } from '../store/components/BrandChip';
import { ItemCard, ITEM_CARD_HEIGHT } from '../store/components/ItemCard';
import { ProductImage } from '../store/components/ProductImage';
import { usePriceScope } from '../store/hooks/usePriceScope';
import { SectionTitle } from './HomeParts';

export type DiscoverBlock = 'categories' | 'featured' | 'brands';

const ALL: DiscoverBlock[] = ['categories', 'featured', 'brands'];

/**
 * True once the first frame is on screen and the Home's entrance (Rise) has run: a frame
 * callback, then a timer past the entrance. (InteractionManager is deprecated in current RN.)
 */
function useAfterFirstPaint(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const frame = requestAnimationFrame(() => {
      timer = setTimeout(() => setReady(true), 350);
    });
    return () => {
      cancelAnimationFrame(frame);
      if (timer) clearTimeout(timer);
    };
  }, []);
  return ready;
}

/** The Home's horizontal padding: the rails bleed to the screen edge and start back on it. */
const InsetContext = createContext(20);

export function HomeDiscover({ blocks = ALL, inset = 20 }: { blocks?: DiscoverBlock[]; inset?: number }) {
  const ready = useAfterFirstPaint();
  const { t } = useI18n();
  const has = (b: DiscoverBlock) => blocks.includes(b);
  return (
    <InsetContext.Provider value={inset}>
      <View style={styles.stack}>
        {has('categories') ? (
          ready ? <CategoriesBlock /> : <Block title={t('roleHome.discover.categories')}><RailSkeleton width={CATEGORY_WIDTH} height={112} /></Block>
        ) : null}
        {has('featured') ? (
          ready ? <FeaturedBlock /> : <Block title={t('roleHome.discover.featured')}><RailSkeleton width={FEATURED_WIDTH} height={ITEM_CARD_HEIGHT} count={2} /></Block>
        ) : null}
        {has('brands') && ready ? <BrandsBlock /> : null}
      </View>
    </InsetContext.Provider>
  );
}

// ─────────────────────────────────────────────────────────── shared bits

function Rail({ children }: { children: ReactNode }) {
  const inset = useContext(InsetContext);
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={[styles.rail, { paddingHorizontal: inset }]}
      style={{ marginHorizontal: -inset }}
    >
      {children}
    </ScrollView>
  );
}

function RailSkeleton({ width, height, count = 3 }: { width: number; height: number; count?: number }) {
  const { t } = useI18n();
  return (
    <View style={styles.rowGap} accessibilityRole="progressbar" accessibilityLabel={t('common.a11y.loading')}>
      {Array.from({ length: count }).map((_, i) => (
        <SkeletonBox key={i} width={width} height={height} />
      ))}
    </View>
  );
}

function Block({ title, seeAll, children }: { title: string; seeAll?: Href; children: ReactNode }) {
  const { t } = useI18n();
  return (
    <View style={styles.block}>
      <SectionTitle title={title} action={seeAll ? { label: t('roleHome.discover.seeAll'), onPress: () => router.push(seeAll) } : undefined} />
      {children}
    </View>
  );
}

// ─────────────────────────────────────────────────────────── categories

const CATEGORY_WIDTH = 112;

function CategoriesBlock() {
  const { t, locale } = useI18n();
  const { data, loading, error } = useApi((signal) => storeApi.listCategories(signal), []);
  const top = (data ?? []).filter((c) => !c.parentId && c.isActive !== false).slice(0, 10);
  if (loading) {
    return (
      <Block title={t('roleHome.discover.categories')}>
        <RailSkeleton width={CATEGORY_WIDTH} height={112} />
      </Block>
    );
  }
  if (error || top.length === 0) return null;
  return (
    <Block title={t('roleHome.discover.categories')} seeAll="/shop">
      <Rail>
        {top.map((c) => {
          const name = localizedName(c, locale);
          return (
            <Card
              key={c.id}
              onPress={() => router.push({ pathname: '/shop/category/[id]', params: { id: c.id } })}
              accessibilityLabel={name}
              style={styles.category}
            >
              <ProductImage uri={assetUrl(c.image)} size={48} contentFit="cover" />
              <Text variant="label" center numberOfLines={2}>
                {name}
              </Text>
            </Card>
          );
        })}
      </Rail>
    </Block>
  );
}

// ─────────────────────────────────────────────────────────── featured products

const FEATURED_WIDTH = 168;

function FeaturedBlock() {
  const { t } = useI18n();
  const scope = usePriceScope();
  const { data, loading, error } = useApi((signal) => storeApi.listItems({ featured: true, limit: 8 }, signal), [scope]);
  const items = data?.items ?? [];
  if (loading) {
    return (
      <Block title={t('roleHome.discover.featured')}>
        <RailSkeleton width={FEATURED_WIDTH} height={ITEM_CARD_HEIGHT} count={2} />
      </Block>
    );
  }
  if (error || items.length === 0) return null;
  return (
    <Block title={t('roleHome.discover.featured')} seeAll="/shop/search">
      <Rail>
        {items.map((item) => (
          <View key={item.id} style={styles.featuredCell}>
            <ItemCard item={item} />
          </View>
        ))}
      </Rail>
    </Block>
  );
}

// ─────────────────────────────────────────────────────────── brands

function BrandsBlock() {
  const { t } = useI18n();
  const { data, loading, error } = useApi((signal) => storeApi.listBrands(signal), []);
  // Web topBrands(): brands with products, most products first, 12 at most.
  const brands = (data ?? [])
    .filter((b) => (b.productCount ?? 0) > 0)
    .sort((a, b) => (b.productCount ?? 0) - (a.productCount ?? 0))
    .slice(0, 12);
  if (loading) {
    return (
      <Block title={t('roleHome.discover.brands')}>
        <RailSkeleton width={96} height={88} count={4} />
      </Block>
    );
  }
  if (error || brands.length === 0) return null;
  return (
    <Block title={t('roleHome.discover.brands')} seeAll="/shop/brands">
      <Rail>
        {brands.map((b) => (
          <BrandChip key={b.id} brand={b} />
        ))}
      </Rail>
    </Block>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 24 },
  block: { gap: 12 },
  rowGap: { flexDirection: 'row', gap: 12, overflow: 'hidden' },
  // Rails run edge to edge (negative inset margin); content still starts on the Home's grid.
  rail: { gap: 12, paddingBottom: 8 },
  category: { width: CATEGORY_WIDTH, minHeight: 112, padding: 12, gap: 8, alignItems: 'center' },
  featuredCell: { width: FEATURED_WIDTH, height: ITEM_CARD_HEIGHT },
});
