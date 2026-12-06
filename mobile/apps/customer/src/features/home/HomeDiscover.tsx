/**
 * Discovery content under the Home paths and «تركيب وصيانة» (parity with the web home,
 * frontend-client/components/home/HomeContent.tsx): categories, most requested parts,
 * Cabin Studio, completed projects, brands, client logos and Montra's own rating.
 *
 * Same data as the web:
 *   categories → GET /categories (storeApi.listCategories)          → /shop/category/[id]
 *   featured   → GET /client/items?featured=true&limit=8            → /shop/item/[id]
 *   projects   → GET /client/completed-projects (≥ 3 with a cover)  → /project/gallery[/id]
 *   brands     → GET /brands/public (top 12 by productCount)        → /shop/brand/[slug]
 *   clients    → GET /client/showcase-clients (homeApi)             (logos only)
 *   reviews    → GET /client/reviews/summary (≥ MIN_PUBLIC_REVIEWS)
 *
 * Speed (premium ق١٢): nothing here loads until the first paint and its interactions are
 * done (frame + entrance timer), then each block shows a skeleton in its own shape and loads
 * on its own. A block that fails or comes back empty hides itself: this is secondary
 * content, the Home's job is the paths above. No primary buttons here (ق١), and the ink
 * surface stays the hero's alone (ق٢): every block is a shadow-1 card or a plain row.
 */

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { router, type Href } from 'expo-router';
import {
  assetUrl,
  elevation,
  homeApi,
  Icon,
  localizedName,
  listSeparator,
  projectsApi,
  SectionHeader,
  SkeletonBox,
  Stars,
  storeApi,
  Text,
  useApi,
  useI18n,
  useTheme,
} from '@montra/core';
import { technicianRequestHref } from '../services/technicianRequest';
import { BrandChip } from '../store/components/BrandChip';
import { ItemCard, ITEM_CARD_HEIGHT } from '../store/components/ItemCard';
import { ProductImage } from '../store/components/ProductImage';
import { usePriceScope } from '../store/hooks/usePriceScope';
import { galleryTitle } from '../projects/gallery/labels';

export type DiscoverBlock = 'categories' | 'featured' | 'studio' | 'projects' | 'brands' | 'clients' | 'reviews';

const ALL: DiscoverBlock[] = ['categories', 'featured', 'studio', 'projects', 'brands', 'clients', 'reviews'];

