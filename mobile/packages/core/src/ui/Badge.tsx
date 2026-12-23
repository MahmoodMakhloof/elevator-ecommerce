import { View, type StyleProp, type ViewStyle } from 'react-native';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { useTheme, type ColorTokens } from './theme';

/**
 * v1 tones (neutral, primary, electric, success, warning, danger) plus the v2
 * status set: `signal` (new / needs a reply), `pro` (ink + amber), `verified`
 * (action-soft). Radius 8, 12 px semibold/bold.
 */
export type BadgeTone = 'neutral' | 'primary' | 'electric' | 'success' | 'warning' | 'danger' | 'signal' | 'pro' | 'verified' | 'onInk';

export interface BadgeProps {
  label: string;
  tone?: BadgeTone;
  icon?: IconName;
  /** `sm` = the compact PRO tag in headers (12 px, radius 6, no padding above and below). */
  size?: 'sm' | 'md';
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

export function badgeColors(c: ColorTokens, tone: BadgeTone): { bg: string; fg: string; bold: boolean } {
  switch (tone) {
    case 'primary':
    case 'verified':
      return { bg: c.actionSoft, fg: c.actionText, bold: false };
    case 'electric':
      return { bg: c.action, fg: c.onAction, bold: true };
    case 'signal':
      return { bg: c.signal, fg: c.onSignal, bold: true };
    case 'pro':
      return { bg: c.ink, fg: c.signal, bold: true };
    case 'onInk':
      return { bg: c.signal, fg: c.onSignal, bold: true };
    case 'success':
      return { bg: c.successSoft, fg: c.success, bold: false };
    case 'warning':
      return { bg: c.signalSoft, fg: c.signalSoftText, bold: false };
    case 'danger':
      return { bg: c.dangerSoft, fg: c.danger, bold: false };
    default:
      return { bg: c.muted, fg: c.textMuted, bold: false };
  }
}

/** Small status pill ("مفتوح", "موثّق", "٣ عروض جديدة"…). */
export function Badge({ label, tone = 'neutral', icon, size = 'md', style, accessibilityLabel }: BadgeProps) {
  const theme = useTheme();
  const { bg, fg, bold } = badgeColors(theme.colors, tone);
  const sm = size === 'sm';
  return (
    <View
      accessible={!!accessibilityLabel}
      accessibilityLabel={accessibilityLabel}
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          alignSelf: 'flex-start',
          gap: 4,
          backgroundColor: bg,
          borderRadius: sm ? theme.radius.xs : theme.radius.sm,
          paddingHorizontal: sm ? 8 : 10,
          paddingVertical: sm ? 0 : 3,
        },
        style,
      ]}
    >
      {icon ? <Icon name={icon} size={sm ? 11 : 14} color={fg} /> : null}
      <Text variant="small" numberOfLines={1} style={{ color: fg, fontWeight: bold ? '700' : '600', fontSize: 12, lineHeight: sm ? 20 : 18 }}>
        {label}
      </Text>
    </View>
  );
}

/** Semantic alias for the doc's badge set (signal / pro / verified / success / danger). */
export type StatusBadgeVariant = 'signal' | 'pro' | 'verified' | 'success' | 'danger' | 'neutral';

export function StatusBadge({ variant, label, size, icon, style }: { variant: StatusBadgeVariant; label: string; size?: 'sm' | 'md'; icon?: IconName; style?: StyleProp<ViewStyle> }) {
  return <Badge label={label} tone={variant} size={size} icon={icon} style={style} />;
}
