/**
 * One answer to «من أنت؟» (A-Welcome): a radio card — icon tile, title, one
 * line. Selected = action-soft fill + 2 px action border (a selection control
 * keeps its border; premium ق٢ «حد أو ظل»), otherwise white with the field border.
 */

import { Pressable, StyleSheet, View } from 'react-native';
import { Icon, Text, listSeparator, useReducedMotion, useTheme, type IconName } from '@montra/core';

export interface RoleCardProps {
  icon: IconName;
  title: string;
  hint: string;
  selected: boolean;
  onPress: () => void;
}

export function RoleCard({ icon, title, hint, selected, onPress }: RoleCardProps) {
  const theme = useTheme();
  const reduce = useReducedMotion();
  const c = theme.colors;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={`${title}${listSeparator()}${hint}`}
      style={({ pressed }) => [
        styles.card,
        {
          borderRadius: theme.radius.lg,
          backgroundColor: selected ? c.actionSoft : c.card,
          borderColor: selected ? c.action : c.borderStrong,
          borderWidth: selected ? 2 : 1.5,
          // Same outer size in both states: the thinner border gets the difference back as padding.
          padding: selected ? 16 : 16.5,
        },
        pressed && !reduce ? { transform: [{ scale: theme.motion.pressScale }] } : null,
      ]}
    >
      <View style={[styles.tile, { borderRadius: theme.radius.md, backgroundColor: selected ? c.card : c.muted }]}>
        <Icon name={icon} size={24} color={selected ? c.actionText : c.textMuted} />
      </View>
      <View style={styles.text}>
        <Text variant="bodyStrong" style={styles.title}>
          {title}
        </Text>
        <Text variant="small" tone="muted" style={styles.hint}>
          {hint}
        </Text>
      </View>
      <Icon name={selected ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={selected ? c.action : c.iconFaint} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 80 },
  tile: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 4 },
  title: { fontSize: 16 },
  hint: { fontSize: 13 },
});
