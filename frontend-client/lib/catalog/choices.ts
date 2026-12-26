import { SHELF_WORDS, type ChoiceKind, type ChoiceQuestion } from "@/content/categories/choices";
import { arPersons, arProducts, pluralAr, type ArPluralForms } from "@/lib/i18n/plural";
import { categoryPath, clampDescription } from "@/lib/seo/site";

/**
 * A shelf divided the way people ask for it: by maker, origin and size. The choices and the facts are the catalogue's own
 * (backend client-items/shelf-facets.ts); this turns them into a page's words. Everything said here about the products is
 * counted or read from them, so it can never claim more than the shelf holds.
 */

export interface Choice {
  kind: ChoiceKind;
  slug: string;
  ar: string;
  en: string;
  n?: number;
  count: number;
  /** The maker's own page already is this page: link to it instead. */
  brandPage?: true;
}

export interface ShelfModel {
  id: string;
  slug: string | null;
  name: string;
  nameAr: string | null;
  brand: { slug: string; name: string; nameAr: string | null } | null;
  facets: string[];
  facts: Partial<Record<ChoiceKind, string>>;
}

export interface Shelf {
  shelf: { id: string; slug: string; name: string; nameAr: string | null; image: string | null };
  total: number;
  facets: Choice[];
  models: ShelfModel[];
}

export interface ShelfIndex {
  shelf: string;
  updatedAt: string;
  facets: (Choice & { updatedAt: string })[];
}

export const KIND_AR: Record<ChoiceKind, string> = {
  brand: "الماركة",
  origin: "المنشأ",
  power: "القدرة",
  speeds: "السرعات",
  current: "التيار",
  diameter: "القطر",
  size: "المقاس",
  load: "الحمولة",
  width: "العرض",
  design: "التصميم",
  type: "النوع",
  poles: "الأقطاب",
  series: "السلسلة",
  wires: "عدد الخطوط",
};

export const modelName = (m: Pick<ShelfModel, "name" | "nameAr">) => m.nameAr || m.name;
const brandName = (b: NonNullable<ShelfModel["brand"]>) => b.nameAr || b.name;

export const choicePath = (shelf: string, choice: Pick<Choice, "slug" | "brandPage">) =>
  choice.brandPage ? `/brands/${encodeURIComponent(choice.slug)}` : `/categories/${encodeURIComponent(shelf)}/${encodeURIComponent(choice.slug)}`;

/** What the page is called: the words of the search it answers. */
export function choicePhrase(shelf: { slug: string; nameAr: string | null; name: string }, choice: Choice): string {
  const words = SHELF_WORDS[shelf.slug];
  if (!words) return `${shelf.nameAr || shelf.name} ${choice.ar}`;
  return words.full?.[choice.slug] ?? [words.ask, choice.ar, words.tail].filter(Boolean).join(" ");
}

type Named = Parameters<typeof choicePhrase>[0];
const askedFor = (shelf: Named, choice: Choice) => SHELF_WORDS[shelf.slug]?.asked?.[choice.slug];

/** Its name in a list of prices: the words most people ask in, where they are others. */
export const choiceName = (shelf: Named, choice: Choice): string => askedFor(shelf, choice)?.name ?? choicePhrase(shelf, choice);

/** «ماكينات مصاعد إيطالية: ماكينة أسانسير إيطالي جير»: both ways it is asked for. */
export function choiceHeading(shelf: Named, choice: Choice): string {
  const asked = askedFor(shelf, choice);
  return asked ? `${asked.name}: ${choicePhrase(shelf, choice)}` : choicePhrase(shelf, choice);
}

export const modelsOf = (shelf: Shelf, choice: Pick<Choice, "slug">) => shelf.models.filter((m) => m.facets.includes(choice.slug));

/** Makers among some models, most models first. */
export function makersOf(models: ShelfModel[]): { slug: string; name: string; count: number }[] {
  const seen = new Map<string, { slug: string; name: string; count: number }>();
  for (const { brand } of models) if (brand) seen.set(brand.slug, { slug: brand.slug, name: brandName(brand), count: (seen.get(brand.slug)?.count ?? 0) + 1 });
  return [...seen.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "ar"));
}

