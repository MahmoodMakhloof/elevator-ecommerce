/**
 * «Dense» density of the v2 identity for the supply side (trader + factory),
 * per docs/DESIGN_PREMIUM.md: spacing only from 4·8·12·16·20·24·32·48, radii
 * badge 6 · thumbnail 8 · control 12 · card 16 · hero 20 · sheet 24, and three
 * depth levels (cards = shadow-1 without a border, hero/bars = shadow-2,
 * sheets = shadow-3). Kept in the business app so @montra/core stays untouched
 * until the lead promotes these values into the shared theme.
 */

import { Platform, type ViewStyle } from 'react-native';

export const space = { s4: 4, s8: 8, s12: 12, s16: 16, s20: 20, s24: 24, s32: 32, s48: 48 } as const;

export const radii = { badge: 6, thumb: 8, control: 12, card: 16, hero: 20, sheet: 24, full: 999 } as const;

/** Press 120 ms · state change 200 ms · screen/sheet 300 ms (rule 11). */
export const durations = { press: 120, state: 200, enter: 300, stagger: 40, staggerMax: 6 } as const;

/**
 * Fixed pair for the selected filter pill on the navy header: white pill, navy
 * text, in both schemes (theme `card`/`ink` collapse to navy-on-navy in dark).
 */
export const onInkSelected = { bg: '#FFFFFF', fg: '#0B1B3A' } as const;

/**
 * The «act now» tag (tone 'new'): navy with white text on a white row; in dark the
 * row itself is navy, so the tag inverts to light with navy text (≥ 4.5:1 both).
 */
export function strongTag(dark: boolean): { bg: string; fg: string } {
  return dark ? { bg: '#E6ECF5', fg: '#0B1B3A' } : { bg: '#0B1B3A', fg: '#FFFFFF' };
}

const SHADOWS: Record<1 | 2 | 3, { opacity: number; radius: number; y: number; elevation: number }> = {
  1: { opacity: 0.06, radius: 8, y: 2, elevation: 1 },
  2: { opacity: 0.1, radius: 16, y: 6, elevation: 4 },
  3: { opacity: 0.16, radius: 24, y: 12, elevation: 12 },
};

/** Soft navy shadow (shadow-1/2/3). Android uses elevation. */
export function shadow(level: 1 | 2 | 3, ink: string): ViewStyle {
  const s = SHADOWS[level];
  return Platform.OS === 'android'
    ? { elevation: s.elevation, shadowColor: ink }
    : { shadowColor: ink, shadowOpacity: s.opacity, shadowRadius: s.radius, shadowOffset: { width: 0, height: s.y } };
}
