/**
 * «أعطال قد تحتاج هذه القطعة»: what is seen when this part is the one at fault, and how to be sure before paying for it.
 * The lines are the maintenance guide's own, read from the part back to its faults, as on the web product page. The guide
 * is in Arabic, and so are they. Nothing for a part no lesson names.
 */

import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Card, Divider, guideBySlug, Icon, neededFor, SectionHeader, Text, useI18n, useTheme } from '@montra/core';

export function NeededFor({ name, shelf }: { name: string; shelf?: string | null }) {
  const { t } = useI18n();
  const c = useTheme().colors;
  const [open, setOpen] = useState(-1);
  const faults = neededFor(name, shelf);
  if (!faults.length) return null;
  return (
    <View style={styles.section}>
      <SectionHeader title={t('store.item.neededFor')} />
      <Card style={styles.card}>
        {faults.map(({ slug, fault }, i) => {
          const on = open === i;
          return (
            <View key={fault.seeAr}>
              {i ? <Divider /> : null}
              <Pressable onPress={() => setOpen(on ? -1 : i)} accessibilityRole="button" accessibilityState={{ expanded: on }} accessibilityLabel={fault.seeAr} style={({ pressed }) => [styles.head, pressed && styles.pressed]}>
                <Text variant="bodyStrong" style={styles.flex}>
                  {fault.seeAr}
                </Text>
                <Icon name={on ? 'chevron-up' : 'chevron-down'} size={20} color={c.textMuted} />
              </Pressable>
              {on ? (
                <View style={styles.body}>
                  <Text variant="body">{fault.whyAr}</Text>
                  <Text variant="label" tone="muted">
                    {t('store.item.neededProve')}
                  </Text>
                  <Text variant="body">{fault.proveAr}</Text>
                  <Pressable onPress={() => router.push({ pathname: '/guides/[slug]', params: { slug } })} accessibilityRole="link" style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
                    <Text variant="bodyStrong" style={[styles.flex, { color: c.actionText }]}>
                      {guideBySlug(slug)?.titleAr}
                    </Text>
                    <Icon name="chevron-forward" size={18} color={c.actionText} flipRTL />
                  </Pressable>
                </View>
              ) : null}
            </View>
          );
        })}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 12 },
  card: { paddingVertical: 4 },
  head: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12 },
  body: { gap: 8, paddingBottom: 12 },
  link: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  pressed: { opacity: 0.7 },
});
