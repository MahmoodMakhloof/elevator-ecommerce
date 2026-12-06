import { I18nManager, type StyleProp, type TextStyle } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { DIRECTIONAL_ICONS, resolveIcon, type IconName, type IconSet } from './iconMap';
import { useTheme } from './theme';

export type { IconName } from './iconMap';

export interface IconProps {
  name: IconName;
  /** 24 by default (nav, list rows); 20 inside buttons, chips and dense rows. */
  size?: number;
  color?: string;
  /** Mirror in RTL. Arrows/chevrons/send (DIRECTIONAL_ICONS) are mirrored anyway. */
  flipRTL?: boolean;
  style?: StyleProp<TextStyle>;
}

const FONTS: Record<IconSet, typeof Feather> = {
  feather: Feather,
  fa: FontAwesome as unknown as typeof Feather,
  mci: MaterialCommunityIcons as unknown as typeof Feather,
};

/**
 * Line icons matching the website's Lucide set: Feather glyphs (Lucide's origin) with
 * a few documented fallbacks — see iconMap.ts. Decorative by default: label the
 * touchable around it instead.
 */
export function Icon({ name, size = 24, color, flipRTL = false, style }: IconProps) {
  const theme = useTheme();
  const [set, glyph] = resolveIcon(name);
  const Glyph = FONTS[set];
  const mirror = I18nManager.isRTL && (flipRTL || DIRECTIONAL_ICONS.has(name));
  return (
    <Glyph
      name={glyph as never}
      size={size}
      color={color ?? theme.colors.text}
      style={[mirror ? MIRRORED : null, style]}
      accessible={false}
      importantForAccessibility="no"
    />
  );
}

/** The flipRTL implementation itself (the only allowed mirror). */
const MIRRORED = { transform: [{ scaleX: -1 }] }; // rtl-ignore
