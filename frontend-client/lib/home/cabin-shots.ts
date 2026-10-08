/**
 * Photos for the home page's studio section: one finished cabin per style
 * chip. Each file lives under `public/media/` and is listed, with its
 * provenance, in `public/media/CREDITS.md`.
 *
 * Replacing a photo: save the new file under a NEW name and point `src` at
 * it. `next/image` caches optimised images by URL for 30 days, so a file
 * overwritten in place keeps serving the old picture.
 */
export interface CabinShot {
  /** Stable key for the chip; never shown. */
  id: string;
  src: string;
  width: number;
  height: number;
  /** Chip text. */
  label: { ar: string; en: string };
  /** Image alt text. */
  alt: { ar: string; en: string };
}

export const CABIN_SHOTS: CabinShot[] = [
  {
    id: "modern",
    src: "/media/cabin-modern-navy.webp",
    width: 1536,
    height: 1024,
    label: { ar: "عصري", en: "Modern" },
    alt: {
      ar: "كابينة أسانسير عصرية بألواح كحلي واستانلس ستيل وأرضية رخام",
      en: "Modern elevator cabin with navy panels, stainless steel and a marble floor",
    },
  },
  {
    id: "classic",
    src: "/media/cabin-classic-walnut.webp",
    width: 1024,
    height: 768,
    label: { ar: "كلاسيكي", en: "Classic" },
    alt: {
      ar: "كابينة أسانسير كلاسيكية بقشرة خشب جوز وإطارات استانلس",
      en: "Classic elevator cabin in walnut veneer with stainless trim",
    },
  },
  {
    id: "luxury",
    src: "/media/cabin-luxury-gold.webp",
    width: 1536,
    height: 1024,
    label: { ar: "فاخر", en: "Luxury" },
    alt: {
      ar: "كابينة أسانسير فاخرة باستانلس ذهبي مرايا وأرضية رخام",
      en: "Luxury elevator cabin in gold mirror stainless with a marble floor",
    },
  },
  {
    id: "panoramic",
    src: "/media/cabin-panoramic-glass.webp",
    width: 1365,
    height: 1024,
    label: { ar: "بانوراما", en: "Panoramic" },
    alt: {
      ar: "كابينة أسانسير بانورامية زجاجية تطل على المدينة",
      en: "Panoramic glass elevator cabin overlooking the city",
    },
  },
];
