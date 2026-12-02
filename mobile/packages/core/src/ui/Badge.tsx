import { View, type StyleProp, type ViewStyle } from 'react-native';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { useTheme, type ColorTokens } from './theme';

export type BadgeTone = 'neutral' | 'primary' | 'electric' | 'success' | 'warning' | 'danger';

export interface BadgeProps {
  label: string;
  tone?: BadgeTone;
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
}

function colorsFor(c: ColorTokens, tone: BadgeTone): { bg: string; fg: string } {
  switch (tone) {
    case 'primary':
      return { bg: c.accent, fg: c.accentText };
    case 'electric':
      return { bg: c.electric, fg: c.onElectric };
    case 'success':
      return { bg: c.successSoft, fg: c.success };
    case 'warning':
      return { bg: c.warningSoft, fg: c.warning };
    case 'danger':
      return { bg: c.dangerSoft, fg: c.danger };
    default:
      return { bg: c.muted, fg: c.textMuted };
  }
}

/** Small status pill ("مفتوح", "موثّق"…). */
export function Badge({ label, tone = 'neutral', icon, style }: BadgeProps) {
  const theme = useTheme();
  const { bg, fg } = colorsFor(theme.colors, tone);
  return (
    <View
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          alignSelf: 'flex-start',
          gap: 4,
          backgroundColor: bg,
          borderRadius: theme.radius.sm,
          paddingHorizontal: 8,
          paddingVertical: 2,
        },
        style,
      ]}
    >
      {icon ? <Icon name={icon} size={14} color={fg} /> : null}
      <Text variant="small" style={{ color: fg, fontWeight: '600' }}>
        {label}
      </Text>
    </View>
  );
}
