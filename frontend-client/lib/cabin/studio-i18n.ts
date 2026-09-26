import { useI18n } from "@/lib/i18n";

/**
 * The Cabin Studio's own flat text dictionary — separate from the app-wide
 * `lib/i18n` translations because the studio's vocabulary (tool names, view
 * names, top-bar actions, …) is specific to it and grows with every studio
 * task (11–16). Each of those tasks adds its keys here rather than starting
 * a new dictionary.
 *
 * `en` is the source of truth for the key set; `ar`'s `Record<keyof typeof en,
 * string>` annotation makes a missing/extra Arabic key a compile error.
 */
const en = {
  // Left-rail tool names
  "tool.references": "References",
  "tool.size": "Size",
  "tool.doors": "Doors",
  "tool.walls": "Walls",
  "tool.ceiling": "Ceiling",
  "tool.floor": "Floor",
  "tool.cop": "Control panel",
  "tool.accessories": "Accessories",
  "tool.engineering": "Engineering",

  // Simple/Pro mode toggle
  "mode.simple": "Simple",
  "mode.pro": "Pro",

  // Elevator types
  "type.PASSENGER": "Passenger",
  "type.BED": "Bed",
  "type.FREIGHT": "Freight",
  "type.HOME": "Home",

  // Viewport modes
  "view.3d": "3D",
  "view.top": "Top",
  "view.front": "Front",
  "view.side": "Side",
  "view.split": "Split",

  // Top-bar actions
  "action.save": "Save",
  "action.share": "Share",
  "action.export": "Export",
  "action.order": "Order",
  "action.undo": "Undo",
  "action.redo": "Redo",
} as const;

const ar: Record<keyof typeof en, string> = {
  "tool.references": "المراجع",
  "tool.size": "الأبعاد",
  "tool.doors": "الأبواب",
  "tool.walls": "الحوائط",
  "tool.ceiling": "السقف",
  "tool.floor": "الأرضية",
  "tool.cop": "لوحة التحكم",
  "tool.accessories": "الملحقات",
  "tool.engineering": "الهندسة",

  "mode.simple": "بسيط",
  "mode.pro": "احترافي",

  "type.PASSENGER": "ركاب",
  "type.BED": "سرير",
  "type.FREIGHT": "بضائع",
  "type.HOME": "منزلي",

  "view.3d": "ثلاثي الأبعاد",
  "view.top": "مسقط أفقي",
  "view.front": "واجهة أمامية",
  "view.side": "واجهة جانبية",
  "view.split": "عرض مقسم",

  "action.save": "حفظ",
  "action.share": "مشاركة",
  "action.export": "تصدير",
  "action.order": "اطلب",
  "action.undo": "تراجع",
  "action.redo": "إعادة",
};

export type StudioKey = keyof typeof en;

const TEXT = { en, ar } as const satisfies Record<"en" | "ar", Record<StudioKey, string>>;

/** `t('tool.walls')` → the studio string for the active locale. */
export function useStudioText(): (key: StudioKey) => string {
  const { locale } = useI18n();
  return (key: StudioKey) => TEXT[locale][key];
}
