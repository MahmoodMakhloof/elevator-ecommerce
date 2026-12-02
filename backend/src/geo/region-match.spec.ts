import { ARAB_COUNTRIES } from './countries.data';
import { aliasRows, buildRegionIndex, matchRegion, REGION_ALIASES, regionKey } from './region-match';

const regionsOf = (code: string) =>
  (ARAB_COUNTRIES.find((c) => c.code === code)?.regions ?? []).map(([nameAr, nameEn]) => ({
    id: `${code}:${nameEn}`,
    countryCode: code,
    nameAr,
    nameEn,
  }));

describe('governorate text → region', () => {
  const eg = buildRegionIndex(regionsOf('EG'));

  it('matches every name of the legacy Sections seed (English and Arabic)', () => {
    const seed: Array<[string, string]> = [
      ['Cairo', 'القاهرة'], ['Giza', 'الجيزة'], ['Alexandria', 'الإسكندرية'], ['Dakahlia', 'الدقهلية'],
      ['Red Sea', 'البحر الأحمر'], ['Beheira', 'البحيرة'], ['Fayoum', 'الفيوم'], ['Gharbia', 'الغربية'],
      ['Ismailia', 'الإسماعيلية'], ['Menofia', 'المنوفية'], ['Minya', 'المنيا'], ['Qalyubia', 'القليوبية'],
      ['New Valley', 'الوادي الجديد'], ['Suez', 'السويس'], ['Aswan', 'أسوان'], ['Asyut', 'أسيوط'],
      ['Beni Suef', 'بني سويف'], ['Port Said', 'بورسعيد'], ['Damietta', 'دمياط'], ['Sharkia', 'الشرقية'],
      ['South Sinai', 'جنوب سيناء'], ['Kafr El Sheikh', 'كفر الشيخ'], ['Matruh', 'مطروح'], ['Luxor', 'الأقصر'],
      ['Qena', 'قنا'], ['North Sinai', 'شمال سيناء'], ['Sohag', 'سوهاج'],
    ];
    for (const [en, ar] of seed) {
      const a = matchRegion(eg, en);
      expect(a).not.toBeNull();
      expect(matchRegion(eg, ar)).toBe(a);
    }
    expect(new Set(seed.map(([en]) => matchRegion(eg, en))).size).toBe(27);
  });

  it('ignores case, hamza/taa marbuta forms, articles, "governorate" and punctuation', () => {
    expect(matchRegion(eg, 'محافظة الفيوم')).toBe('EG:Faiyum');
    expect(matchRegion(eg, 'الاسكندريه')).toBe('EG:Alexandria');
    expect(matchRegion(eg, 'kafr el-sheikh')).toBe('EG:Kafr El Sheikh');
    expect(matchRegion(eg, 'Kafr Elsheikh')).toBe('EG:Kafr El Sheikh');
    expect(matchRegion(eg, 'El Menofia Governorate')).toBe('EG:Monufia');
    expect(matchRegion(eg, 'بور سعيد')).toBe('EG:Port Said');
    expect(matchRegion(eg, '  CAIRO ')).toBe('EG:Cairo');
  });

  it('leaves unknown or empty texts unmatched', () => {
    expect(matchRegion(eg, '6th of October')).toBeNull();
    expect(matchRegion(eg, '')).toBeNull();
    expect(matchRegion(eg, null)).toBeNull();
    expect(regionKey(undefined)).toBe('');
  });

  it('has no key collisions inside any country', () => {
    for (const c of ARAB_COUNTRIES) {
      const seen = new Map<string, string>();
      for (const r of regionsOf(c.code)) {
        for (const t of [r.nameEn, r.nameAr, ...(REGION_ALIASES[c.code]?.[r.nameEn] ?? [])]) {
          const k = regionKey(t);
          if (seen.has(k)) expect(seen.get(k)).toBe(r.id);
          seen.set(k, r.id);
        }
      }
    }
  });

  it('aliases point at real region names (the migration joins on them)', () => {
    const names = new Set(regionsOf('EG').map((r) => r.nameEn));
    for (const [cc, nameEn] of aliasRows()) {
      expect(cc).toBe('EG');
      expect(names.has(nameEn)).toBe(true);
    }
  });
});
