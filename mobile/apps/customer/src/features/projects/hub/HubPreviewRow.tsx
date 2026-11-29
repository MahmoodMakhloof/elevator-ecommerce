import { Pressable, StyleSheet, View } from 'react-native';
import { Icon, Text, useTheme } from '@montra/core';
import { StatusBadge } from '../shared/StatusBadge';
import type { StatusKind } from '../shared/labels';

/** Compact "latest item" row inside a hub section. */
export function HubPreviewRow({
  title,
  subtitle,
  kind,
  status,
  onPress,
}: {
  title: string;
  subtitle?: string;
  kind: StatusKind;
  status: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
      style={({ pressed }) => [styles.row, { gap: theme.spacing.sm, borderTopColor: c.border, backgroundColor: pressed ? c.muted : 'transparent' }]}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="caption" numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      <StatusBadge kind={kind} status={status} />
      <Icon name="chevron-forward" size={16} color={c.textMuted} flipRTL />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 52, borderTopWidth: StyleSheet.hairlineWidth },
});
