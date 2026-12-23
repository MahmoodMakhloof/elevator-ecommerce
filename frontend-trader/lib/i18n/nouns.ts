/**
 * Nouns after a number, by the language's own grammar. A message writes the noun inside the
 * placeholder and interpolate() picks its form:
 *
 *   "{n#صنف}"      → «صنف واحد», «صنفان», «3 أصناف», «12 صنفًا», «100 صنف»
 *   "في {n#صنف:gen}" → «في صنفين»: after a preposition, a verb's object, «إضافة» or «لمدة»
 *   "{n#item}"     → "1 item", "3 items"
 */

/** One, two, 3–10, 11–99, and the hundreds; `one` and `two` are whole phrases. */
type ArabicForms = readonly [one: string, two: string, few: string, many: string, other: string];

const ARABIC: Record<string, ArabicForms> = {
  صنف: ["صنف واحد", "صنفان", "أصناف", "صنفًا", "صنف"],
  "صنف آخر": ["صنف آخر", "صنفان آخران", "أصناف أخرى", "صنفًا آخر", "صنف آخر"],
  منتج: ["منتج واحد", "منتجان", "منتجات", "منتجًا", "منتج"],
  "منتج جديد": ["منتج جديد", "منتجان جديدان", "منتجات جديدة", "منتجًا جديدًا", "منتج جديد"],
  قطعة: ["قطعة واحدة", "قطعتان", "قطع", "قطعة", "قطعة"],
  قسم: ["قسم واحد", "قسمان", "أقسام", "قسمًا", "قسم"],
  طلب: ["طلب واحد", "طلبان", "طلبات", "طلبًا", "طلب"],
  "طلب آخر": ["طلب آخر", "طلبان آخران", "طلبات أخرى", "طلبًا آخر", "طلب آخر"],
  عرض: ["عرض واحد", "عرضان", "عروض", "عرضًا", "عرض"],
  "عرض جديد": ["عرض جديد", "عرضان جديدان", "عروض جديدة", "عرضًا جديدًا", "عرض جديد"],
  "رسالة جديدة": ["رسالة جديدة", "رسالتان جديدتان", "رسائل جديدة", "رسالة جديدة", "رسالة جديدة"],
  حرف: ["حرف واحد", "حرفان", "أحرف", "حرفًا", "حرف"],
  دقيقة: ["دقيقة واحدة", "دقيقتان", "دقائق", "دقيقة", "دقيقة"],
  ساعة: ["ساعة واحدة", "ساعتان", "ساعات", "ساعة", "ساعة"],
  يوم: ["يوم واحد", "يومان", "أيام", "يومًا", "يوم"],
};

const arabic = new Intl.PluralRules("ar");

/** Whether an Arabic noun («صنف», «صنف:gen») has its forms above. */
export const hasNoun = (noun: string): boolean => noun.split(":")[0] in ARABIC;

/** `shown` is the number as it will be read («1,250»). */
export function counted(noun: string, shown: string): string {
  const n = Number(shown.replace(/[,\s]/g, ""));
  const [key, form] = noun.split(":");
  const forms = ARABIC[key];
  if (!forms) return `${shown} ${n === 1 ? key : `${key}s`}`;
  const [one, two, few, many, other] = forms;
  switch (Number.isFinite(n) ? arabic.select(n) : "other") {
    case "one":
      return one;
    case "two":
      // «صنفان جديدان» → «صنفين جديدين».
      return form === "gen" ? two.replace(/ان(?= |$)/g, "ين") : two;
    case "few":
      return `${shown} ${few}`;
    case "many":
      return `${shown} ${many}`;
    default:
      return `${shown} ${other}`;
  }
}
