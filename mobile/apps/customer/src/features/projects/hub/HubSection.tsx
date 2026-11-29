import type { ReactNode } from 'react';
import { View } from 'react-native';
import { Button, Card, Icon, Text, useTheme, type ButtonVariant, type IconName } from '@montra/core';

/**
 * One block of the Projects tab: heading with icon, a short line of what it
 * is for, the main "start" action, and a preview of the user's latest items.
 */
export function HubSection({
  icon,
  title,
  subtitle,
  action,
  secondary,
  children,
  seeAll,
}: {
  icon: IconName;
  title: string;
  subtitle: string;
  action: { label: string; onPress: () => void; icon?: IconName; variant?: ButtonVariant };
  secondary?: { label: string; onPress: () => void; icon?: IconName };
  children?: ReactNode;
  seeAll?: { label: string; onPress: () => void };
}) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <Card>
      <View style={{ gap: theme.spacing.md }}>
        <View style={{ flexDirection: 'row', gap: theme.spacing.md, alignItems: 'center' }}>
          <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={icon} size={22} color={c.accentText} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="subheading" accessibilityRole="header">
              {title}
            </Text>
            <Text variant="caption">{subtitle}</Text>
          </View>
        </View>
        {children}
        <View style={{ flexDirection: 'row', gap: theme.spacing.sm, flexWrap: 'wrap' }}>
          <Button label={action.label} icon={action.icon ?? 'add'} variant={action.variant ?? 'primary'} size="sm" onPress={action.onPress} />
          {secondary ? <Button label={secondary.label} icon={secondary.icon} variant="outline" size="sm" onPress={secondary.onPress} /> : null}
          {seeAll ? <Button label={seeAll.label} variant="ghost" size="sm" onPress={seeAll.onPress} /> : null}
        </View>
      </View>
    </Card>
  );
}
