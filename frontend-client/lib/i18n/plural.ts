/**
 * Arabic number-noun agreement via Intl.PluralRules("ar"):
 * 1 → one, 2 → two, 3–10 → few (plural), 11–99 → many (singular accusative),
 * 100+ → other (singular). `one` and `two` are whole phrases («منتج واحد»,
 * «منتجان»); the rest are the noun the number precedes. Digits stay Latin.
 */
export interface ArPluralForms {
  one: string;
  two: string;
  few: string;
  many: string;
  other: string;
}

const rules = new Intl.PluralRules("ar");

export function pluralAr(n: number, f: ArPluralForms): string {
  switch (rules.select(n)) {
    case "one":
      return f.one;
    case "two":
      return f.two;
    case "few":
      return `${n} ${f.few}`;
    case "many":
      return `${n} ${f.many}`;
    default:
      return `${n} ${f.other}`;
  }
}

export const arProducts = (n: number) =>
  n === 0 ? "0 منتج" : pluralAr(n, { one: "منتج واحد", two: "منتجان", few: "منتجات", many: "منتجًا", other: "منتج" });

export const arPersons = (n: number) =>
  pluralAr(n, { one: "شخص واحد", two: "شخصان", few: "أشخاص", many: "شخصًا", other: "شخص" });

export const arOffers = (n: number) =>
  n === 0 ? "0 عرض" : pluralAr(n, { one: "عرض واحد", two: "عرضان", few: "عروض", many: "عرضًا", other: "عرض" });

export const arTraders = (n: number) =>
  pluralAr(n, { one: "تاجر واحد", two: "تاجران", few: "تجار", many: "تاجرًا", other: "تاجر" });
