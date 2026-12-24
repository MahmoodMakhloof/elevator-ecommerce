/**
 * Fault codes inside the parts search: a technician types «E21» in the one search field and
 * gets the code's meaning above the products. Only for text that looks like a code, or when
 * no product matches, so a search for a part stays a list of parts.
 */

import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Icon, SectionHeader, SegmentTile, Text, elevation, faultCodesApi, inReadingOrder, joinList, useApi, useFaultText, useTheme } from '@montra/core';

const MAX = 3;

/** «E21», «ER 45», «F-07», «21»: short, with a digit. */
const looksLikeCode = (q: string) => q.length <= 10 && /\d/.test(q) && /^[A-Za-z0-9 ._-]+$/.test(q);

export function FaultHits({ q, noProducts }: { q: string; noProducts: boolean }) {
  const theme = useTheme();
  const { t, lang, meaning: meaningOf, note, board } = useFaultText();
  const c = theme.colors;
  const on = q.length > 1 && (looksLikeCode(q) || noProducts);
  const res = useApi((signal) => faultCodesApi.searchFaultCodes(q, signal), [q], { enabled: on });
  const hits = on ? (res.data ?? []).slice(0, MAX) : [];
  if (!hits.length) return null;
  return (
    <View style={styles.wrap}>
      <SectionHeader title={t('guides.faultCodes.title')} action={{ label: t('roleHome.all'), onPress: () => router.push({ pathname: '/fault-codes', params: { q } }) }} />
      <View style={[{ backgroundColor: c.card, borderRadius: theme.radius.lg }, elevation(1)]}>
        {hits.map((h, i) => {
          const meaning = meaningOf(h);
          return (
            <Pressable
              key={h.path}
              onPress={() => router.push(`/fault-codes/${encodeURIComponent(h.brand.slug)}/${encodeURIComponent(h.model.slug)}/${encodeURIComponent(h.codeSlug)}`)}
              accessibilityRole="button"
              accessibilityLabel={joinList([h.code, board(h), meaning], lang)}
              style={({ pressed }) => [styles.row, i > 0 && { borderTopWidth: 1, borderTopColor: c.divider }, pressed && styles.pressed]}
            >
              {h.segments || note(h) ? (
                <SegmentTile lit={h.segments ?? ''} flashing={!h.segments} label={h.segments ? t('common.faults.shapeOf', { code: h.code }) : note(h)} />
              ) : (
                <View style={[styles.tile, { backgroundColor: c.actionSoft, borderRadius: theme.radius.sm }]}>
                  <Icon name="hardware-chip-outline" size={22} color={c.actionText} />
                </View>
              )}
              <View style={styles.text}>
                <Text variant="bodyStrong" numberOfLines={1} style={styles.code}>
                  {meaning}
                </Text>
                <Text variant="small" tone="muted" numberOfLines={1}>
                  {inReadingOrder([h.code, board(h)].join(' · '), lang)}
                </Text>
              </View>
              <Icon name="chevron-forward" size={20} color={c.tabInactive} flipRTL />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 12, paddingTop: 4, paddingBottom: 12, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, minHeight: 68 },
  tile: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, minWidth: 0 },
  code: { fontWeight: '700' },
  pressed: { opacity: 0.7 },
});
