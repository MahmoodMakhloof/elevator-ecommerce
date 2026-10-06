/**
 * The customer site's photo set: one manifest, so every page takes the same
 * file and the same bilingual alt text. Files live in public/media/ and are
 * produced by scripts/media/generate.ts (art direction in scripts/media/brief.ts).
 *
 * The alt text describes what each picture actually shows, placeholders
 * included. When a placeholder is regenerated, update its alt text here and
 * its line in public/media/CREDITS.md, and save it under a NEW file name:
 * next/image and nginx cache /media for 30 days, so an in-place swap stays
 * stale.
 */

export type MediaId =
  | "hero"
  | "intent-parts"
  | "intent-install"
  | "intent-maintenance"
  | "intent-cabin"
  | "install-site"
  | "install-lobby"
  | "maint-technician"
  | "maint-machine-room"
  | "maint-control"
  | "cabin-luxury"
  | "cabin-residential"
  | "cabin-panoramic"
  | "about-team"
  | "about-hq"
  | "contractors-site"
  | "help"
  | "empty-state";

export interface MediaEntry {
  src: string;
  alt: { ar: string; en: string };
}

export const MEDIA: Record<MediaId, MediaEntry> = {
  hero: {
    src: "/media/hero.webp",
    alt: {
      ar: "كابينة مصعد ستانلس بإضاءة دافئة وأبوابها مفتوحة على مدخل رخامي",
      en: "Brushed-stainless elevator cabin with warm cove lighting, doors open onto a marble lobby",
    },
  },
  "intent-parts": {
    src: "/media/intent-parts.webp",
    alt: {
      ar: "ماكينة جر بطارة صفراء وكروت تحكم وقطع مصاعد على طاولة ستانلس",
      en: "Traction machine with a yellow sheave, control boards and elevator parts on a steel workbench",
    },
  },
  "intent-install": {
    src: "/media/intent-install.webp",
    alt: {
      ar: "فني بزي كحلي يركّب مصعد داخل بير الأسانسير في مبنى تحت الإنشاء",
      en: "Technician in a navy uniform installing an elevator in the shaft of a building under construction",
    },
  },
  "intent-maintenance": {
    src: "/media/intent-maintenance.webp",
    alt: {
      ar: "فني صيانة بزي كحلي بيفحص باب مصعد ستانلس",
      en: "Maintenance technician in a navy uniform inspecting a stainless elevator door",
    },
  },
  "intent-cabin": {
    src: "/media/intent-cabin.webp",
    alt: {
      ar: "كابينة مصعد بحوائط خشبية ودرابزين ستانلس وإضاءة سقف",
      en: "Elevator cabin with wood-effect walls, a stainless handrail and a lit ceiling",
    },
  },
  "install-site": {
    src: "/media/install-site.webp",
    alt: {
      ar: "عمارة سكنية تحت الإنشاء بسقالات وبير مصعد زجاجي على الواجهة",
      en: "Residential building under construction with scaffolding and a glass elevator shaft on the facade",
    },
  },
  "install-lobby": {
    src: "/media/install-lobby.webp",
    alt: {
      ar: "مدخل عمارة أنيق فيه بابين مصعد ستانلس وأرضية رخام",
      en: "Elegant building lobby with two stainless elevator doors and a marble floor",
    },
  },
  "maint-technician": {
    src: "/media/maint-technician.webp",
    alt: {
      ar: "فني بتابلت بيراجع لوحة كنترول المصعد جنب أبواب المصعد",
      en: "Technician with a tablet checking the elevator control cabinet beside the lift doors",
    },
  },
  "maint-machine-room": {
    src: "/media/maint-machine-room.webp",
    alt: {
      ar: "غرفة ماكينات نظيفة فيها ماكينة جر بدون جير ولوحة كنترول",
      en: "Clean machine room with a gearless traction machine and a controller cabinet",
    },
  },
  "maint-control": {
    src: "/media/maint-control.webp",
    alt: {
      ar: "صورة قريبة لكارت كنترول مصعد وأسلاكه مترتبة",
      en: "Close-up of an elevator controller board with neat cabling",
    },
  },
  "cabin-luxury": {
    src: "/media/cabin-luxury.webp",
    alt: {
      ar: "كابينة مصعد فاخرة بحوائط ستانلس دهبي مراية وأرضية حجر",
      en: "Luxury elevator cabin with gold mirror-stainless walls and a stone floor",
    },
  },
  "cabin-residential": {
    src: "/media/cabin-residential.webp",
    alt: {
      ar: "كابينة مصعد سكنية بحوائط كحلي وستانلس مفتوحة على مدخل منوّر",
      en: "Residential elevator cabin with navy and stainless walls, open onto a bright lobby",
    },
  },
  // TEMPORARY placeholder (an unpicked cabin-luxury candidate) — see CREDITS.md.
  "cabin-panoramic": {
    src: "/media/cabin-panoramic.webp",
    alt: {
      ar: "ست واقفة ضهرها للكاميرا جوه كابينة مصعد دهبي بحائط زجاج بانوراما مطل على المدينة والبحر",
      en: "A woman, seen from behind, in a gold elevator cabin with a panoramic glass wall overlooking the city and the sea",
    },
  },
  // TEMPORARY placeholder (Unsplash) — see CREDITS.md.
  "about-team": {
    src: "/media/about-team.webp",
    alt: {
      ar: "إيد مهندس بترسم على لوحة هندسية بمسطرة مقياس على مكتب خشب",
      en: "An engineer's hands drafting a drawing with a scale ruler on a wooden desk",
    },
  },
  // TEMPORARY placeholder (Unsplash) — see CREDITS.md.
  "about-hq": {
    src: "/media/about-hq.webp",
    alt: {
      ar: "واجهة مبنى مكاتب حديث وقت المغرب ودور شغل منوّر",
      en: "Modern office facade at dusk with one lit working floor",
    },
  },
  // TEMPORARY placeholder (Unsplash) — see CREDITS.md.
  "contractors-site": {
    src: "/media/contractors-site.webp",
    alt: {
      ar: "أبراج سكنية تحت الإنشاء وأوناش وقت الغروب",
      en: "Residential towers and cranes under construction at sunset",
    },
  },
  // TEMPORARY placeholder (Unsplash) — see CREDITS.md.
  help: {
    src: "/media/help.webp",
    alt: {
      ar: "سماعة على حامل فوق مكتب خشب جنب شاشة",
      en: "Headset on a stand on a wooden desk beside a monitor",
    },
  },
  // TEMPORARY placeholder (an unpicked cabin-residential candidate) — see CREDITS.md.
  "empty-state": {
    src: "/media/empty-state.webp",
    alt: {
      ar: "كابينة مصعد ستانلس فاضية وأبوابها مفتوحة على طرقة منوّرة",
      en: "Empty stainless elevator cabin with its doors open onto a lit corridor",
    },
  },
};

/** Shots that still carry a stand-in picture; each one must be listed in public/media/CREDITS.md. */
export const PLACEHOLDER_IDS: MediaId[] = [
  "cabin-panoramic",
  "empty-state",
  "about-team",
  "about-hq",
  "contractors-site",
  "help",
];

// TODO(media): hero video. The OpenAI Videos API (Sora) was shut down on 2026-09-24,
// so the home hero is a still with a CSS Ken Burns drift (PageHero `kenBurns`).
// When a film exists, add HERO_VIDEO here and switch HomeHero to variant="video".

/** The file and the alt text in the visitor's language. */
export function media(id: MediaId, locale: string): { src: string; alt: string } {
  const m = MEDIA[id];
  return { src: m.src, alt: locale === "ar" ? m.alt.ar : m.alt.en };
}
