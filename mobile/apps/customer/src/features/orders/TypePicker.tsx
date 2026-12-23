/** The «كل الأنواع» button beside the segments, and the sheet it opens: one type at a time. */

import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Icon, Modal, Text, useI18n, useTheme } from '@montra/core';
import { ACTIVITY_FILTERS, type ActivityFilterId } from './activity';

export function TypePicker({
  value,
  onChange,
  hidden,
}: {
  value: ActivityFilterId;
  onChange: (id: ActivityFilterId) => void;
  /** A type this account never has (contracts for a technician). */
  hidden?: ActivityFilterId;
}) {
  const theme = useTheme();
  const { t } = useI18n();
  const c = theme.colors;
  const [open, setOpen] = useState(false);
  const label = t(`nav.orders.filter.${value}`);
  const picked = value !== 'all';
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${t('nav.orders.pickType')}, ${label}`}
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => [
          styles.field,
          { borderRadius: theme.radius.md, borderColor: picked ? c.action : c.borderStrong, backgroundColor: picked ? c.actionSoft : c.card },
          pressed && styles.pressed,
        ]}
      >
        <Text variant="label" numberOfLines={1} style={[styles.shrink, { color: picked ? c.actionText : c.text }]}>
          {label}
        </Text>
        <Icon name="chevron-down" size={18} color={picked ? c.actionText : c.textMuted} />
      </Pressable>
      <Modal visible={open} onClose={() => setOpen(false)} title={t('nav.orders.pickType')}>
        <View accessibilityRole="radiogroup">
          {ACTIVITY_FILTERS.filter((f) => f.id !== hidden || f.id === value).map((f, i) => {
            const selected = f.id === value;
            return (
              <Pressable
                key={f.id}
                onPress={() => {
                  onChange(f.id);
                  setOpen(false);
                }}
                accessibilityRole="radio"
                accessibilityLabel={t(`nav.orders.filter.${f.id}`)}
                accessibilityState={{ checked: selected }}
                style={({ pressed }) => [styles.option, i > 0 && { borderTopWidth: 1, borderTopColor: c.divider }, pressed && styles.pressed]}
              >
                <Text variant={selected ? 'bodyStrong' : 'body'} style={[styles.flex, selected && { color: c.actionText }]}>
                  {t(`nav.orders.filter.${f.id}`)}
                </Text>
                {selected ? <Icon name="checkmark" size={20} color={c.actionText} /> : null}
              </Pressable>
            );
          })}
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  field: { height: 48, maxWidth: 150, borderWidth: 1, paddingStart: 14, paddingEnd: 10, flexDirection: 'row', alignItems: 'center', gap: 6 },
  option: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12 },
  pressed: { opacity: 0.7 },
});
