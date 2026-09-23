import { ELEVATOR_FAULTS_KB, CATALOG_CATEGORIES } from './elevator-faults-kb';

describe('elevator faults KB', () => {
  it('includes the real catalog categories', () => {
    expect(CATALOG_CATEGORIES).toEqual(
      expect.arrayContaining(['محركات', 'أبواب', 'لوحات تحكم', 'كابلات', 'قضبان', 'معدات سلامة', 'إكسسوارات']),
    );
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
