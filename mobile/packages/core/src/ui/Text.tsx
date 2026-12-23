import { createElement, type ReactNode } from 'react';
import { I18nManager, StyleSheet, Text as RNText, type StyleProp, type TextProps as RNTextProps, type TextStyle } from 'react-native';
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

/**
 * v2 type scale: screen title 22–28/700, section 16/700, body 15, secondary 12–13, labels ≥ 11.
 * Line heights for Tajawal Arabic (tall alef/lam, marks above and dots below): ≥ 1.6 for
 * running text, ≥ 1.35 for titles (docs/DESIGN_PREMIUM.md ق٥), rounded to whole pixels
 * so Android does not drop the last pixel row of descenders.
 */
const lh = (size: number, ratio: number) => Math.round(size * ratio);

function variantStyle(theme: Theme, variant: TextVariant): TextStyle {
  const { fontSize: f, fontWeight: w } = theme;
  switch (variant) {
    case 'display':
      return { fontSize: f.xxl, fontWeight: w.bold, lineHeight: lh(f.xxl, 1.35) };
    case 'title':
      return { fontSize: f.xl, fontWeight: w.bold, lineHeight: lh(f.xl, 1.4) };
    case 'heading':
      return { fontSize: f.lg, fontWeight: w.bold, lineHeight: lh(f.lg, 1.45) };
    case 'subheading':
      return { fontSize: f.md, fontWeight: w.bold, lineHeight: lh(f.md, 1.5) };
    case 'bodyStrong':
      return { fontSize: f.base, fontWeight: w.semibold, lineHeight: lh(f.base, 1.6) };
    case 'label':
      return { fontSize: f.sm, fontWeight: w.semibold, lineHeight: lh(f.sm, 1.55) };
    case 'caption':
      return { fontSize: f.sm, fontWeight: w.regular, lineHeight: lh(f.sm, 1.6) };
    case 'small':
      return { fontSize: f.xs, fontWeight: w.regular, lineHeight: lh(f.xs, 1.6) };
    case 'tiny':
      return { fontSize: f.xxs, fontWeight: w.medium, lineHeight: lh(f.xxs, 1.55) };
    case 'body':
    default:
      return { fontSize: f.base, fontWeight: w.regular, lineHeight: lh(f.base, 1.65) };
  }
}

/**
 * Line height for a size set in a style without one (e.g. `fontSize: 32` on a price):
 * Tajawal's own line box (1.2 em) clips Arabic marks, so give it ≥ 1.3 em.
 */
function lineHeightFor(flat: TextStyle | null, base: TextStyle): number | undefined {
  if (!flat?.fontSize || flat.lineHeight) return undefined;
  if (base.fontSize && flat.fontSize === base.fontSize) return undefined;
  return lh(flat.fontSize, flat.fontSize >= 20 ? 1.3 : 1.5);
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
 * «طلب رقم MO-20418 · 21 ديسمبر»: after a Latin code, the dot and the next number join its left-to-right
 * run, so the row reads «طلب رقم 21 · MO-20418 ديسمبر». A direction mark on both sides of each dot keeps
 * the parts in the order they were written (the same swap happens after an Arabic name in English), and
 * one at the start keeps a row that opens with a code: «SC-FUDNEP · 12 شارع النصر» took its direction
 * from the S and showed the address first.
 */
const DOT = ' · ';
function keepOrder(children: ReactNode): ReactNode[] | null {
  const parts = Array.isArray(children) ? (children as ReactNode[]) : [children];
  if (!parts.some((c) => typeof c === 'string' && c.includes(DOT))) return null;
  const mark = I18nManager.isRTL ? '\u200f' : '\u200e';
  return [mark, ...parts.map((c) => (typeof c === 'string' ? c.split(DOT).join(`${mark}${DOT}${mark}`) : c))];
}

/**
 * Themed text in Tajawal (family picked by weight — see fonts.ts). Alignment follows
 * the layout direction (natural). `includeFontPadding: false` (Android): Tajawal's
 * win-metrics padding is lopsided (≈0.37 em above, ≈0.02 em below), which pushes text
 * down in buttons and badges; the line heights above give the marks their room instead.
 */
export function Text({ variant = 'body', tone = 'default', center, tabular, style, children, ...rest }: TextProps) {
  const theme = useTheme();
  const familyFor = useFontFamily();
  const base = variantStyle(theme, variant);
  const flat = (style ? StyleSheet.flatten(style) : null) as TextStyle | null;
  const weight = flat?.fontWeight ?? base.fontWeight;
  const family = flat?.fontFamily ? undefined : familyFor(weight as string);
  const fittedLineHeight = lineHeightFor(flat, base);
  const dotted = keepOrder(children);
  const props: RNTextProps = {
    // Android 'highQuality' breaking measures Tajawal (and OEM system fonts) narrower than it
    // draws, so the last word of a label wraps into a line the measured box cannot show
    // (chips read «غير» for «غير متوفر»). 'simple' measures and draws the same lines.
    textBreakStrategy: 'simple',
    ...rest,
    style: [
      base,
      { color: toneColor(theme.colors, tone, variant) },
      center && { textAlign: 'center' },
      tabular && { fontVariant: ['tabular-nums'] },
      style,
      fittedLineHeight ? { lineHeight: fittedLineHeight } : null,
      // The family carries the weight; dropping fontWeight avoids Android's faux bold.
      family ? { fontFamily: family, fontWeight: 'normal', includeFontPadding: false } : null,
    ],
  };
  return dotted ? createElement(RNText, props, ...dotted) : <RNText {...props}>{children}</RNText>;
}
