import { randomUUID } from 'crypto';
import { Prisma, PrismaClient } from '@prisma/client';
import { CHAT, DELETE_WITH, PHONE, RELEASE_FROM } from '../../src/superadmin/footprint/refs';

/**
 * Inserts a row of ANY model, filling what it requires with plausible values
 * and creating the parents it needs: those of its foreign keys, and those of
 * the columns that name an account without one (superadmin/footprint/refs.ts).
 * Suites that must cover every table of that list use it, so a table added to
 * the list is exercised without anyone writing a fixture for it.
 */
const models = new Map(Prisma.dmmf.datamodel.models.map((m) => [m.name, m]));
const enums = new Map(Prisma.dmmf.datamodel.enums.map((e) => [e.name, e.values.map((v) => v.name)]));

let n = 0;
/** Unique within the run and short enough for the narrowest column (VarChar(8)). */
const uniq = () => `T${(++n).toString(36)}`.toUpperCase();

/** Columns whose content is checked somewhere, or too narrow for a random text. */
const FIXED: Record<string, unknown> = { countryCode: 'EG', currency: 'EGP', locale: 'ar', month: '2026-12', market: 'OPEN' };

export type Row = Record<string, any>;
export const delegate = (prisma: PrismaClient, model: string) => (prisma as any)[model[0].toLowerCase() + model.slice(1)];

export async function makeRow(prisma: PrismaClient, model: string, values: Row = {}): Promise<Row> {
  const m = models.get(model);
  if (!m) throw new Error(`Unknown model ${model}`);
  const data: Row = { ...values };

  for (const f of m.fields) {
    const from = f.relationFromFields ?? [];
    if (f.kind !== 'object' || from.length !== 1 || !f.isRequired || from[0] in data) continue;
    if (f.type === 'Country') data[from[0]] = 'EG';
    else data[from[0]] = (await makeRow(prisma, f.type)).id;
  }
  for (const f of m.fields) {
    if (f.kind === 'object' || f.isList || f.name in data || !f.isRequired || f.hasDefaultValue || f.isUpdatedAt) continue;
    const named = DELETE_WITH[model]?.[f.name] ?? RELEASE_FROM[model]?.[f.name];
    if (named && named !== PHONE && named !== CHAT) data[f.name] = (await makeRow(prisma, named)).id;
    else data[f.name] = f.name in FIXED && !f.isUnique ? FIXED[f.name] : valueOf(f.type, f.kind, f.name);
  }
  return delegate(prisma, model).create({ data });
}

function valueOf(type: string, kind: string, name: string): unknown {
  if (kind === 'enum') return enums.get(type)![0];
  switch (type) {
    case 'String':
      return /Id$/.test(name) ? randomUUID() : uniq();
    case 'Int':
    case 'Float':
    case 'Decimal':
    case 'BigInt':
      return 1;
    case 'Boolean':
      return false;
    case 'DateTime':
      return new Date();
    case 'Json':
      return [];
    default:
      throw new Error(`No value for ${name}: ${type}`);
  }
}
