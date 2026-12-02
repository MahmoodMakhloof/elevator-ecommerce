/**
 * OWNER: agent "customer-store".
 * Big radio card (payment amount, return type…): easier to hit and to read
 * than a small radio button.
 */

import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Icon, Text, useTheme, listSeparator } from '@montra/core';

export interface OptionCardProps {
  title: string;
  subtitle?: string;
  selected: boolean;
  onPress: () => void;
  children?: ReactNode;
}

export function OptionCard({ title, subtitle, selected, onPress, children }: OptionCardProps) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityLabel={subtitle ? `${title}${listSeparator()}${subtitle}` : title}
      accessibilityState={{ selected, checked: selected }}
      style={({ pressed }) => [
        styles.card,
        {
          borderColor: selected ? c.electric : c.border,
          backgroundColor: selected ? c.accent : c.card,
          borderRadius: theme.radius.lg,
          opacity: pressed ? 0.9 : 1,
        },
      ]}
    >
      <Icon name={selected ? 'radio-button-on' : 'radio-button-off'} size={22} color={selected ? c.electric : c.textMuted} />
      <View style={styles.body}>
        <Text variant="bodyStrong">{title}</Text>
        {subtitle ? <Text variant="caption">{subtitle}</Text> : null}
        {children}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', gap: 12, padding: 14, borderWidth: 1.5, minHeight: 56 },
  body: { flex: 1, gap: 4 },
});
