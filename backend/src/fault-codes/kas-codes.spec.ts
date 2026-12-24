import { readFileSync } from 'fs';
import { join } from 'path';
import { MAINTENANCE_GUIDES } from '../chat/knowledge/maintenance-guides.generated';
import { FAULT_TOPICS, normalizeSegments } from './fault-codes.rules';

/** The 26 codes the library starts with (migration 20261224200500): what the poster shows, bar by bar. */
const SQL = readFileSync(join(__dirname, '../../prisma/migrations/20261224200500_kas_fault_codes/migration.sql'), 'utf8');
const rows = [...SQL.matchAll(/SELECT '(\d\d)'(?: AS `code`)?, '([^']+)'(?: AS `ar`)?, '([^']+)'(?: AS `en`)?, (NULL|'[A-G]+')(?: AS `seg`)?, (NULL|'[^']+')(?: AS `noteAr`)?, (NULL|'[^']+')(?: AS `noteEn`)?, '([A-Z]+)'(?: AS `topic`)?, '(\[[^']*\])'/g)].map(
  ([, code, ar, en, seg, noteAr, , topic, guides]) => ({ code, ar, en, seg: seg === 'NULL' ? null : seg.slice(1, -1), noteAr: noteAr === 'NULL' ? null : noteAr.slice(1, -1), topic, guides: JSON.parse(guides) as string[] }),
);

describe('KAS control card codes', () => {
  it('are 01 to 26, each with its meaning in both languages', () => {
    expect(rows.map((r) => r.code)).toEqual(Array.from({ length: 26 }, (_, i) => String(i + 1).padStart(2, '0')));
    expect(rows.every((r) => /\p{Script=Arabic}/u.test(r.ar) && /[a-z]/i.test(r.en))).toBe(true);
  });

  it('light a different shape each; only the open door shows no fixed shape', () => {
    const shapes = rows.filter((r) => r.seg).map((r) => r.seg!);
    expect(shapes.every((s) => normalizeSegments(s) === s)).toBe(true);
    expect(new Set(shapes).size).toBe(25);
    expect(rows.filter((r) => !r.seg).map((r) => [r.code, r.noteAr])).toEqual([['02', 'رقم الدور يظهر ويختفي']]);
  });

  it('point only at groups and guides that exist', () => {
    const slugs = new Set(MAINTENANCE_GUIDES.map((g) => g.slug));
    for (const r of rows) {
      expect(FAULT_TOPICS).toContain(r.topic);
      expect(r.guides.filter((g) => !slugs.has(g))).toEqual([]);
    }
  });
});
