import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MontraLogo, Text, useTheme } from '@montra/core';
import { onInkSelected, radii, space } from './tokens';

/**
 * The navy header of the supply-side home: the Montra logo and the end slot (assistant,
 * bell) on the first row (owner 2026-12-21), then the title with the business's name at
 * the other end of the same line, then a row of filters on ink.
 * Draws under the status bar (the tab header is hidden by the screen).
 */
export function InkHeader({ title, aside, end, children }: { title: string; aside?: string | null; end?: ReactNode; children?: ReactNode }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const c = theme.colors;
  return (
    <View style={[styles.wrap, { backgroundColor: c.ink, paddingTop: insets.top + space.s8 }]}>
      <View style={styles.top}>
        <MontraLogo tone="ink" height={22} />
        <View style={styles.end}>{end}</View>
      </View>
      <View style={styles.titles}>
        <Text variant="title" accessibilityRole="header" style={{ color: c.onInk }} numberOfLines={1}>
          {title}
        </Text>
        {aside ? (
          <Text variant="small" style={[styles.aside, { color: c.onInkMuted }]} numberOfLines={1}>
            {aside}
          </Text>
        ) : null}
      </View>
      {children}
    </View>
  );
}

export interface InkFilter<K extends string> {
  key: K;
  label: string;
  count?: number;
}

/**
 * Filter pills on the navy header: selected = white pill with ink text, others ink-2 with
 * white text; the count follows the label («ينتظر سعرك 4»). The row runs to the screen edges.
 */
export function InkFilters<K extends string>({ options, value, onChange, label }: { options: InkFilter<K>[]; value: K; onChange: (k: K) => void; label: string }) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.filters} accessibilityRole="tablist" accessibilityLabel={label}>
      {options.map((o) => {
        const on = o.key === value;
        const text = o.count !== undefined ? `${o.label} ${o.count}` : o.label;
        return (
          <Pressable
            key={o.key}
            onPress={() => onChange(o.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={text}
            hitSlop={{ top: 2, bottom: 2 }}
            style={({ pressed }) => [styles.pill, { backgroundColor: on ? onInkSelected.bg : c.ink2, opacity: pressed ? 0.85 : 1 }]}
          >
            <Text variant="label" style={{ color: on ? onInkSelected.fg : c.onInk, fontWeight: on ? '700' : '500' }} tabular numberOfLines={1}>
              {text}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: space.s16, paddingBottom: space.s16, gap: space.s8 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.s8, minHeight: 48 },
  end: { flexDirection: 'row', alignItems: 'center', gap: space.s8 },
  titles: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space.s12 },
  aside: { fontSize: 13, flexShrink: 1 },
  bleed: { marginHorizontal: -space.s16, marginTop: space.s4 },
  filters: { gap: space.s8, paddingHorizontal: space.s16 },
  pill: { minHeight: 44, paddingHorizontal: 14, borderRadius: radii.control, alignItems: 'center', justifyContent: 'center' },
});
