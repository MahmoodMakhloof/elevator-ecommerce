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
  "action.more": "More actions",
  "action.retry": "Try again",

  // Studio shell (task 11)
  "studio.name": "Studio",
  "studio.home": "Montra home",
  "studio.type": "Elevator type",
  "studio.mode": "Workspace mode",
  "studio.tools": "Design tools",
  "studio.views": "Views",
  "design.name": "Design name",
  "design.untitled": "Untitled cabin",
  "price.label": "Estimate",
  "price.loading": "Updating the price…",
  "price.error": "Couldn't update the price. It will retry on your next change.",
  "price.pending": "Pricing…",
  "order.blocked": "Fix the engineering errors before ordering.",
  "canvas.loading3d": "Preparing the 3D view…",
  "canvas.catalogError": "Couldn't load the finishes catalog.",
  "fit.persons": "Fits {n} persons",
  "fit.ok": "Within guidelines",
  "fit.review": "Needs a review",
  "status.size": "Size",
  "status.area": "Area",
  "status.load": "Load",
  "status.capacity": "Capacity",
  "status.doors": "Doors",
  "status.ok": "All checks pass",
  "status.warnings": "{n} to review",
  "status.errors": "{n} to fix",
  "unit.mm": "mm",
  "unit.m2": "m²",
  "unit.kg": "kg",
  "unit.persons": "persons",
  "inspector.soon": "This tool's settings will appear here.",
  "hint.references": "Start from a ready-made Montra design.",
  "hint.size": "Cabin width, depth, height and rated load.",
  "hint.doors": "Door count, position and how they open.",
  "hint.walls": "Wall panels and their finish.",
  "hint.ceiling": "Ceiling design and lighting layout.",
  "hint.floor": "Floor material and pattern.",
  "hint.cop": "Car operating panel style and position.",
  "hint.accessories": "Handrail, mirror and lighting.",
  "hint.engineering": "EN 81-20 area, load and door checks.",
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
  "action.more": "إجراءات أخرى",
  "action.retry": "حاول تاني",

  "studio.name": "ستوديو",
  "studio.home": "الرئيسية في مونترا",
  "studio.type": "نوع المصعد",
  "studio.mode": "وضع مساحة العمل",
  "studio.tools": "أدوات التصميم",
  "studio.views": "طرق العرض",
  "design.name": "اسم التصميم",
  "design.untitled": "كابينة بدون اسم",
  "price.label": "السعر التقديري",
  "price.loading": "جارٍ تحديث السعر…",
  "price.error": "تعذّر تحديث السعر. هنحاول تاني مع أول تعديل.",
  "price.pending": "جارٍ التسعير…",
  "order.blocked": "صحّح أخطاء الفحص الهندسي قبل الطلب.",
  "canvas.loading3d": "جارٍ تجهيز العرض ثلاثي الأبعاد…",
  "canvas.catalogError": "تعذّر تحميل كتالوج التشطيبات.",
  "fit.persons": "تسع {n} أشخاص",
  "fit.ok": "مطابقة للإرشادات",
  "fit.review": "محتاجة مراجعة",
  "status.size": "المقاس",
  "status.area": "المساحة",
  "status.load": "الحمولة",
  "status.capacity": "السعة",
  "status.doors": "الأبواب",
  "status.ok": "كل الفحوصات سليمة",
  "status.warnings": "{n} للمراجعة",
  "status.errors": "{n} للتصحيح",
  "unit.mm": "مم",
  "unit.m2": "م²",
  "unit.kg": "كجم",
  "unit.persons": "أشخاص",
  "inspector.soon": "إعدادات الأداة دي هتظهر هنا.",
  "hint.references": "ابدأ من تصميم جاهز من مونترا.",
  "hint.size": "عرض الكابينة وعمقها وارتفاعها والحمولة.",
  "hint.doors": "عدد الأبواب ومكانها وطريقة فتحها.",
  "hint.walls": "ألواح الحوائط وتشطيبها.",
  "hint.ceiling": "تصميم السقف وتوزيع الإضاءة.",
  "hint.floor": "خامة الأرضية ونقشتها.",
  "hint.cop": "شكل لوحة التحكم ومكانها.",
  "hint.accessories": "الدرابزين والمراية والإضاءة.",
  "hint.engineering": "فحوصات المساحة والحمولة والأبواب حسب EN 81-20.",
};

export type StudioKey = keyof typeof en;

const TEXT = { en, ar } as const satisfies Record<"en" | "ar", Record<StudioKey, string>>;

/** `t('tool.walls')` → the studio string for the active locale. */
export function useStudioText(): (key: StudioKey) => string {
  const { locale } = useI18n();
  return (key: StudioKey) => TEXT[locale][key];
}
