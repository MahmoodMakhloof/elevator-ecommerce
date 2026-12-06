/**
 * Studio strings for the phone layout (below `lg`): the canvas toolbar and its
 * "More" sheet, the editor sheet's handle, and the short view names. Spread
 * into the studio dictionary (lib/cabin/studio-i18n.ts) like the immersive
 * file. `en` is the key set; `ar` must match it exactly.
 */
export const MOBILE_EN = {
  "m.canvasTools": "View tools",
  "m.more": "More",
  "m.moreTitle": "More tools",
  "m.moreIssues": "More · {n} standards to review",
  "m.viewGroup": "View",
  "m.studioGroup": "Studio",
  "m.inside": "Inside view",
  "m.outside": "Outside view",
  "m.xray": "See-through walls",
  "m.explode": "Explore parts",
  "m.assemble": "Assemble cabin",
  "m.reset": "Reset view",
  "m.close": "Close",
  "m.sheet": "Editing panel",
  "m.sheetHandle": "Panel size: drag, double-tap, or use the arrow keys",
  "m.showMore": "Show more",
  "m.showLess": "Show less",
  "m.view.3d": "3D",
  "m.view.top": "Top",
  "m.view.front": "Front",
  "m.view.side": "Side",
  "m.view.split": "Split",
} as const;

export const MOBILE_AR: Record<keyof typeof MOBILE_EN, string> = {
  "m.canvasTools": "أدوات العرض",
  "m.more": "المزيد",
  "m.moreTitle": "أدوات أخرى",
  "m.moreIssues": "المزيد · {n} من المعايير تحتاج مراجعة",
  "m.viewGroup": "العرض",
  "m.studioGroup": "الاستوديو",
  "m.inside": "العرض من الداخل",
  "m.outside": "العرض من الخارج",
  "m.xray": "جدران شفافة",
  "m.explode": "عرض الأجزاء",
  "m.assemble": "تجميع الكابينة",
  "m.reset": "إعادة ضبط العرض",
  "m.close": "إغلاق",
  "m.sheet": "لوحة التعديل",
  "m.sheetHandle": "حجم اللوحة: اسحب، أو انقر مرتين، أو استخدم مفاتيح الأسهم",
  "m.showMore": "اعرض المزيد",
  "m.showLess": "اعرض أقل",
  "m.view.3d": "3D",
  "m.view.top": "أفقي",
  "m.view.front": "أمامي",
  "m.view.side": "جانبي",
  "m.view.split": "مقسّم",
};