const number = (label: string) => Number(/^[\d.]+/.exec(label)?.[0] ?? NaN);
const unit = (label: string) => label.replace(/^[\d.]+\s*/, "");
const MEASURED: ChoiceKind[] = ["power", "load", "current", "diameter", "size", "width", "wires"];

/** «من 6 إلى 30 حصان»: the span of a measure among some models, by its most common unit; null when there is none to tell. */
export function spanOf(models: ShelfModel[], kind: ChoiceKind): string | null {
  const labels = models.flatMap((m) => m.facts[kind] ?? []);
  const units = new Map<string, number>();
  for (const l of labels) units.set(unit(l), (units.get(unit(l)) ?? 0) + 1);
  const main = [...units].sort((a, b) => b[1] - a[1])[0]?.[0];
  const sizes = [...new Set(labels.filter((l) => unit(l) === main).map(number))].sort((a, b) => a - b);
  return sizes.length > 1 ? `من ${sizes[0]} إلى ${sizes[sizes.length - 1]} ${main}` : null;
}

/** Said in this order, whatever the order of the models. */
const ORDERED = ["أحادي", "ثنائي", "ثلاثي", "سرعة واحدة", "سرعتين"];
const valuesOf = (models: ShelfModel[], kind: ChoiceKind) => [...new Set(models.flatMap((m) => m.facts[kind] ?? []))].sort((a, b) => ORDERED.indexOf(a) - ORDERED.indexOf(b));

/** The columns that tell these models apart: said by at least two of them, and not the same for all. */
export function columnsOf(shelf: Shelf, models: ShelfModel[], without?: ChoiceKind): ChoiceKind[] {
  const order = [...new Set(shelf.facets.map((f) => f.kind)), "load", "power"] as ChoiceKind[];
  return [...new Set(order)].filter((k) => k !== without && k !== "brand" && models.filter((m) => m.facts[k]).length > 1 && valuesOf(models, k).length > 1).slice(0, 3);
}

const list = (names: string[]) => names.join(" و");

/** «8 ماكينات»: counted by the shelf's own word. */
export const countOf = (shelf: string, n: number, choice?: string) => {
  const words = SHELF_WORDS[shelf];
  return words ? pluralAr(n, words.nounFor?.[choice ?? ""] ?? words.noun) : arProducts(n);
};

const SPAN_AR: Partial<Record<ChoiceKind, string>> = {
  power: "بقدرات",
  load: "بحمولات",
  current: "بتيارات",
  diameter: "بأقطار",
  size: "بمقاسات",
  width: "بعروض",
  wires: "بعدد خطوط",
};

/** «منها» unless every one of them has its maker written: a shelf half unnamed is not all theirs. */
function makersText(models: ShelfModel[], most: number): string {
  const makers = makersOf(models);
  if (!makers.length) return "";
  const all = makers.reduce((sum, m) => sum + m.count, 0) === models.length;
  return `${all ? "من" : "منها"} ${list(makers.slice(0, most).map((m) => m.name))}${makers.length > most ? " وغيرها" : ""}`;
}

const alsoOf = (shelf: string, choice: Choice) => SHELF_WORDS[shelf]?.alsoFor?.[choice.slug] ?? SHELF_WORDS[shelf]?.also ?? "";

/** What the shelf holds of this choice, in a sentence counted from its models. */
export function choiceLead(shelf: Shelf, choice: Choice): string {
  const models = modelsOf(shelf, choice);
  const origins = choice.kind === "origin" ? [] : valuesOf(models, "origin");
  const spans = MEASURED.filter((k) => k !== choice.kind).flatMap((k) => {
    const span = spanOf(models, k);
    return span ? [`${SPAN_AR[k]} ${span}`] : [];
  });
  const parts = [
    countOf(shelf.shelf.slug, models.length, choice.slug),
    choice.kind === "brand" ? "" : makersText(models, 4),
    spans.slice(0, 2).join(" و"),
    !spans.length && origins.length > 1 ? `بمنشأ ${list(origins)}` : "",
  ].filter(Boolean);
  const also = alsoOf(shelf.shelf.slug, choice);
  return `${parts.join(" ")}. ${also ? `${also}. ` : ""}قارن المواصفات في الجدول، ثم اطلب السعر من تجار موثّقين.`;
}

