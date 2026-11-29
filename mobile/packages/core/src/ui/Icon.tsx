import { I18nManager, type StyleProp, type TextStyle } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from './theme';

export type IconName = keyof typeof Ionicons.glyphMap;

export interface IconProps {
  name: IconName;
  size?: number;
  color?: string;
  /** Mirror in RTL — for arrows/chevrons that point "forward" or "back". */
  flipRTL?: boolean;
  style?: StyleProp<TextStyle>;
}

/** Ionicons wrapper. Decorative by default: label the touchable around it instead. */
export function Icon({ name, size = 22, color, flipRTL = false, style }: IconProps) {
  const theme = useTheme();
  return (
    <Ionicons
      name={name}
      size={size}
      color={color ?? theme.colors.text}
      style={[flipRTL && I18nManager.isRTL ? MIRRORED : null, style]}
      accessible={false}
      importantForAccessibility="no"
    />
  );
}

/** The flipRTL implementation itself (the only allowed mirror). */
const MIRRORED = { transform: [{ scaleX: -1 }] }; // rtl-ignore
