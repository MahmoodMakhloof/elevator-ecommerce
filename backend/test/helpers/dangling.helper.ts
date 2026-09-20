import { PrismaClient } from '@prisma/client';

export interface DanglingReference {
  table: string;
  column: string;
  count: number;
}

const UUID_LIKE = /^[0-9a-zA-Z-]{1,64}$/;

/**
 * Scans EVERY string column of EVERY table for values matching `ids`.
 *
 * This is the test that actually proves a purge is correct. Asserting on the
 * tables we remembered to check would only prove we remembered them; the whole
 * risk of a 60-model cascade is the edge nobody thought about. So the sweep is
 * generic: it discovers the schema at runtime, and a column added next year is
 * covered without anyone updating this file.
 *
 * `purge_audits` is excluded by design — it records `targetId` precisely so a
 * deleted row leaves a trace, and that is not a dangling reference.
 */
export async function findDanglingReferences(
  prisma: PrismaClient,
  ids: string[],
  options: { excludeTables?: string[] } = {},
): Promise<DanglingReference[]> {
  const clean = ids.filter((id) => UUID_LIKE.test(id));
  if (clean.length !== ids.length) {
    throw new Error('findDanglingReferences: refusing to interpolate a non-identifier-shaped id');
  }
  if (clean.length === 0) return [];

  const excluded = new Set(['purge_audits', '_prisma_migrations', ...(options.excludeTables ?? [])]);

  const columns = await prisma.$queryRaw<Array<{ TABLE_NAME: string; COLUMN_NAME: string }>>`
    SELECT TABLE_NAME AS TABLE_NAME, COLUMN_NAME AS COLUMN_NAME
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND DATA_TYPE IN ('varchar', 'char', 'text')`;

  const list = clean.map((id) => `'${id}'`).join(',');
  const found: DanglingReference[] = [];

  for (const { TABLE_NAME, COLUMN_NAME } of columns) {
    if (excluded.has(TABLE_NAME)) continue;
    const rows = await prisma.$queryRawUnsafe<Array<{ c: bigint | number }>>(
      `SELECT COUNT(*) AS c FROM \`${TABLE_NAME}\` WHERE \`${COLUMN_NAME}\` IN (${list})`,
    );
    const count = Number(rows[0]?.c ?? 0);
    if (count > 0) {
      found.push({ table: TABLE_NAME, column: COLUMN_NAME, count });
    }
  }

  return found;
}

/** Renders findings into an assertion message that names every offending column. */
export function describeDangling(found: DanglingReference[]): string {
  return found.map((f) => `${f.table}.${f.column} (${f.count} row(s))`).join(', ');
}
