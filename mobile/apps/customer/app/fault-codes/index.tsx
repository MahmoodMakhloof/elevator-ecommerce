/**
 * «أكواد الأعطال» search (growth item 3): native twin of the web /fault-codes,
 * on the public API (reviewed codes only, backend/src/fault-codes). A result
 * opens the code screen, which has the same «اطلب القطعة» as the web page.
 */

import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { EmptyState, ErrorState, Icon, ListSkeleton, SearchField, Text, elevation, faultCodesApi, useApi, useI18n, useTheme } from '@montra/core';
import { technicianRequestHref } from '../../src/features/services/technicianRequest';

export default function FaultCodesSearchScreen() {
  const theme = useTheme();
  const c = theme.colors;
  const { t, locale } = useI18n();
  // `?q=`: opened from the parts search with what was typed there.
  const params = useLocalSearchParams<{ q?: string }>();
  const [input, setInput] = useState(typeof params.q === 'string' ? params.q : '');
  const [q, setQ] = useState(input.trim().slice(0, 60));

  // Search while typing, 300 ms after the last keystroke.
  useEffect(() => {
    const id = setTimeout(() => setQ(input.trim().slice(0, 60)), 300);
    return () => clearTimeout(id);
  }, [input]);

  const res = useApi((signal) => (q ? faultCodesApi.searchFaultCodes(q, signal) : Promise.resolve([])), [q]);
  const hits = res.data ?? [];

  return (
    <View style={[styles.flex, { backgroundColor: c.background }]}>
      <Stack.Screen options={{ title: t('guides.faultCodes.title') }} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        <View style={[styles.hero, { backgroundColor: c.ink }]}>
          <Text variant="title" accessibilityRole="header" style={{ color: c.onInk }}>
            {t('guides.faultCodes.heroTitle')}
          </Text>
          <Text variant="caption" style={{ color: c.onInkMuted }}>
            {t('guides.faultCodes.heroText')}
          </Text>
          <SearchField
            value={input}
            onChangeText={setInput}
            placeholder={t('guides.faultCodes.searchPlaceholder')}
            clearLabel={t('guides.hub.clear')}
            autoCapitalize="characters"
            maxLength={60}
          />
        </View>

        <View style={styles.body}>
          {!q ? (
            <EmptyState icon="search-outline" title={t('guides.faultCodes.startTitle')} message={t('guides.faultCodes.startText')} />
          ) : res.loading ? (
            <ListSkeleton rows={4} />
          ) : res.error ? (
            <ErrorState error={res.error} onRetry={res.retry} />
          ) : !hits.length ? (
            <EmptyState
              icon="search-outline"
              title={t('guides.faultCodes.noResultsTitle')}
              message={t('guides.faultCodes.noResultsText')}
              action={{ label: t('guides.faultCodes.hireTech'), icon: 'construct-outline', onPress: () => router.push(technicianRequestHref({ service: 'repair' })) }}
            />
          ) : (
            hits.map((h) => {
              const brand = locale === 'ar' && h.brand.nameAr ? h.brand.nameAr : h.brand.name;
              return (
                <Pressable
                  key={h.path}
                  onPress={() => router.push(`/fault-codes/${encodeURIComponent(h.brand.slug)}/${encodeURIComponent(h.model.slug)}/${encodeURIComponent(h.codeSlug)}`)}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.row, { backgroundColor: c.card, borderRadius: theme.radius.lg, opacity: pressed ? 0.85 : 1 }, elevation(1)]}
                >
                  <Text variant="bodyStrong" style={styles.ltr}>
                    {h.code}
                  </Text>
                  <Text variant="caption" tone="muted">
                    {[brand, h.model.name, h.model.version].filter(Boolean).join(' · ')}
                  </Text>
                  <Text variant="body" numberOfLines={2}>
                    {locale === 'en' && h.meaningEn ? h.meaningEn : h.meaningAr}
                  </Text>
                </Pressable>
              );
            })
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingBottom: 32 },
  hero: { padding: 20, gap: 10 },
  body: { padding: 16, gap: 10 },
  row: { padding: 14, gap: 4, minHeight: 64 },
  ltr: { writingDirection: 'ltr' },
});
