/**
 * OWNER: agent "customer-store".
 * Picks the delivery governorate from the sections Montra ships parts orders
 * to (GET /sections?ordersEnabled=true). A list sheet instead of free text:
 * the section id drives shipping planning on the server.
 */

import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Icon, ListItem, localizedName, Modal, Text, useI18n, useTheme, type storeApi } from '@montra/core';

export interface GovernoratePickerProps {
  sections: storeApi.ShippingSection[];
  value: string | null;
  onChange: (section: storeApi.ShippingSection) => void;
  error?: string | null;
}

export function GovernoratePicker({ sections, value, onChange, error }: GovernoratePickerProps) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const selected = sections.find((s) => s.id === value) ?? null;
  const label = selected ? localizedName(selected, locale) : t('store.checkout.selectGovernorate');
  return (
    <View style={styles.wrap}>
      <Text variant="label">{t('store.checkout.governorate')}</Text>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${t('store.checkout.governorate')}: ${label}`}
        style={[
          styles.field,
          { borderColor: error ? theme.colors.danger : theme.colors.border, backgroundColor: theme.colors.card, borderRadius: theme.radius.md },
        ]}
      >
        <Text variant="body" tone={selected ? 'default' : 'muted'} style={styles.flex}>
          {label}
        </Text>
        <Icon name="chevron-down" size={20} color={theme.colors.textMuted} />
      </Pressable>
      {error ? (
        <Text variant="caption" tone="danger">
          {error}
        </Text>
      ) : null}
      <Modal visible={open} onClose={() => setOpen(false)} title={t('store.checkout.selectGovernorate')}>
        {sections.map((s) => (
          <ListItem
            key={s.id}
            title={localizedName(s, locale)}
            chevron={false}
            trailing={s.id === value ? <Icon name="checkmark" size={20} color={theme.colors.electric} /> : undefined}
            onPress={() => {
              onChange(s);
              setOpen(false);
            }}
          />
        ))}
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  field: { flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingHorizontal: 12, borderWidth: 1, gap: 8 },
  flex: { flex: 1 },
});
