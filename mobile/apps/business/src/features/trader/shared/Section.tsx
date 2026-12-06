import type { ReactNode } from 'react';
import { View } from 'react-native';
import { Icon, Text, useTheme, type IconName } from '@montra/core';
import { Surface } from '../../business/dense/Surface';

/** Titled card used to group a detail screen into scannable blocks (v2: shadow-1 surface, no border, radius 16). */
export function Section({ title, icon, children, action }: { title?: string; icon?: IconName; children: ReactNode; action?: ReactNode }) {
  const theme = useTheme();
  return (
    <Surface>
      <View style={{ gap: theme.spacing.md }}>
        {title ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
            {icon ? <Icon name={icon} size={20} color={theme.colors.textMuted} /> : null}
            <Text variant="subheading" accessibilityRole="header" style={{ flex: 1, fontWeight: '600' }}>
              {title}
            </Text>
            {action}
          </View>
        ) : null}
        {children}
      </View>
    </Surface>
  );
}

/** "Label ........ value" line; value may be any node (Price, Badge…). */
export function InfoRow({ label, value, strong }: { label: string; value: ReactNode; strong?: boolean }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: theme.spacing.md }}>
      <Text variant="caption" style={{ flex: 1 }}>
        {label}
      </Text>
      {typeof value === 'string' || typeof value === 'number' ? (
        <Text variant={strong ? 'bodyStrong' : 'body'} style={{ flexShrink: 1, textAlign: 'auto' }}>
          {value}
        </Text>
      ) : (
        value
      )}
    </View>
  );
}
