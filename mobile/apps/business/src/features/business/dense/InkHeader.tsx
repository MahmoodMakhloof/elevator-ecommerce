import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text, useTheme } from '@montra/core';
import { radii, space } from './tokens';

/**
 * The navy header of the supply-side home (S-Trader): title (17/700), one
 * secondary line, an end slot (status pill, bell) and a row of filters on ink.
 * Draws under the status bar (the tab header is hidden by the screen).
 */
export function InkHeader({ title, subtitle, end, children }: { title: string; subtitle?: string | null; end?: ReactNode; children?: ReactNode }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const c = theme.colors;
  return (
    <View style={[styles.wrap, { backgroundColor: c.ink, paddingTop: insets.top + space.s16 }]}>
      <View style={styles.top}>
        <View style={styles.titles}>
          <Text accessibilityRole="header" style={{ color: c.onInk, fontSize: 17, fontWeight: '700', lineHeight: 24 }} numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? (
            <Text variant="small" style={{ color: c.onInkMuted }} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {end}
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
 * Filter pills on the navy header: selected = white pill with ink text, others
 * ink-2 with white text; the count follows the label in Latin digits («الكل · 12»).
 */
export function InkFilters<K extends string>({ options, value, onChange, label }: { options: InkFilter<K>[]; value: K; onChange: (k: K) => void; label: string }) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters} accessibilityLabel={label}>
      {options.map((o) => {
        const on = o.key === value;
        const text = o.count !== undefined ? `${o.label} · ${o.count}` : o.label;
        return (
          <Pressable
            key={o.key}
            onPress={() => onChange(o.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={text}
            hitSlop={{ top: 4, bottom: 4 }}
            style={({ pressed }) => [
              styles.pill,
              { backgroundColor: on ? c.card : c.ink2, opacity: pressed ? 0.85 : 1 },
            ]}
          >
            <Text style={{ color: on ? c.ink : c.onInk, fontSize: 12, fontWeight: '600', lineHeight: 18 }} tabular numberOfLines={1}>
              {text}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** «متاح لاستقبال الطلبات»: a pill on ink with a coloured dot. */
export function InkPill({ label, dot }: { label: string; dot: string }) {
  const theme = useTheme();
  return (
    <View style={[styles.statusPill, { backgroundColor: theme.colors.ink2 }]} accessible accessibilityLabel={label}>
      <View style={[styles.dot, { backgroundColor: dot }]} />
      <Text style={{ color: theme.colors.onInk, fontSize: 12, fontWeight: '600', lineHeight: 18 }} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: space.s16, paddingBottom: space.s12, gap: space.s12 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.s8 },
  titles: { flexShrink: 1, gap: space.s4 },
  filters: { gap: space.s8 },
  pill: { height: 40, paddingHorizontal: space.s12, borderRadius: radii.thumb, alignItems: 'center', justifyContent: 'center' },
  statusPill: { flexDirection: 'row', alignItems: 'center', gap: space.s8, borderRadius: radii.control, paddingVertical: space.s8, paddingHorizontal: space.s12, flexShrink: 1 },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
