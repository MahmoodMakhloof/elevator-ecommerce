import type { ReactNode } from 'react';
import { StyleSheet, Text as RNText, type StyleProp, type TextProps as RNTextProps, type TextStyle } from 'react-native';
import { useFontFamily } from './fonts';
import { useTheme, type ColorTokens, type Theme } from './theme';

export type TextVariant = 'display' | 'title' | 'heading' | 'subheading' | 'body' | 'bodyStrong' | 'label' | 'caption' | 'small' | 'tiny';
export type TextTone =
  | 'default'
  | 'muted'
  | 'faint'
  | 'primary'
  | 'electric'
  | 'link'
  | 'success'
  | 'warning'
  | 'danger'
  | 'inverse'
  | 'onInk'
  | 'onInkMuted';

export interface TextProps extends RNTextProps {
  // Restated from RNTextProps so props stay checked even without RN typings (typecheck-lite).
  children?: ReactNode;
  style?: StyleProp<TextStyle>;
  variant?: TextVariant;
  tone?: TextTone;
  center?: boolean;
  /** Tabular digits (prices, counters, phone numbers). */
  tabular?: boolean;
}

/** v2 type scale: screen title 22–28/700, section 16/700, body 15, secondary 12–13, labels ≥ 11. */
function variantStyle(theme: Theme, variant: TextVariant): TextStyle {
  const { fontSize: f, fontWeight: w } = theme;
  switch (variant) {
    case 'display':
      return { fontSize: f.xxl, fontWeight: w.bold, lineHeight: f.xxl * 1.35 };
    case 'title':
      return { fontSize: f.xl, fontWeight: w.bold, lineHeight: f.xl * 1.4 };
    case 'heading':
      return { fontSize: f.lg, fontWeight: w.bold, lineHeight: f.lg * 1.45 };
    case 'subheading':
      return { fontSize: f.md, fontWeight: w.bold, lineHeight: f.md * 1.5 };
    case 'bodyStrong':
      return { fontSize: f.base, fontWeight: w.semibold, lineHeight: f.base * 1.55 };
    case 'label':
      return { fontSize: f.sm, fontWeight: w.semibold, lineHeight: f.sm * 1.5 };
    case 'caption':
      return { fontSize: f.sm, fontWeight: w.regular, lineHeight: f.sm * 1.6 };
    case 'small':
      return { fontSize: f.xs, fontWeight: w.regular, lineHeight: f.xs * 1.55 };
    case 'tiny':
      return { fontSize: f.xxs, fontWeight: w.medium, lineHeight: f.xxs * 1.5 };
    case 'body':
    default:
      return { fontSize: f.base, fontWeight: w.regular, lineHeight: f.base * 1.65 };
  }
}

export function toneColor(colors: ColorTokens, tone: TextTone, variant?: TextVariant): string {
  switch (tone) {
    case 'muted':
      return colors.textMuted;
    case 'faint':
      return colors.textFaint;
    case 'primary':
    case 'electric':
    case 'link':
      // Blue text on white uses the darker action-text shade (contrast).
      return colors.actionText;
    case 'success':
      return colors.success;
    case 'warning':
      return colors.warning;
    case 'danger':
      return colors.danger;
    case 'inverse':
    case 'onInk':
      return colors.onInk;
    case 'onInkMuted':
      return colors.onInkMuted;
    default:
      return variant === 'caption' || variant === 'small' ? colors.textMuted : colors.text;
  }
}

/**
 * Themed text in IBM Plex Sans Arabic (family picked by weight once loaded —
 * see fonts.ts). Alignment follows the layout direction (natural).
 */
export function Text({ variant = 'body', tone = 'default', center, tabular, style, ...rest }: TextProps) {
  const theme = useTheme();
  const familyFor = useFontFamily();
  const base = variantStyle(theme, variant);
  const flat = (style ? StyleSheet.flatten(style) : null) as TextStyle | null;
  const weight = flat?.fontWeight ?? base.fontWeight;
  const family = flat?.fontFamily ? undefined : familyFor(weight as string);
  return (
    <RNText
      {...rest}
      style={[
        base,
        { color: toneColor(theme.colors, tone, variant) },
        center && { textAlign: 'center' },
        tabular && { fontVariant: ['tabular-nums'] },
        style,
        // The family carries the weight; dropping fontWeight avoids Android's faux bold.
        family ? { fontFamily: family, fontWeight: 'normal' } : null,
      ]}
    />
  );
}
