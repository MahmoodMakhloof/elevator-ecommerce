import type { ReactNode } from 'react';
import { View } from 'react-native';
import { Card, Icon, Text, useTheme, type IconName } from '@montra/core';

/** Titled card used to group a detail screen into scannable blocks. */
export function Section({ title, icon, children, action }: { title?: string; icon?: IconName; children: ReactNode; action?: ReactNode }) {
  const theme = useTheme();
  return (
    <Card>
      <View style={{ gap: theme.spacing.md }}>
        {title ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
            {icon ? <Icon name={icon} size={18} color={theme.colors.primary} /> : null}
            <Text variant="subheading" accessibilityRole="header" style={{ flex: 1 }}>
              {title}
            </Text>
            {action}
          </View>
        ) : null}
        {children}
      </View>
    </Card>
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
