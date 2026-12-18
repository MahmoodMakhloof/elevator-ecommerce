// Ported from mobile/packages/core/src/format.ts (localizeCity) so the portal shows the same Arabic names.

/** Common Latin city / governorate spellings the API may hold as free text, mapped for Arabic screens. */
const CITY_AR: Record<string, string> = {
  cairo: 'القاهرة', giza: 'الجيزة', alexandria: 'الإسكندرية', 'new cairo': 'القاهرة الجديدة', 'nasr city': 'مدينة نصر',
  maadi: 'المعادي', heliopolis: 'مصر الجديدة', '6th of october': 'السادس من أكتوبر', 'sheikh zayed': 'الشيخ زايد',
  '10th of ramadan': 'العاشر من رمضان', 'obour': 'العبور', shubra: 'شبرا', helwan: 'حلوان', mansoura: 'المنصورة',
  tanta: 'طنطا', zagazig: 'الزقازيق', ismailia: 'الإسماعيلية', suez: 'السويس', 'port said': 'بورسعيد', damietta: 'دمياط',
  fayoum: 'الفيوم', faiyum: 'الفيوم', 'beni suef': 'بني سويف', minya: 'المنيا', asyut: 'أسيوط', assiut: 'أسيوط', sohag: 'سوهاج',
  qena: 'قنا', luxor: 'الأقصر', aswan: 'أسوان', hurghada: 'الغردقة', 'sharm el sheikh': 'شرم الشيخ', damanhur: 'دمنهور',
  'kafr el sheikh': 'كفر الشيخ', benha: 'بنها', shibin: 'شبين الكوم', menoufia: 'المنوفية', gharbia: 'الغربية', dakahlia: 'الدقهلية',
  sharqia: 'الشرقية', qalyubia: 'القليوبية', beheira: 'البحيرة', riyadh: 'الرياض', jeddah: 'جدة', dubai: 'دبي', 'abu dhabi': 'أبوظبي',
  kuwait: 'الكويت', doha: 'الدوحة', amman: 'عمّان', baghdad: 'بغداد',
};

/**
 * A free-text city shown in the user's language: a known Latin spelling («Cairo») becomes «القاهرة» on Arabic
 * screens; anything unknown (or already Arabic, or an English screen) is returned unchanged. Never alters data.
 */
export function localizeCity(city: string | null | undefined, locale: "ar" | "en"): string {
  const raw = (city ?? '').trim();
  if (!raw || locale !== 'ar' || /[\u0600-\u06FF]/.test(raw)) return raw;
  return CITY_AR[raw.toLowerCase().replace(/[-_]+/g, ' ').replace(/\s+/g, ' ')] ?? raw;
}
