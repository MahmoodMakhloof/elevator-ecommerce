/**
 * Nouns that follow a number in the messages, by the language's own grammar: a message writes
 * «{count#offer}» and gets «عرض واحد», «عرضان», «3 عروض», «12 عرضًا» or «100 عرض».
 *
 * `{n}` is the number. Arabic has a second set (…Of) for after a preposition or «لمدة», where the
 * dual ends in «ين»: «لمدة شهرين», «بعد ساعتين».
 */
export type NounForms = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };

/** One, two, 3–10, 11–99, and the hundreds. */
const forms = (one: string, two: string, few: string, many: string, other: string): NounForms => ({
  one,
  two,
  few: `{n} ${few}`,
  many: `{n} ${many}`,
  other: `{n} ${other}`,
});

const ar = {
  price: forms('سعر واحد', 'سعران', 'أسعار', 'سعرًا', 'سعر'),
  offer: forms('عرض واحد', 'عرضان', 'عروض', 'عرضًا', 'عرض'),
  newOffer: forms('عرض جديد', 'عرضان جديدان', 'عروض جديدة', 'عرضًا جديدًا', 'عرض جديد'),
  bid: forms('عرض واحد', 'عرضان', 'عروض', 'عرضًا', 'عرض'),
  line: forms('بند واحد', 'بندان', 'بنود', 'بندًا', 'بند'),
  part: forms('قطعة واحدة', 'قطعتان', 'قطع', 'قطعة', 'قطعة'),
  request: forms('طلب واحد', 'طلبان', 'طلبات', 'طلبًا', 'طلب'),
  trader: forms('تاجر واحد', 'تاجران', 'تجار', 'تاجرًا', 'تاجر'),
  moreTraderOf: forms('تاجر إضافي', 'تاجرين إضافيين', 'تجار إضافيين', 'تاجرًا إضافيًا', 'تاجر إضافي'),
  elevator: forms('مصعد واحد', 'مصعدان', 'مصاعد', 'مصعدًا', 'مصعد'),
  visit: forms('زيارة واحدة', 'زيارتان', 'زيارات', 'زيارة', 'زيارة'),
  minute: forms('دقيقة واحدة', 'دقيقتان', 'دقائق', 'دقيقة', 'دقيقة'),
  hourOf: forms('ساعة', 'ساعتين', 'ساعات', 'ساعة', 'ساعة'),
  day: forms('يوم واحد', 'يومان', 'أيام', 'يومًا', 'يوم'),
  dayOf: forms('يوم واحد', 'يومين', 'أيام', 'يومًا', 'يوم'),
  monthOf: forms('شهر واحد', 'شهرين', 'أشهر', 'شهرًا', 'شهر'),
  /** After a verb: «فعّلنا لك شهرًا واحدًا». */
  monthFor: forms('شهرًا واحدًا', 'شهرين', 'أشهر', 'شهرًا', 'شهر'),
} satisfies Record<string, NounForms>;

const noun = (one: string, many = `${one}s`): NounForms => ({ one: `1 ${one}`, other: `{n} ${many}` });

const en: Record<keyof typeof ar, NounForms> = {
  price: noun('price'),
  offer: noun('offer'),
  newOffer: noun('new offer'),
  bid: noun('bid'),
  line: noun('item'),
  part: noun('part'),
  request: noun('request'),
  trader: noun('trader'),
  moreTraderOf: noun('more trader'),
  elevator: noun('elevator'),
  visit: noun('visit'),
  minute: noun('minute'),
  hourOf: noun('hour'),
  day: noun('day'),
  dayOf: noun('day'),
  monthOf: noun('month'),
  monthFor: noun('month'),
};

export const NOUNS: Record<string, Record<string, NounForms>> = { ar, en };
