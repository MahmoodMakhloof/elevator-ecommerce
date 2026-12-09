/**
 * One fault code (growth item 3): native twin of the web
 * /fault-codes/<brand>/<model>/<code>, on the public API (reviewed codes only).
 * «اطلب القطعة» opens the part request prefilled with the part, the board brand
 * and a note naming the model and code (same note as the web,
 * guides.faultCodes.requestNote); everything stays editable there.
 */

import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Button, Chip, DetailSkeleton, EmptyState, ErrorState, Icon, Text, elevation, faultCodesApi, useApi, useI18n, useTheme } from '@montra/core';
import { technicianRequestHref } from '../../../../src/features/services/technicianRequest';

export default function FaultCodeScreen() {
  const theme = useTheme();
  const c = theme.colors;
  const { t, locale } = useI18n();
  const p = useLocalSearchParams<{ brand: string; model: string; code: string }>();
  const res = useApi((signal) => faultCodesApi.getFaultCode(String(p.brand), String(p.model), String(p.code), signal), [p.brand, p.model, p.code]);
  const d = res.data;
  const en = locale === 'en';

  if (res.loading) return <DetailSkeleton />;
  if (res.error) return <ErrorState error={res.error} onRetry={res.retry} />;
  if (!d) return <EmptyState icon="alert-circle-outline" title={t('guides.faultCodes.notFound')} />;

  const brand = !en && d.brand.nameAr ? d.brand.nameAr : d.brand.name;
  const board = [d.brand.name, d.model.name, d.model.version].filter(Boolean).join(' ');
  const meaning = en && d.meaningEn ? d.meaningEn : d.meaningAr;
  const causes = en && d.causesEn.length ? d.causesEn : d.causesAr;
  const steps = en && d.checkStepsEn.length ? d.checkStepsEn : d.checkStepsAr;
  const partName = (x: { name: string; nameAr: string | null }) => (!en && x.nameAr ? x.nameAr : x.name);
  // Same note as the web link (frontend-client/lib/fault-codes/request.ts).
  const note = t('guides.faultCodes.requestNote', { board, code: d.code });

  const requestPart = (part?: { name: string; nameAr: string | null }, categoryId?: string) =>
    router.push({
      pathname: '/request/new',
      params: {
        from: 'fault',
        title: (part ? partName(part) : t('guides.faultCodes.partFor', { board: `${d.brand.name} ${d.model.name}` })).slice(0, 200),
        brand: d.brand.name.slice(0, 100),
        ...(categoryId ? { categoryId } : {}),
        note: note.slice(0, 500),
      },
    });
  const first = d.relatedItems[0];
  const firstCat = d.relatedCategories[0];

  return (
    <View style={[styles.flex, { backgroundColor: c.background }]}>
      <Stack.Screen options={{ title: d.code }} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.hero, { backgroundColor: c.ink }]}>
          <Text variant="caption" style={{ color: c.onInkMuted }}>
            {[brand, d.model.name, d.model.version].filter(Boolean).join(' · ')}
          </Text>
          <Text variant="title" accessibilityRole="header" style={[{ color: c.onInk }, styles.ltr]}>
            {d.code}
          </Text>
        </View>

        <View style={styles.body}>
          <View style={[styles.card, { backgroundColor: c.card, borderRadius: theme.radius.lg }, elevation(1)]}>
            <Text variant="subheading" accessibilityRole="header">
              {t('guides.faultCodes.meaning')}
            </Text>
            <Text variant="body">{meaning}</Text>
            <Button
              label={t('guides.faultCodes.requestPart')}
              icon="cart-outline"
              variant="primary"
              fullWidth
              onPress={() => (first ? requestPart(first, first.categoryId) : firstCat ? requestPart(firstCat, firstCat.id) : requestPart())}
            />
            <Button label={t('guides.faultCodes.hireTech')} icon="construct-outline" variant="outline" fullWidth onPress={() => router.push(technicianRequestHref({ service: 'repair' }))} />
          </View>

          {causes.length ? (
            <View style={styles.section}>
              <Text variant="subheading" accessibilityRole="header">
                {t('guides.faultCodes.causes')}
              </Text>
              {causes.map((x) => (
                <View key={x} style={styles.line}>
                  <Icon name="checkmark-circle-outline" size={18} color={c.actionText} />
                  <Text variant="body" style={styles.flex}>
                    {x}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}

          {steps.length ? (
            <View style={styles.section}>
              <Text variant="subheading" accessibilityRole="header">
                {t('guides.faultCodes.steps')}
              </Text>
              <View style={[styles.warn, { backgroundColor: c.warningSoft, borderRadius: theme.radius.md }]}>
                <Icon name="warning-outline" size={18} color={c.warning} />
                <Text variant="caption" style={styles.flex}>
                  {t('guides.faultCodes.stepsWarn')}
                </Text>
              </View>
              {steps.map((x, i) => (
                <View key={x} style={styles.line}>
                  <Text variant="bodyStrong" tabular>
                    {String(i + 1)}.
                  </Text>
                  <Text variant="body" style={styles.flex}>
                    {x}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}

          {d.relatedItems.length || d.relatedCategories.length ? (
            <View style={styles.section}>
              <Text variant="subheading" accessibilityRole="header">
                {t('guides.faultCodes.relatedParts')}
              </Text>
              <View style={styles.chips}>
                {d.relatedItems.map((it) => (
                  <Chip key={it.id} label={partName(it)} onPress={() => requestPart(it, it.categoryId)} />
                ))}
                {d.relatedCategories.map((cat) => (
                  <Chip key={cat.id} label={partName(cat)} onPress={() => requestPart(cat, cat.id)} />
                ))}
              </View>
            </View>
          ) : null}

          <View style={[styles.card, { backgroundColor: c.muted, borderRadius: theme.radius.md }]}>
            <Text variant="caption">
              {t('guides.faultCodes.source')}: {d.source.type === 'MANUFACTURER_MANUAL' ? t('guides.faultCodes.sourceManual') : t('guides.faultCodes.sourceTech')} — {d.source.note}
            </Text>
            {d.source.url ? (
              <Text variant="label" tone="link" accessibilityRole="link" onPress={() => void Linking.openURL(d.source.url as string)}>
                {d.source.url}
              </Text>
            ) : null}
          </View>

          {d.siblings.length ? (
            <View style={styles.section}>
              <Text variant="subheading" accessibilityRole="header">
                {t('guides.faultCodes.otherCodes')}
              </Text>
              <View style={styles.chips}>
                {d.siblings.map((s) => (
                  <Chip
                    key={s.codeSlug}
                    label={s.code}
                    onPress={() => router.push(`/fault-codes/${encodeURIComponent(d.brand.slug)}/${encodeURIComponent(d.model.slug)}/${encodeURIComponent(s.codeSlug)}`)}
                  />
                ))}
              </View>
            </View>
          ) : null}
          <Text variant="small" tone="muted">
            {board}
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingBottom: 32 },
  hero: { padding: 20, gap: 6 },
  body: { padding: 16, gap: 16 },
  card: { padding: 16, gap: 12 },
  section: { gap: 10 },
  line: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  warn: { flexDirection: 'row', gap: 8, padding: 10, alignItems: 'flex-start' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  ltr: { writingDirection: 'ltr' },
});
