/**
 * Building blocks of the guide's screens. Long-form text is 16 px with a 1.7 line height (Tajawal Arabic needs ≥ 1.6);
 * a block is one shadow-1 card with its dividers inside, never a border with a shadow.
 */

import type { ReactNode } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { getT } from '../i18n/I18nProvider';
import { Text } from '../ui/Text';
import { toast } from '../ui/Toast';
import { elevation, useTheme } from '../ui/theme';

/** Long-form reading size (owner: body 16 / 1.6+). */
export const PROSE = { fontSize: 16, lineHeight: 27 } as const;

export async function openExternal(url: string): Promise<void> {
  try {
    await Linking.openURL(url);
  } catch {
    toast.error(getT()('common.guides.openFailed'));
  }
}

export function Paragraphs({ items, muted }: { items: string[]; muted?: boolean }) {
  return (
    <View style={styles.gap8}>
      {items.map((p, i) => (
        <Text key={i} variant="body" tone={muted ? 'muted' : 'default'} style={PROSE}>
          {p}
        </Text>
      ))}
    </View>
  );
}

/** A shadow-1 card (layer 1). */
export function Block({ children, padded = true }: { children: ReactNode; padded?: boolean }) {
  const theme = useTheme();
  // Shadow outside, clipping inside (iOS drops the shadow of a clipped view) so pressed rows keep the corners.
  return (
    <View style={[{ backgroundColor: theme.colors.card, borderRadius: theme.radius.lg }, elevation(1)]}>
      <View style={[{ borderRadius: theme.radius.lg }, styles.clip, padded ? [styles.pad, styles.gap12] : null]}>{children}</View>
    </View>
  );
}

export function BulletList({ items, ordered }: { items: string[]; ordered?: boolean }) {
  const theme = useTheme();
  return (
    <View style={styles.gap8}>
      {items.map((it, i) => (
        <View key={i} style={styles.bulletRow}>
          {ordered ? (
            <Text variant="bodyStrong" tone="link" tabular style={[PROSE, styles.ordinal]}>
              {`${i + 1}.`}
            </Text>
          ) : (
            <View style={[styles.dot, { backgroundColor: theme.colors.textMuted }]} />
          )}
          <Text variant="body" tone="muted" style={[PROSE, styles.flex]}>
            {it}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  clip: { overflow: 'hidden' },
  gap8: { gap: 8 },
  gap12: { gap: 12 },
  pad: { padding: 16 },
  bulletRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 12 },
  ordinal: { minWidth: 20 },
});