const MODELS: ArPluralForms = { one: "موديل واحد", two: "موديلان", few: "موديلات", many: "موديلًا", other: "موديل" };
const MAX_TITLE = 60;
export function choiceTitle(shelf: Shelf, choice: Choice, year = new Date().getFullYear()): string {
  const price = askedFor(shelf.shelf, choice)?.title ?? `سعر ${choicePhrase(shelf.shelf, choice)}`;
  const tries = [`${price} ${year} — ${pluralAr(choice.count, MODELS)} | مونترا`, `${price} ${year} | مونترا`, `${price} | مونترا`, price];
  return tries.find((t) => t.length <= MAX_TITLE) ?? tries[tries.length - 1];
}

/** Kinds told by a word («أحادي وثنائي وثلاثي»), worth naming where a page holds more than one. */
const WORDED: ChoiceKind[] = ["poles", "speeds", "design", "origin"];
const MAX_DESCRIPTION = 155;

export function choiceDescription(shelf: Shelf, choice: Choice): string {
  const slug = shelf.shelf.slug;
  const models = modelsOf(shelf, choice);
  const makers = choice.kind === "brand" ? "" : makersText(models, 3);
  const span = MEASURED.filter((k) => k !== choice.kind).map((k) => spanOf(models, k)).find(Boolean) ?? "";
  const worded = WORDED.filter((k) => k !== choice.kind)
    .map((k) => valuesOf(models, k))
    .filter((v) => v.length > 1 && v.length < 6)
    .map(list);
  const also = alsoOf(slug, choice);
  const say = (kinds: string[], other: string) =>
    `${choicePhrase(shelf.shelf, choice)}: ${[[countOf(slug, models.length, choice.slug), makers, span].filter(Boolean).join(" "), ...kinds].join("، ")}. ${other ? `${other}. ` : ""}قارن المواصفات، ثم اطلب السعر من تجار موثّقين في مصر.`;
  // As much as Google shows, the least needed left out first.
  const tries = [say(worded, also), say(worded, ""), say(worded.slice(0, 1), ""), say([], "")];
  return tries.find((t) => t.length <= MAX_DESCRIPTION) ?? clampDescription(tries[tries.length - 1], MAX_DESCRIPTION);
}

/* ---- questions answered from the numbers themselves ---- */

const HP = 0.7355; // one metric horsepower in kW: how machine makers pair the two
const round = (x: number, to = 1) => Number(x.toFixed(to));
/** Copper in conduit, three loaded wires (IEC 60364-5-52, method B1), at 30 °C and, where it changes the size, at 40 °C. */
const WIRE_MM2: Record<number, string> = { 10: "1.5 مم²", 16: "2.5 مم²", 20: "4 مم²", 25: "4 مم²", 32: "6 مم²", 40: "10 مم²", 63: "16 أو 25 مم²", 100: "35 أو 50 مم²" };
/** Three-phase motor on 380–400 V by the contactor's AC-3 current (the usual IEC steps). */
const AC3_KW: Record<number, number> = { 9: 4, 12: 5.5, 18: 7.5, 25: 11, 32: 15, 40: 18.5, 50: 22, 65: 30, 80: 37 };