/**
 * True once the first frame is on screen and the Home's entrance (Rise, 300 ms) has
 * run: a frame callback, then a timer past the entrance. (InteractionManager is
 * deprecated in current React Native.)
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

export function HomeDiscover({ blocks = ALL, inset = 20, spaced = false }: { blocks?: DiscoverBlock[]; inset?: number; spaced?: boolean }) {
  const ready = useAfterFirstPaint();
  if (!ready) return null;
  const has = (b: DiscoverBlock) => blocks.includes(b);
  return (
    <InsetContext.Provider value={inset}>
    <View style={[styles.stack, spaced ? styles.spaced : null]}>
      {has('categories') ? <CategoriesBlock /> : null}
      {has('featured') ? <FeaturedBlock /> : null}
      {has('studio') ? <StudioBlock /> : null}
      {has('projects') ? <ProjectsBlock /> : null}
      {has('brands') ? <BrandsBlock /> : null}
      {has('clients') ? <ClientsBlock /> : null}
      {has('reviews') ? <ReviewsBlock /> : null}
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
      <SectionHeader title={title} action={seeAll ? { label: t('roleHome.discover.seeAll'), onPress: () => router.push(seeAll) } : undefined} />
      {children}
    </View>
  );
}

// ─────────────────────────────────────────────────────────── categories

const CATEGORY_WIDTH = 112;

function CategoriesBlock() {
  const { t, locale } = useI18n();
  const theme = useTheme();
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
            <Pressable
              key={c.id}
              onPress={() => router.push({ pathname: '/shop/category/[id]', params: { id: c.id } })}
              accessibilityRole="button"
              accessibilityLabel={name}
              style={({ pressed }) => [styles.category, { backgroundColor: pressed ? theme.colors.background : theme.colors.card, borderRadius: theme.radius.lg }, elevation(1)]}
            >
              <ProductImage uri={assetUrl(c.image)} size={48} contentFit="cover" />
              <Text variant="small" center numberOfLines={2} style={{ color: theme.colors.text }}>
                {name}
              </Text>
            </Pressable>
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

// ─────────────────────────────────────────────────────────── cabin studio

function StudioBlock() {
  const { t } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const title = t('roleHome.discover.studioTitle');
  return (
    <View style={[styles.studio, { backgroundColor: c.card, borderRadius: theme.radius.lg }, elevation(1)]}>
      <Pressable
        onPress={() => router.push('/project/studio')}
        accessibilityRole="button"
        accessibilityLabel={`${title}${listSeparator()}${t('roleHome.discover.studioOpen')}`}
        style={({ pressed }) => [styles.studioMain, pressed ? { backgroundColor: c.background } : null]}
      >
        <View style={[styles.studioTile, { backgroundColor: c.actionSoft, borderRadius: theme.radius.md }]}>
          <Icon name="cube-outline" size={24} color={c.actionText} />
        </View>
        <View style={styles.flexGap}>
          <Text variant="small" tone="muted">
            {t('roleHome.discover.studioKicker')}
          </Text>
          <Text variant="label">{title}</Text>
          <Text variant="small" tone="muted">
            {t('roleHome.discover.studioBody')}
          </Text>
          <Text variant="small" style={{ color: c.actionText, fontWeight: '600' }}>
            {t('roleHome.discover.studioOpen')}
          </Text>
        </View>
        <Icon name="chevron-forward" size={20} color={c.iconFaint} flipRTL />
      </Pressable>
      <View style={[styles.hairline, { backgroundColor: c.divider }]} />
      <Pressable
        onPress={() => router.push(technicianRequestHref({ service: 'installation' }))}
        accessibilityRole="button"
        accessibilityLabel={t('roleHome.discover.studioInstall')}
        style={({ pressed }) => [styles.studioLink, pressed ? { backgroundColor: c.background } : null]}
      >
        <Icon name="construct-outline" size={20} color={c.actionText} />
        <Text variant="small" style={[styles.flex, { color: c.actionText, fontWeight: '600' }]}>
          {t('roleHome.discover.studioInstall')}
        </Text>
        <Icon name="chevron-forward" size={20} color={c.iconFaint} flipRTL />
      </Pressable>
    </View>
  );
}

// ─────────────────────────────────────────────────────────── completed projects

const PROJECT_WIDTH = 232;

function ProjectsBlock() {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const { data, loading, error } = useApi((signal) => projectsApi.completedProjects(signal), []);
  // Web showcaseProjects(): only with a cover, and only from three (one looks like an excuse).
  const withCover = (data ?? []).filter((p) => typeof p.images?.[0] === 'string' && !!p.images[0]);
  const projects = withCover.length >= 3 ? withCover.slice(0, 8) : [];
  if (loading) {
    return (
      <Block title={t('roleHome.discover.projects')}>
        <RailSkeleton width={PROJECT_WIDTH} height={216} count={2} />
      </Block>
    );
  }
  if (error || projects.length === 0) return null;
  return (
    <Block title={t('roleHome.discover.projects')} seeAll="/project/gallery">
      <Rail>
        {projects.map((p) => {
          const title = galleryTitle(p, locale);
          const meta = t('roleHome.discover.projectMeta', { count: p.floors, place: p.governorate });
          return (
            <Pressable
              key={p.id}
              onPress={() => router.push({ pathname: '/project/gallery/[id]', params: { id: p.id } })}
              accessibilityRole="button"
              accessibilityLabel={`${title}${listSeparator()}${meta}`}
              style={({ pressed }) => [styles.project, { backgroundColor: theme.colors.card, borderRadius: theme.radius.lg, opacity: pressed ? 0.9 : 1 }, elevation(1)]}
            >
              <Image
                source={{ uri: assetUrl(p.images[0]) ?? undefined }}
                style={[styles.projectImage, { backgroundColor: theme.colors.muted }]}
                contentFit="cover"
                transition={200}
                accessible={false}
              />
              <View style={styles.projectBody}>
                <Text variant="label" numberOfLines={1}>
                  {title}
                </Text>
                <Text variant="small" tone="muted" numberOfLines={1}>
                  {meta}
                </Text>
              </View>
            </Pressable>
          );
        })}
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

// ─────────────────────────────────────────────────────────── client logos

function ClientsBlock() {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const { data, loading, error } = useApi((signal) => homeApi.showcaseClients(signal), []);
  const clients = data ?? [];
  if (loading) {
    return (
      <Block title={t('roleHome.discover.clients')}>
        <RailSkeleton width={112} height={64} count={3} />
      </Block>
    );
  }
  if (error || clients.length === 0) return null;
  return (
    <Block title={t('roleHome.discover.clients')}>
      <Rail>
        {clients.map((c) => {
          const name = locale === 'ar' ? c.nameAr || c.name : c.name;
          return (
            <View
              key={c.id}
              accessible
              accessibilityLabel={name}
              style={[styles.client, { backgroundColor: theme.colors.card, borderRadius: theme.radius.lg }, elevation(1)]}
            >
              <Image source={{ uri: assetUrl(c.logo) ?? undefined }} style={styles.clientLogo} contentFit="contain" transition={200} accessible={false} />
            </View>
          );
        })}
      </Rail>
    </Block>
  );
}

// ─────────────────────────────────────────────────────────── Montra rating

function ReviewsBlock() {
  const { t } = useI18n();
  const theme = useTheme();
  const { data } = useApi((signal) => storeApi.reviewSummary(signal), []);
  // Hidden while loading, on error and below the minimum (same rule as the web).
  if (!storeApi.hasPublicRating(data)) return null;
  const rating = data.average.toFixed(1);
  const recent = data.recent.filter((r) => r.comment?.trim()).slice(0, 2);
  return (
    <Block title={t('roleHome.discover.reviews')}>
      <View style={[styles.reviews, { backgroundColor: theme.colors.card, borderRadius: theme.radius.lg }, elevation(1)]}>
        <View style={styles.ratingRow} accessible accessibilityLabel={t('roleHome.discover.reviewsA11y', { rating, count: data.count })}>
          <Text variant="heading" tabular>
            {rating}
          </Text>
          <View style={styles.flexGap}>
            <Stars rating={data.average} size={16} />
            <Text variant="small" tone="muted">
              {t('roleHome.discover.reviewsCount', { count: data.count })}
            </Text>
          </View>
        </View>
        {recent.map((r, i) => (
          <View key={`${r.date}-${i}`} style={styles.review}>
            <View style={[styles.hairline, { backgroundColor: theme.colors.divider }]} />
            <Stars rating={r.rating} size={12} />
            <Text variant="small" numberOfLines={3}>
              {r.comment}
            </Text>
            <Text variant="small" tone="muted" numberOfLines={1}>
              {[r.name, r.governorate].filter(Boolean).join(listSeparator())}
            </Text>
          </View>
        ))}
      </View>
    </Block>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 24 },
  /** Tops a 12 gap up to the 24 between sections (premium ق٣). */
  spaced: { marginTop: 12 },
  block: { gap: 12 },
  flex: { flex: 1 },
  flexGap: { flex: 1, gap: 4 },
  rowGap: { flexDirection: 'row', gap: 12, overflow: 'hidden' },
  // Rails run edge to edge (negative inset margin); content still starts on the Home's grid.
  rail: { gap: 12, paddingBottom: 8 },
  category: { width: CATEGORY_WIDTH, minHeight: 112, padding: 12, gap: 8, alignItems: 'center' },
  featuredCell: { width: FEATURED_WIDTH, height: ITEM_CARD_HEIGHT },
  studio: { overflow: 'hidden' },
  studioMain: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  studioTile: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  studioLink: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 48 },
  hairline: { height: StyleSheet.hairlineWidth },
  project: { width: PROJECT_WIDTH, overflow: 'hidden' },
  projectImage: { width: PROJECT_WIDTH, height: 152 },
  projectBody: { padding: 12, gap: 4 },
  client: { width: 112, height: 64, padding: 12, alignItems: 'center', justifyContent: 'center' },
  clientLogo: { width: 88, height: 40 },
  reviews: { padding: 16, gap: 12 },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  review: { gap: 4 },
});
