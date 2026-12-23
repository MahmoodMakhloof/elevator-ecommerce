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

/** «أُرسل طلبك إلى 5 مقدّمي خدمة». */
export const arServiceProviders = (n: number) =>
  pluralAr(n, { one: "مقدّم خدمة واحد", two: "مقدّمَي خدمة", few: "مقدّمي خدمة", many: "مقدّم خدمة", other: "مقدّم خدمة" });

/** «طلبان على مونترا». */
export const arRequests = (n: number) =>
  pluralAr(n, { one: "طلب واحد", two: "طلبان", few: "طلبات", many: "طلبًا", other: "طلب" });

export const arRatings = (n: number) =>
  pluralAr(n, { one: "تقييم واحد", two: "تقييمان", few: "تقييمات", many: "تقييمًا", other: "تقييم" });

export const arMonths = (n: number) =>
  pluralAr(n, { one: "شهر واحد", two: "شهران", few: "أشهر", many: "شهرًا", other: "شهر" });

/** Unread notifications: «إشعاران جديدان». */
export const arNew = (n: number) =>
  pluralAr(n, { one: "إشعار جديد", two: "إشعاران جديدان", few: "إشعارات جديدة", many: "إشعارًا جديدًا", other: "إشعار جديد" });

export const arTraders = (n: number) =>
  pluralAr(n, { one: "تاجر واحد", two: "تاجران", few: "تجار", many: "تاجرًا", other: "تاجر" });

export const arElevators = (n: number) =>
  pluralAr(n, { one: "مصعد واحد", two: "مصعدان", few: "مصاعد", many: "مصعدًا", other: "مصعد" });

export const arVisits = (n: number) =>
  pluralAr(n, { one: "زيارة واحدة", two: "زيارتان", few: "زيارات", many: "زيارة", other: "زيارة" });

/** After «بعد»: «بعد نحو ساعتين». */
export const arHoursOf = (n: number) => pluralAr(n, { one: "ساعة", two: "ساعتين", few: "ساعات", many: "ساعة", other: "ساعة" });

export const arFloors = (n: number) =>
  pluralAr(n, { one: "دور واحد", two: "دوران", few: "أدوار", many: "دورًا", other: "دور" });