export function computedQuestions(shelf: string, choice: Choice): ChoiceQuestion[] {
  const n = choice.n;
  if (n === undefined) return [];
  const x = choice.ar;
  if (choice.kind === "power" && shelf === "geared-machines") {
    return x.includes("حصان")
      ? [{ q: `كم كيلو وات تساوي ماكينة ${x}؟ وما الإنفرتر المناسب؟`, a: `${x} تساوي نحو ${round(n * HP)} كيلو وات. ابدأ البحث من إنفرتر بهذه القدرة أو الأعلى منها مباشرة، ثم تأكد أن تياره المقنن يغطي تيار المحرك المكتوب على لوحة الماكينة، فالتيار هو الحكم وليس الحصان.` }]
      : [{ q: `كم حصانًا تساوي ماكينة ${x}؟`, a: `${x} تساوي نحو ${round(n / HP)} حصان. بعض المصانع تكتب القدرة بالكيلو وات وبعضها بالحصان، فحوّل الرقمين إلى وحدة واحدة قبل المقارنة.` }];
  }
  if (choice.kind === "power" && shelf === "inverters-and-drives")
    return [{ q: `انفرتر ${x} يناسب ماكينة كم حصان؟`, a: `${x} تساوي نحو ${round(n / HP, 0)} حصان. لكن قارن الأمبير قبل القدرة: محركات المصاعد القديمة كثيرًا ما تسحب تيارًا أعلى من غيرها بالقدرة نفسها، فتحتاج المقاس الأكبر.` }];
  if (choice.kind === "load")
    return [{ q: `كم فردًا تحمل ماكينة ${x}؟`, a: `بحساب 75 كجم للفرد تكفي حمولة ${x} نحو ${arPersons(Math.floor(n / 75))}. والرقم المعتمد هو المكتوب في رخصة المصعد وعلى لوحة الكابينة.` }];
  if (choice.kind === "diameter" && n >= 8)
    return [{ q: `ما أصغر قطر طارة لواير ${x}؟`, a: `${round((n * 40) / 10)} سم. تشترط المعايير (EN 81) ألا يقل قطر الطارة عن 40 ضعف قطر الحبل، لأن الطارة الأصغر تثني الأسلاك أكثر فتتعب وتنكسر مبكرًا.` }];
  if (choice.kind === "current" && shelf === "circuit-breakers" && WIRE_MM2[n])
    return [{ q: `قاطع ${x} يناسب سلك كم مم؟`, a: `القيمة الشائعة للنحاس داخل المواسير ${WIRE_MM2[n]}، وترتفع مقاسًا مع الخط الطويل أو الحرارة العالية أو تجميع أكثر من دائرة في ماسورة واحدة. القاعدة أن يتحمل السلك أكثر من تيار القاطع، ويراجعها مهندس الكهرباء.` }];
  if (choice.kind === "current" && shelf === "contactors" && AC3_KW[n])
    return [{ q: `كونتاكتور ${x} يشغّل محركًا كم كيلو وات؟`, a: `إذا كان ${x} هو تيار AC-3 المكتوب على الجسم فهو يناسب محركًا ثلاثي الفاز حتى نحو ${AC3_KW[n]} كيلو وات (${round(AC3_KW[n] / HP, 0)} حصان) على 380 فولت. وإذا كان تيار AC-1 فالقدرة أقل من ذلك.` }];
  if (choice.kind === "width")
    return [
      n >= 80
        ? { q: `هل يمر الكرسي المتحرك من باب ${x}؟`, a: `نعم في أغلب الكراسي: 80 سم هو أقل عرض صافٍ تطلبه اشتراطات الإتاحة (EN 81-70). تأكد أيضًا أن عمق الكابينة يكفي الكرسي ومرافقه.` }
        : { q: `هل يمر الكرسي المتحرك من باب ${x}؟`, a: `لا تعتمد عليه: أقل عرض صافٍ تطلبه اشتراطات الإتاحة (EN 81-70) هو 80 سم. إذا كان في المبنى من يحتاج كرسيًا متحركًا فاختر عرضًا أكبر من البداية، فتغيير الباب بعد ذلك يعني تكسير فتحة الحائط في كل دور.` },
    ];
  return [];
}

export interface PriceFacts {
  min: number | null;
  max: number | null;
  priced: number;
}
const egp = (n: number) => `${Math.round(n).toLocaleString("en-US")} ج.م`;

