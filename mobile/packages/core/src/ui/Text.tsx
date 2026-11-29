import type { ReactNode } from 'react';
import { Text as RNText, type StyleProp, type TextProps as RNTextProps, type TextStyle } from 'react-native';
import { useTheme, type ColorTokens, type Theme } from './theme';

export type TextVariant = 'title' | 'heading' | 'subheading' | 'body' | 'bodyStrong' | 'label' | 'caption' | 'small';
export type TextTone = 'default' | 'muted' | 'primary' | 'electric' | 'success' | 'warning' | 'danger' | 'inverse';

export interface TextProps extends RNTextProps {
  // Restated from RNTextProps so props stay checked even without RN typings (typecheck-lite).
  children?: ReactNode;
  style?: StyleProp<TextStyle>;
  variant?: TextVariant;
  tone?: TextTone;
  center?: boolean;
}

function variantStyle(theme: Theme, variant: TextVariant): TextStyle {
  const { fontSize: f, fontWeight: w } = theme;
  switch (variant) {
    case 'title':
      return { fontSize: f.xl, fontWeight: w.bold, lineHeight: f.xl * 1.35 };
    case 'heading':
      return { fontSize: f.lg, fontWeight: w.bold, lineHeight: f.lg * 1.4 };
    case 'subheading':
      return { fontSize: f.md, fontWeight: w.semibold, lineHeight: f.md * 1.45 };
    case 'bodyStrong':
      return { fontSize: f.md, fontWeight: w.semibold, lineHeight: f.md * 1.5 };
    case 'label':
      return { fontSize: f.sm, fontWeight: w.semibold, lineHeight: f.sm * 1.45 };
    case 'caption':
      return { fontSize: f.sm, fontWeight: w.regular, lineHeight: f.sm * 1.5 };
    case 'small':
      return { fontSize: f.xs, fontWeight: w.regular, lineHeight: f.xs * 1.5 };
    case 'body':
    default:
      return { fontSize: f.md, fontWeight: w.regular, lineHeight: f.md * 1.55 };
  }
}

export function toneColor(colors: ColorTokens, tone: TextTone, variant?: TextVariant): string {
  switch (tone) {
    case 'muted':
      return colors.textMuted;
    case 'primary':
      return colors.primary;
    case 'electric':
      return colors.electric;
    case 'success':
      return colors.success;
    case 'warning':
      return colors.warning;
    case 'danger':
      return colors.danger;
    case 'inverse':
      return colors.onPrimary;
    default:
      return variant === 'caption' || variant === 'small' ? colors.textMuted : colors.text;
  }
}

/**
 * Themed text. Alignment is left to the layout direction (natural), so the
 * same component reads correctly in Arabic and English.
 */
export function Text({ variant = 'body', tone = 'default', center, style, ...rest }: TextProps) {
  const theme = useTheme();
  return (
    <RNText
      {...rest}
      style={[variantStyle(theme, variant), { color: toneColor(theme.colors, tone, variant) }, center && { textAlign: 'center' }, style]}
    />
  );
}
