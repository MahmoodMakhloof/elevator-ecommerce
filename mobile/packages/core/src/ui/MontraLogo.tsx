/**
 * The Montra lockup (mark + «MONTRA» wordmark) for app bars, the same brand as the website's
 * MontraLogo (frontend-client/components/brand). There is no react-native-svg, so the
 * lockup is a PNG rasterised from the web glyphs (branding/v2): `light` on white bars,
 * `ink` (white wordmark, lighter wings) on the navy headers. Always laid out left-to-right.
 */
import { Image } from 'expo-image';
import type { StyleProp, ImageStyle } from 'react-native';
import { useI18n } from '../i18n';

const LIGHT = require('../../assets/brand/montra-logo-light.png');
const INK = require('../../assets/brand/montra-logo-ink.png');
// 552 × 120 px source.
const RATIO = 552 / 120;

export function MontraLogo({ tone = 'light', height = 22, style }: { tone?: 'light' | 'ink'; height?: number; style?: StyleProp<ImageStyle> }) {
  const { t } = useI18n();
  return (
    <Image
      source={tone === 'ink' ? INK : LIGHT}
      style={[{ height, width: height * RATIO }, style]}
      contentFit="contain"
      accessible
      accessibilityRole="image"
      accessibilityLabel={t('common.a11y.logo')}
    />
  );
}
