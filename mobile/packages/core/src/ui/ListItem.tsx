import { isValidElement, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { useTheme } from './theme';

export interface ListItemProps {
  title: string;
  subtitle?: string;
  /** Icon name (core icon map) or a custom element (Avatar, image). */
  leading?: IconName | ReactNode;
  trailing?: ReactNode;
  onPress?: () => void;
  /** Shows a forward chevron (mirrored in RTL). Defaults to true when pressable. */
  chevron?: boolean;
  destructive?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
}

export function ListItem({
  title,
  subtitle,
  leading,
  trailing,
  onPress,
  chevron,
  destructive,
  accessibilityLabel,
  accessibilityHint,
  style,
}: ListItemProps) {
  const theme = useTheme();
  const c = theme.colors;
  const showChevron = chevron ?? !!onPress;
  const leadingNode =
    typeof leading === 'string' ? (
      <Icon name={leading as IconName} size={20} color={destructive ? c.danger : c.primary} />
    ) : isValidElement(leading) ? (
      leading
    ) : null;

  const content = (
    <>
      {leadingNode ? <View style={styles.leading}>{leadingNode}</View> : null}
      <View style={styles.body}>
        <Text variant="bodyStrong" tone={destructive ? 'danger' : 'default'} numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="caption" numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {/* Wrapped so a badge (which hugs its row's start) sits level with the title and the chevron. */}
      {trailing ? <View>{trailing}</View> : null}
      {showChevron ? <Icon name="chevron-forward" size={18} color={c.textMuted} flipRTL /> : null}
    </>
  );

  const rowStyle = [styles.row, { minHeight: 56, paddingHorizontal: theme.spacing.lg, gap: theme.spacing.md }, style];
  if (!onPress) return <View style={rowStyle}>{content}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? (subtitle ? `${title}, ${subtitle}` : title)}
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => [rowStyle, pressed && { backgroundColor: c.muted }]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10 },
  // At least an icon's column; an avatar or a tile takes its own width.
  leading: { minWidth: 32, alignItems: 'center' },
  body: { flex: 1, gap: 2 },
});
