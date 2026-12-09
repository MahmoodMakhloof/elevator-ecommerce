/**
 * «أكواد الأعطال» search (growth item 3): native twin of the web /fault-codes,
 * on the public API (reviewed codes only, backend/src/fault-codes). A result
 * opens the code screen, which has the same «اطلب القطعة» as the web page.
 */

import { useEffect, useState } from 'react';
import { I18nManager, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { EmptyState, ErrorState, Icon, ListSkeleton, Text, elevation, faultCodesApi, useApi, useFontStyle, useI18n, useTheme } from '@montra/core';
import { technicianRequestHref } from '../../src/features/services/technicianRequest';

export default function FaultCodesSearchScreen() {
  const theme = useTheme();
  const c = theme.colors;
  const font = useFontStyle();
  const { t, locale } = useI18n();
  const [input, setInput] = useState('');
  const [q, setQ] = useState('');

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
          <View style={[styles.box, { backgroundColor: c.card, borderRadius: theme.radius.md }]}>
            <Icon name="search" size={20} color={c.textMuted} />
            <TextInput
              value={input}
              onChangeText={setInput}
              placeholder={t('guides.faultCodes.searchPlaceholder')}
              placeholderTextColor={c.textMuted}
              returnKeyType="search"
              autoCorrect={false}
              autoCapitalize="characters"
              maxLength={60}
              accessibilityRole="search"
              accessibilityLabel={t('guides.faultCodes.searchPlaceholder')}
              style={[styles.input, { color: c.text, textAlign: I18nManager.isRTL ? 'right' : 'left', includeFontPadding: false }, font('400')]}
            />
          </View>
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
  box: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingHorizontal: 12 },
  input: { flex: 1, fontSize: 16, paddingVertical: 8 },
  body: { padding: 16, gap: 10 },
  row: { padding: 14, gap: 4, minHeight: 64 },
  ltr: { writingDirection: 'ltr' },
});