/** The questions of a choice's page: the price first, then what the numbers answer, then what is true of its kind. */
export function choiceQuestions(shelf: Shelf, choice: Choice, price: PriceFacts): ChoiceQuestion[] {
  const slug = shelf.shelf.slug;
  const words = SHELF_WORDS[slug];
  const phrase = choicePhrase(shelf.shelf, choice);
  const models = modelsOf(shelf, choice);
  const fill = (s: string) => s.replaceAll("{xf}", `${choice.ar}ة`).replaceAll("{x}", choice.ar);
  const written = words ? [...(words.questions[choice.slug] ?? []), ...((words.questions[choice.slug] && choice.kind !== "size" ? undefined : words.questions[choice.kind]) ?? [])] : [];
  const makers = choice.kind === "brand" ? [] : makersOf(models);
  return [
    {
      q: `كم سعر ${phrase} في مصر؟`,
      a:
        price.priced > 0 && price.min !== null && price.max !== null
          ? `الأسعار المعلنة الآن ${price.min === price.max ? egp(price.min) : `من ${egp(price.min)} إلى ${egp(price.max)}`}، وهي لـ ${countOf(slug, price.priced, choice.slug)} من ${choice.count}. باقي الموديلات تطلب سعرها من صفحتها ويصلك الرد من تجار موثّقين.`
          : `السعر يتغير مع الموديل والكمية وسعر العملة، ولذلك لا نكتب رقمًا قديمًا. افتح الموديل الذي يناسبك من الجدول واطلب سعره، أو أرسل طلبًا واحدًا وقارن عروض أكثر من تاجر.`,
    },
    ...(makers.length > 1 ? [{ q: `ما الماركات المتوفرة؟`, a: `في كتالوج مونترا الآن: ${makers.map((m) => `${m.name} (${m.count})`).join("، ")}. الرقم هو عدد الموديلات من كل ماركة.` }] : []),
    ...computedQuestions(slug, choice),
    ...written.map(({ q, a }) => ({ q: fill(q), a: fill(a) })),
  ];
}

/** The same choice on the shelves bought with this one, or the shelf itself; and the same maker elsewhere. */
export function goesWith(shelf: Shelf, choice: Choice, all: ShelfIndex[], names: Record<string, string>): { href: string; label: string }[] {
  const index = new Map(all.map((s) => [s.shelf, s.facets]));
  const other = (slug: string, wanted: Choice | undefined) =>
    wanted ? { href: choicePath(slug, wanted), label: choicePhrase({ slug, name: names[slug] ?? slug, nameAr: names[slug] ?? null }, wanted) } : names[slug] ? { href: categoryPath({ slug, id: slug }), label: names[slug] } : null;
  const near = (slug: string): Choice | undefined => {
    const there = index.get(slug) ?? [];
    if (choice.kind === "power" && choice.n !== undefined && ((shelf.shelf.slug === "geared-machines" && slug === "inverters-and-drives") || (shelf.shelf.slug === "inverters-and-drives" && slug === "geared-machines"))) {
      const kw = (c: Choice) => (c.n ?? 0) * (c.ar.includes("حصان") ? HP : 1);
      const powers = there.filter((c) => c.kind === "power");
      // An inverter may be larger than its motor, never smaller; the other way round, the nearest.
      const fit = slug === "inverters-and-drives" ? powers.filter((c) => kw(c) >= kw(choice) * 0.95) : powers;
      return fit.sort((a, b) => Math.abs(kw(a) - kw(choice)) - Math.abs(kw(b) - kw(choice)))[0];
    }
    return choice.kind === "power" || choice.kind === "current" ? undefined : there.find((c) => c.slug === choice.slug && c.kind === choice.kind);
  };
  const shelves = SHELF_WORDS[shelf.shelf.slug]?.goesWith ?? [];
  const sameMaker = choice.kind === "brand" ? all.filter((s) => s.shelf !== shelf.shelf.slug && !shelves.includes(s.shelf)).flatMap((s) => s.facets.filter((f) => f.slug === choice.slug && !f.brandPage).map((f) => other(s.shelf, f))) : [];
  const links = [...shelves.map((s) => other(s, near(s))), ...sameMaker].filter((l): l is { href: string; label: string } => !!l);
  return links.filter((l, i) => links.findIndex((x) => x.href === l.href) === i);
}
