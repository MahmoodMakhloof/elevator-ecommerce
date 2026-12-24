/**
 * Design tokens — Montra identity v2 (docs/DESIGN_SYSTEM.md, approved 2026-12-05).
 *
 * One identity for every surface: navy «ink» for structure, «action» blue (from
 * the logo) for buttons/links/selection only, amber «signal» only for what needs
 * attention now (new offers, the current floor, PRO). Premium rules
 * (docs/DESIGN_PREMIUM.md): cards on a soft shadow (no border), radii 12
 * (buttons/inputs) / 16 (cards) / 20 (hero) / 24 (sheets).
 *
 * The v1 token NAMES (primary, electric, accent, muted…) stay and are mapped onto
 * the v2 palette so every existing screen picks up the new look unchanged.
 * Rules for new code:
 *  - text on white: `text`, `textMuted` (≥ 4.5:1), `textFaint` (dates, 12px+), links `actionText`;
 *  - navy surfaces (`ink`, `ink2`): text `onInk` / `onInkMuted`;
 *  - `signal` is a background (its text is always `onSignal` = ink), never text on white.
 */

import { useColorScheme } from 'react-native';

export interface ColorTokens {
  // ── v1 names (kept; mapped to v2) ─────────────────────────────────────
  background: string;
  card: string;
  text: string;
  textMuted: string;
  /** = action. */
  primary: string;
  onPrimary: string;
  /** = action (v1's CTA blue). */
  electric: string;
  onElectric: string;
  /** = actionSoft. */
  accent: string;
  /** = actionText. */
  accentText: string;
  /** Sunken fills: skeletons, segmented-control track, pressed rows (= divider tone). */
  muted: string;
  /** Behind product photos, white in both themes: the catalogue's photos are on white. */
  photo: string;
  border: string;
  borderStrong: string;
  success: string;
  successSoft: string;
  /** Warning TEXT/ICON colour (readable on white and on warningSoft). */
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  onDanger: string;
  overlay: string;
  whatsapp: string;
  star: string;
  // ── v2 tokens ─────────────────────────────────────────────────────────
  /** Montra navy: structure — dark headers, hero cards, selected chips. */
  ink: string;
  /** Secondary surface on ink (quick-action tiles, avatars on navy). */
  ink2: string;
  /** A part of an ink surface that is off: the unlit bars of a card's display. */
  ink3: string;
  /** Text/icons on ink surfaces. */
  onInk: string;
  /** Secondary text on ink. */
  onInkMuted: string;
  /** Upcoming floor labels / placeholders on ink. */
  onInkFaint: string;
  /** Upcoming-floor ring on ink. */
  inkRing: string;
  /** Action blue: primary buttons, selection, the call tab. */
  action: string;
  onAction: string;
  /** Link text on white. */
  actionText: string;
  /** Selected / verified backgrounds. */
  actionSoft: string;
  /** Amber: needs attention now. Background only. */
  signal: string;
  /** Text on signal (always ink). */
  onSignal: string;
  signalSoft: string;
  signalSoftText: string;
  /** Amber for large bold numbers on white (KPIs, ≥ 18px bold). */
  signalStrong: string;
  /** List separators inside cards. */
  divider: string;
  /** Dates and marginal info (12px+ only). */
  textFaint: string;
  /** Inactive tab label/icon. */
  tabInactive: string;
  /** Unchecked radio ring / inactive chevrons. */
  iconFaint: string;
}

const NAVY = '#0B1B3A';

export const lightColors: ColorTokens = {
  background: '#F3F4F7',
  card: '#FFFFFF',
  text: NAVY,
  textMuted: '#46546B',
  primary: '#0A6FD8',
  onPrimary: '#FFFFFF',
  electric: '#0A6FD8',
  onElectric: '#FFFFFF',
  accent: '#E7F0FB',
  accentText: '#0A5FC2',
  muted: '#EEF0F4',
  photo: '#FFFFFF',
  border: '#E1E4EB',
  borderStrong: '#C9D1DE',
  success: '#14652F',
  successSoft: '#E6F4EA',
  warning: '#7A4A00',
  warningSoft: '#FFF3DC',
  danger: '#A12828',
  dangerSoft: '#FDECEC',
  onDanger: '#FFFFFF',
  overlay: 'rgba(11, 27, 58, 0.55)',
  whatsapp: '#1FA855',
  star: '#F5A524',

  ink: NAVY,
  ink2: '#17305A',
  ink3: '#2A4472',
  onInk: '#FFFFFF',
  onInkMuted: '#AFC0D8',
  onInkFaint: '#7F93B3',
  inkRing: '#3A5578',
  action: '#0A6FD8',
  onAction: '#FFFFFF',
  actionText: '#0A5FC2',
  actionSoft: '#E7F0FB',
  signal: '#F5A524',
  onSignal: NAVY,
  signalSoft: '#FFF3DC',
  signalSoftText: '#7A4A00',
  signalStrong: '#B26B00',
  divider: '#EEF0F4',
  textFaint: '#7A869A',
  tabInactive: '#5D6A80',
  iconFaint: '#9AA6B8',
};

