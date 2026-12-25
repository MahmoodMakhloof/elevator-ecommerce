import { readFileSync, readdirSync, existsSync } from 'fs';
import { join } from 'path';
import { MAINTENANCE_GUIDES } from '../chat/knowledge/maintenance-guides.generated';
import { FAULT_TOPICS, LIMITS, codeToSlug, normalizeCode, normalizeSegments, toSlug, validateFaultCode } from './fault-codes.rules';

/** The cards the library is filled from (backend/fault-cards): every rule of docs/FAULT_CODES.md, for the next model too. */
const DIR = join(__dirname, '../../fault-cards');
interface Card {
  migration: string;
  brand: { slug: string; name: string; nameAr: string };
  model: { slug: string; name: string; nameAr: string };
  codes: Array<{ code: string; topic: string; ar: string; en: string; segments?: string; noteAr?: string; noteEn?: string; guides: string[]; categories: string[]; causes: string[]; steps: string[]; source: string }>;
}
const cards = readdirSync(DIR).map((f) => ({ f, card: JSON.parse(readFileSync(join(DIR, f), 'utf8')) as Card }));
const guides = new Set(MAINTENANCE_GUIDES.map((g) => g.slug));

describe.each(cards)('$f', ({ card }) => {
  it('has clean names and its migration', () => {
    expect(toSlug(card.brand.slug)).toBe(card.brand.slug);
    expect(toSlug(card.model.slug)).toBe(card.model.slug);
    expect(existsSync(join(__dirname, '../../prisma/migrations', card.migration, 'migration.sql'))).toBe(true);
  });

  it('passes the rules of the admin form, code by code', () => {
    const slugs = card.codes.map((c) => codeToSlug(c.code));
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const c of card.codes) {
      expect([c.code, validateFaultCode({ code: c.code, meaningAr: c.ar, meaningEn: c.en, segments: c.segments, topic: c.topic, sourceType: 'MANUFACTURER_MANUAL', sourceNote: c.source })]).toEqual([c.code, []]);
      expect(normalizeCode(c.code)).toBe(c.code);
      expect(FAULT_TOPICS).toContain(c.topic);
      expect(c.guides.length).toBeLessThanOrEqual(LIMITS.guides);
      expect([c.code, c.guides.filter((g) => !guides.has(g))]).toEqual([c.code, []]);
      expect(c.steps.length).toBeGreaterThan(0);
      for (const l of [...c.causes, ...c.steps]) expect(l.length).toBeLessThanOrEqual(LIMITS.listItem);
      expect((c.noteAr ?? '').length).toBeLessThanOrEqual(LIMITS.displayNote);
    }
  });

  it('lights a different shape for each code that has one', () => {
    const shapes = card.codes.flatMap((c) => (c.segments ? [c.segments] : []));
    expect(shapes.every((s) => normalizeSegments(s) === s)).toBe(true);
    expect(new Set(shapes).size).toBe(shapes.length);
  });

  it('never tells anyone to bridge a safety contact', () => {
    // «ابحث عن كوبري وارفعه» is the opposite of making one.
    for (const c of card.codes) for (const s of c.steps) expect(s).not.toMatch(/(^|\s)(اعمل|ركّب|ضع|وصّل) كوبري|اقفل (دائرة|كونتاكت) الأمان/);
  });
});

