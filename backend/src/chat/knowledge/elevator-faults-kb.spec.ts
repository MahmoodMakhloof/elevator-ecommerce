import { ELEVATOR_FAULTS_KB, CATALOG_CATEGORIES } from './elevator-faults-kb';
import { PART_CATEGORY_NAMES_AR } from './part-knowledge';

describe('elevator faults KB', () => {
  it('lists the nine catalog taxonomy roots', () => {
    expect([...CATALOG_CATEGORIES]).toEqual([
      'الأبواب',
      'الدلائل والهيكل',
      'الماكينات والجر',
      'أنظمة التحكم',
      'المكونات الكهربائية',
      'مكونات الأمان',
      'الكابلات والأسلاك',
      'الكبائن والتجهيزات',
      'المصاعد المنزلية',
    ]);
    expect([...CATALOG_CATEGORIES]).toEqual(Object.values(PART_CATEGORY_NAMES_AR));
  });

  // The KB is scope guidance only; diagnostic detail lives in the generated guide registry.
  it('states the scope as a non-empty Arabic string', () => {
    expect(typeof ELEVATOR_FAULTS_KB).toBe('string');
    expect(ELEVATOR_FAULTS_KB).toContain('أدلة الصيانة');
    expect(ELEVATOR_FAULTS_KB.length).toBeGreaterThan(200);
  });

  it('refuses to turn a single description into a failed part', () => {
    expect(ELEVATOR_FAULTS_KB).toContain('لا تستنتج قطعة تالفة من وصف واحد');
  });

  it('puts occupant safety ahead of recommending a product', () => {
    expect(ELEVATOR_FAULTS_KB).toContain('الاحتجاز');
    expect(ELEVATOR_FAULTS_KB).toContain('وليست ترشيح منتج');
  });
});
