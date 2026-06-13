import { ELEVATOR_FAULTS_KB, CATALOG_CATEGORIES } from './elevator-faults-kb';

describe('elevator faults KB', () => {
  it('includes the real catalog categories', () => {
    expect(CATALOG_CATEGORIES).toEqual(
      expect.arrayContaining(['محركات', 'أبواب', 'لوحات تحكم', 'كابلات', 'قضبان', 'معدات سلامة', 'إكسسوارات']),
    );
  });

  it('maps fault phrasings to categories as a non-empty Arabic string', () => {
    expect(typeof ELEVATOR_FAULTS_KB).toBe('string');
    expect(ELEVATOR_FAULTS_KB).toContain('صوت عالي');
    expect(ELEVATOR_FAULTS_KB).toContain('الباب');
    expect(ELEVATOR_FAULTS_KB.length).toBeGreaterThan(200);
  });
});
