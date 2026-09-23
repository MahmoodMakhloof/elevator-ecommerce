/**
 * Finish presets for the home-page cabin showcase. Kept free of three.js so
 * `sections/CabinShowcaseSection.tsx` can import it statically while the 3D
 * view itself (`HomeCabinShowcase.tsx`) stays in a lazily loaded chunk.
 * Colours are sRGB hex, as three's `Color` expects.
 */
export interface CabinPreset {
  id: string;
  ar: string;
  en: string;
  wall: { color: number; metalness: number; roughness: number };
  floor: { color: number; roughness: number };
  ceilingLight: number;
  /** Panel reveals, shell, ceiling and sill. */
  trim: number;
}

export const CABIN_PRESETS: CabinPreset[] = [
  {
    id: "hairline",
    ar: "ستانلس هيرلاين",
    en: "Hairline stainless",
    wall: { color: 0xb8bcc2, metalness: 0.9, roughness: 0.35 },
    floor: { color: 0x2b2d31, roughness: 0.28 },
    ceilingLight: 0xffffff,
    trim: 0x2a2c30,
  },
  {
    id: "gold",
    ar: "ذهبي فاخر",
    en: "Luxury gold",
    wall: { color: 0xc9a45c, metalness: 0.85, roughness: 0.3 },
    floor: { color: 0x1c1c1c, roughness: 0.22 },
    ceilingLight: 0xfff1d6,
    trim: 0x1f1a12,
  },
  {
    id: "wood",
    ar: "خشب دافئ",
    en: "Warm wood",
    wall: { color: 0x8a5a3b, metalness: 0.05, roughness: 0.7 },
    floor: { color: 0xe8e2d6, roughness: 0.4 },
    ceilingLight: 0xfff4e0,
    trim: 0x3a2a1f,
  },
];
