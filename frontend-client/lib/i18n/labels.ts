import type { Locale } from './translations';

/**
 * Arabic names for Egyptian cities/governorates returned by the API
 * (seed data stores them in English). Unmapped values pass through as-is.
 */
const CITY_NAMES_AR: Record<string, string> = {
  Cairo: 'القاهرة',
  Giza: 'الجيزة',
  Alexandria: 'الإسكندرية',
  Luxor: 'الأقصر',
  Mansoura: 'المنصورة',
  Dakahlia: 'الدقهلية',
  Aswan: 'أسوان',
  'Port Said': 'بورسعيد',
  Suez: 'السويس',
  Ismailia: 'الإسماعيلية',
  Tanta: 'طنطا',
  Gharbia: 'الغربية',
  Sharqia: 'الشرقية',
  Zagazig: 'الزقازيق',
  Qalyubia: 'القليوبية',
  Fayoum: 'الفيوم',
  'Beni Suef': 'بني سويف',
  Minya: 'المنيا',
  Asyut: 'أسيوط',
  Sohag: 'سوهاج',
  Qena: 'قنا',
  'Red Sea': 'البحر الأحمر',
  Matrouh: 'مطروح',
  Helwan: 'حلوان',
  'New Cairo': 'القاهرة الجديدة',
  '6th of October': 'السادس من أكتوبر',
};

export function localizeCity(name: string | null | undefined, locale: Locale): string {
  if (!name) return '';
  if (locale !== 'ar') return name;
  return CITY_NAMES_AR[name.trim()] ?? name;
}

/**
 * Arabic labels for known item-attribute values (e.g. cabin lighting modes).
 * Unmapped values pass through as-is.
 */
const ATTRIBUTE_VALUES_AR: Record<string, string> = {
  Warm: 'دافئة',
  Cool: 'باردة',
  RGB: 'ملونة RGB',
};

export function localizeAttributeValue(value: string | null | undefined, locale: Locale): string {
  if (!value) return '';
  if (locale !== 'ar') return value;
  return ATTRIBUTE_VALUES_AR[value.trim()] ?? value;
}