/**
 * Dark scheme: the v2 doc defines the light identity; this keeps the same hues
 * on a deep-navy canvas (ink surfaces stay navy, text flips to light).
 */
export const darkColors: ColorTokens = {
  background: '#060E1F',
  card: '#0E1A31',
  text: '#E8EDF5',
  textMuted: '#A9B6CA',
  primary: '#2F7FE0',
  onPrimary: '#FFFFFF',
  electric: '#2F7FE0',
  onElectric: '#FFFFFF',
  accent: '#13294A',
  accentText: '#86B6F4',
  muted: '#172440',
  photo: '#FFFFFF',
  border: '#22314D',
  borderStrong: '#33456A',
  success: '#5BC985',
  successSoft: '#12321F',
  warning: '#FFCF7A',
  warningSoft: '#3A2A0C',
  danger: '#F07575',
  dangerSoft: '#3C1616',
  onDanger: '#FFFFFF',
  overlay: 'rgba(0, 0, 0, 0.6)',
  whatsapp: '#25D366',
  star: '#F5A524',

  ink: NAVY,
  ink2: '#17305A',
  ink3: '#2A4472',
  onInk: '#FFFFFF',
  onInkMuted: '#AFC0D8',
  onInkFaint: '#7F93B3',
  inkRing: '#3A5578',
  action: '#2F7FE0',
  onAction: '#FFFFFF',
  actionText: '#86B6F4',
  actionSoft: '#13294A',
  signal: '#F5A524',
  onSignal: NAVY,
  signalSoft: '#3A2A0C',
  signalSoftText: '#FFCF7A',
  signalStrong: '#F5A524',
  divider: '#1A2741',
  textFaint: '#8494AD',
  tabInactive: '#8D9AB0',
  iconFaint: '#6C7A93',
};

/** Premium grid (docs/DESIGN_PREMIUM.md ق٣): 4 · 8 · 12 · 16 · 20 · 24 · 32 · 48 only (`xxs` 2 is for hairline gaps). */
export const spacing = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;
/** Premium radii (ق٣): badge 6 · thumbnail 8 · button/input 12 · card 16 · hero 20 · sheet 24. */
export const radius = { xs: 6, sm: 8, md: 12, lg: 16, xl: 20, sheet: 24, full: 999 } as const;

/**
 * Depth (ق٢): three layers above the floor, navy-tinted and soft. A card has a
 * shadow OR a border, never both. Spread into a style: `{ ...elevation(1) }`.
 *  1 surface (cards, lists) · 2 raised (hero, bottom bar, floating buttons) · 3 floating (sheets, dialogs).
 */
export function elevation(level: 0 | 1 | 2 | 3): {
  shadowColor?: string;
  shadowOpacity?: number;
  shadowRadius?: number;
  shadowOffset?: { width: number; height: number };
  elevation?: number;
} {
  if (level === 0) return {};
  const spec = level === 1 ? { o: 0.07, r: 3, y: 1, e: 1 } : level === 2 ? { o: 0.1, r: 10, y: 4, e: 4 } : { o: 0.16, r: 24, y: 8, e: 12 };
  return { shadowColor: '#0B1B3A', shadowOpacity: spec.o, shadowRadius: spec.r, shadowOffset: { width: 0, height: spec.y }, elevation: spec.e };
}
/** Body text never goes below 14 (11 is the floor for labels). `base` 15 = body copy. */
export const fontSize = { xxs: 11, xs: 12, sm: 14, base: 15, md: 16, lg: 18, xl: 22, xxl: 28 } as const;
/**
 * Tajawal has no 600 (it rendered Bold). docs/DESIGN_PREMIUM.md rule 5: 700 is for
 * titles and prices only, so «semibold» is the Medium cut, same as the web apps.
 */
export const fontWeight = { regular: '400', medium: '500', semibold: '500', bold: '700' } as const;
/** Minimum touch target (Material 48dp; the doc's floor is 44). */
export const touchSize = 48;

/** Motion (doc «الحركة»): entry rise 550 ms / 14 px / 60 ms stagger; transitions 250–350 ms. */
export const motion = { riseDuration: 550, riseDistance: 14, riseStagger: 60, transition: 300, pressScale: 0.97 } as const;

/** The floor indicator's current-step glow (box-shadow 0 0 12px rgba(245,165,36,.45) + 3px halo). */
export const signalGlow = { halo: 'rgba(245, 165, 36, 0.25)', shadow: 'rgba(245, 165, 36, 0.45)' } as const;

export interface Theme {
  dark: boolean;
  colors: ColorTokens;
  spacing: typeof spacing;
  radius: typeof radius;
  fontSize: typeof fontSize;
  fontWeight: typeof fontWeight;
  touchSize: number;
  motion: typeof motion;
}

export const lightTheme: Theme = { dark: false, colors: lightColors, spacing, radius, fontSize, fontWeight, touchSize, motion };
export const darkTheme: Theme = { dark: true, colors: darkColors, spacing, radius, fontSize, fontWeight, touchSize, motion };

/** Follows the system light/dark setting. */
export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? darkTheme : lightTheme;
}
