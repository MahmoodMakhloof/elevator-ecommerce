/**
 * The counters and names a tender row says, in agreed Arabic («بندان»، «6 بنود»، «مصعدان»)
 * and by country name, never its code. Plain functions, no imports: the storefront and the
 * trader portal each carry a copy (scripts/sync-shared.mjs). The apps say the same through
 * their own plural catalogs.
 */
type Forms = [one: string, two: string, few: string, many: string, other: string];

const rules = new Intl.PluralRules("ar");

function ar(n: number, [one, two, few, many, other]: Forms): string {
  switch (rules.select(n)) {
    case "one":
      return one;
    case "two":
      return two;
    case "few":
      return `${n} ${few}`;
    case "many":
      return `${n} ${many}`;
    default:
      return `${n} ${other}`;
  }
}
const en = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export interface TenderCounts {
  lines: (n: number) => string;
  files: (n: number) => string;
  bids: (n: number) => string;
  companies: (n: number) => string;
  joined: (n: number) => string;
  floors: (n: number) => string;
  elevators: (n: number) => string;
  hoursLeft: (n: number) => string;
  daysLeft: (n: number) => string;
  /** The days of a countdown, said after «بعد» and before its clock: «يومين و» 02:10:05. */
  daysAnd: (n: number) => string;
  /** «5 عطاءات مختومة» before the opening. */
  sealed: (n: number) => string;
  /** What a tender holds: «بندان وملف واحد»; "" when it has neither. */
  contents: (lines: number, files: number) => string;
  /** The customer's tenders so far: «مناقصتان · رُسّيت واحدة»; what never happened is left out. */
  record: (r: { published: number; awarded: number; cancelled: number; awardRate?: number | null }) => string;
  /** «مصر» for "EG"; the code itself when the browser does not know it. */
  country: (code: string) => string;
  /** «ج.م» for "EGP". */
  currency: (code: string) => string;
}

export function tenderCounts(arabic: boolean): TenderCounts {
  const pick = (forms: Forms, one: string, many?: string) => (n: number) => (arabic ? ar(n, forms) : en(n, one, many));
  const lines = pick(["بند واحد", "بندان", "بنود", "بندًا", "بند"], "line");
  const files = pick(["ملف واحد", "ملفان", "ملفات", "ملفًا", "ملف"], "file");
  const tenders = pick(["مناقصة واحدة", "مناقصتان", "مناقصات", "مناقصة", "مناقصة"], "tender");
  return {
    lines,
    files,
    contents: (l, f) => [l ? lines(l) : "", f ? files(f) : ""].filter(Boolean).join(arabic ? " و" : " and "),
    record: ({ published, awarded, cancelled, awardRate }) => {
      if (!published) return arabic ? "أول مناقصة له" : "first tender";
      const parts = [tenders(published)];
      if (awarded) parts.push(arabic ? `رُسّيت ${awarded === 1 ? "واحدة" : awarded}` : `awarded ${awarded}`);
      if (cancelled) parts.push(arabic ? `أُلغيت ${cancelled === 1 ? "واحدة" : cancelled}` : `cancelled ${cancelled}`);
      if (awarded && awardRate != null) parts.push(arabic ? `نسبة الترسية ${awardRate}%` : `award rate ${awardRate}%`);
      return parts.join(" · ");
    },
    bids: (n) => (n === 0 ? (arabic ? "لا عروض بعد" : "No bids yet") : pick(["عرض واحد", "عرضان", "عروض", "عرضًا", "عرض"], "bid")(n)),
    companies: (n) => (n === 0 ? (arabic ? "لا شركات بعد" : "No companies yet") : pick(["شركة واحدة", "شركتان", "شركات", "شركة", "شركة"], "company", "companies")(n)),
    joined: (n) => {
      if (n === 0) return arabic ? "لم ينضم أحد بعد" : "Nobody joined yet";
      return arabic ? `انضم ${ar(n, ["مشارك واحد", "مشاركان", "مشاركين", "مشاركًا", "مشارك"])}` : `${en(n, "bidder")} joined`;
    },
    floors: pick(["طابق واحد", "طابقان", "طوابق", "طابقًا", "طابق"], "floor"),
    elevators: pick(["مصعد واحد", "مصعدان", "مصاعد", "مصعدًا", "مصعد"], "elevator"),
    hoursLeft: (n) => (arabic ? `متبقٍ ${ar(n, ["ساعة واحدة", "ساعتان", "ساعات", "ساعة", "ساعة"])}` : `${en(n, "hour")} left`),
    daysLeft: (n) => (arabic ? `متبقٍ ${ar(n, ["يوم واحد", "يومان", "أيام", "يومًا", "يوم"])}` : `${en(n, "day")} left`),
    daysAnd: (n) => (arabic ? `${ar(n, ["يوم", "يومين", "أيام", "يومًا", "يوم"])} و` : `${en(n, "day")} and`),
    sealed: (n) =>
      n === 0 ? (arabic ? "لا عطاءات بعد" : "No bids yet") : pick(["عطاء مختوم واحد", "عطاءان مختومان", "عطاءات مختومة", "عطاءً مختومًا", "عطاء مختوم"], "sealed bid")(n),
    country: (code) => {
      try {
        return new Intl.DisplayNames([arabic ? "ar" : "en"], { type: "region" }).of(code) ?? code;
      } catch {
        return code;
      }
    },
    currency: (code) => {
      if (!arabic) return code;
      const part = new Intl.NumberFormat("ar-EG-u-nu-latn", { style: "currency", currency: code }).formatToParts(0).find((p) => p.type === "currency")?.value;
      return (part ?? code).replace(/[\u200e\u200f\u061c]/g, "").replace(/\.$/, "");
    },
  };
}
