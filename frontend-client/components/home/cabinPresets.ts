/**
 * The home page's studio section shows four of Montra's reference designs,
 * one per style. Each preset mirrors a reference model seeded by
 * `backend/prisma/seed-cabin-studio.ts` (MODELS) and the appearance specs of
 * the options it picks (APPEARANCE), using the studio's own texture maps
 * under `/materials/cabin/`, so the cabin a visitor sees here is the one the
 * studio opens.
 *
 * Kept free of three.js (and of the studio's stores and API layer) so
 * `sections/CabinShowcaseSection.tsx` can import it statically while the 3D
 * view itself (`HomeCabinShowcase.tsx`) stays in a lazily loaded chunk.
 * Colours are sRGB hex, as three's `Color` expects; a texture map is
 * multiplied by its colour, exactly as the studio renders it.
 */
export interface CabinPreset {
  /** The studio style code (MODERN, CLASSIC, …); names come from `STYLE_META`. */
  style: string;
  /** The reference design's name, as the studio shows it. */
  ar: string;
  en: string;
  wall: { color: number; metalness: number; roughness: number; texture?: string };
  floor: { color: number; roughness: number; texture?: string };
  ceilingLight: number;
  /** Panel reveals, shell lining, ceiling and sill. */
  trim: number;
}

const STEEL = "/materials/cabin/steel.webp";
const WALNUT = "/materials/cabin/walnut.webp";
const GRANITE = "/materials/cabin/granite.webp";
const MARBLE = "/materials/cabin/marble.webp";

export const CABIN_PRESETS: CabinPreset[] = [
  {
    // PAX_MODERN_GRAPHITE: black hairline stainless, stainless LED ceiling, granite.
    style: "MODERN",
    ar: "عصري جرافيت",
    en: "Modern Graphite",
    wall: { color: 0x3a3d42, metalness: 0.85, roughness: 0.32, texture: STEEL },
    floor: { color: 0x6f7379, roughness: 0.3, texture: GRANITE },
    ceilingLight: 0xffffff,
    trim: 0xb9bec3,
  },
  {
    // PAX_CLASSIC_WALNUT: wood veneer, wooden slat ceiling, Botticino marble.
    style: "CLASSIC",
    ar: "كلاسيك جوز",
    en: "Classic Walnut",
    wall: { color: 0xb07a4e, metalness: 0, roughness: 0.6, texture: WALNUT },
    floor: { color: 0xd9cdb8, roughness: 0.28, texture: MARBLE },
    ceilingLight: 0xfff1d6,
    trim: 0x5a3c26,
  },
  {
    // PAX_LUXURY_GOLD: gold mirror PVD, backlit acrylic ceiling, Carrara marble.
    style: "LUXURY",
    ar: "لوكس ذهبي",
    en: "Luxury Gold",
    wall: { color: 0xd4af37, metalness: 0.9, roughness: 0.18 },
    floor: { color: 0xeceae6, roughness: 0.25, texture: MARBLE },
    ceilingLight: 0xfff6e0,
    trim: 0x2a241a,
  },
  {
    // BED_CARE_STANDARD: antibacterial white paint, hospital vinyl, flat LED ceiling.
    style: "HEALTHCARE",
    ar: "رعاية قياسي",
    en: "Care Standard",
    wall: { color: 0xeef1f0, metalness: 0.05, roughness: 0.45 },
    floor: { color: 0x9fb5b0, roughness: 0.5 },
    ceilingLight: 0xf4f8ff,
    trim: 0xd5dadd,
  },
];
