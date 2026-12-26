import { readFileSync } from 'node:fs';
import { applyCatalogueByPart, catalogueByPartFile, statementsOf } from '../../prisma/catalogue-by-part';

/** The catalogue's division by the parts of the lift: one migration, also run after a seed (prisma/catalogue-by-part.ts). */
describe('the catalogue by part', () => {
  const sql = readFileSync(catalogueByPartFile(), 'utf8');
  const statements = statementsOf(sql);

  it('reads one statement at a time, without the comments', () => {
    expect(statementsOf("-- a\nUPDATE `x` SET `y` = 'a; b'\nWHERE 1;\n-- b; c\nSELECT 1;\n")).toEqual(["UPDATE `x` SET `y` = 'a; b'\nWHERE 1", 'SELECT 1']);
    expect(statements.length).toBeGreaterThan(40);
    for (const s of statements) expect(s).toMatch(/^(UPDATE|INSERT)\b/);
  });

  it('takes nothing away', () => {
    expect(sql.replace(/^--.*$/gm, '')).not.toMatch(/\b(DELETE|DROP|TRUNCATE|ALTER)\b/i);
  });

  it('leaves a line in the activity log for every product before it changes shelf', () => {
    const moves = statements.flatMap((s, i) => (s.startsWith('UPDATE `items`') ? [i] : []));
    expect(moves.length).toBeGreaterThan(10);
    const from = (s: string) => /`f`\.`slug` = '([a-z-]+)'/.exec(s)?.[1];
    const to = (s: string) => /`t`\.`slug` = '([a-z-]+)'/.exec(s)?.[1];
    const which = (s: string) => /WHERE [\s\S]*$/.exec(s)?.[0];
    for (const i of moves) {
      const [log, move] = [statements[i - 1], statements[i]];
      expect(log).toMatch(/^INSERT INTO `activity_logs`/);
      expect([from(log), to(log), which(log)]).toEqual([from(move), to(move), which(move)]);
    }
  });

  it('runs them all, in order', async () => {
    const ran: string[] = [];
    const rows = await applyCatalogueByPart({ $executeRawUnsafe: (async (s: string) => (ran.push(s), 1)) as never });
    expect(ran).toEqual(statements);
    expect(rows).toBe(statements.length);
  });
});
