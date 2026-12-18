import { readFileSync } from 'fs';
import { join } from 'path';
import {
  KEEP_MODELS,
  RAW_SQL_TABLES,
  SCOPED_MODELS,
  WIPE_MODELS,
  checkClassification,
  deleteOrder,
  dispositionOf,
  parseDbTarget,
  parseSchemaModels,
  scopeWhere,
} from '../prisma/reset-prelaunch';

const schema = readFileSync(join(__dirname, '..', 'prisma', 'schema.prisma'), 'utf8');
const graph = parseSchemaModels(schema);
const names = graph.map((m) => m.name);

describe('reset-prelaunch classification', () => {
  it('parses the schema', () => {
    expect(names.length).toBeGreaterThan(150);
    expect(names).toContain('User');
  });

  it('every model is in exactly one of KEEP / WIPE / SCOPED', () => {
    const { missing, duplicated, unknown } = checkClassification(names);
    expect({ missing, duplicated, unknown }).toEqual({ missing: [], duplicated: [], unknown: [] });
  });

  it('every @@ignore model is wiped with SQL under its @@map table name', () => {
    // Prisma.dmmf (used at runtime) omits @@ignore models, so they need RAW_SQL_TABLES.
    const ignored: Record<string, string> = {};
    for (const m of schema.matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)) {
      if (!/^\s*@@ignore\b/m.test(m[2])) continue;
      const map = /@@map\("([^"]+)"\)/.exec(m[2]);
      ignored[m[1]] = map ? map[1] : m[1];
    }
    expect(Object.keys(ignored).length).toBeGreaterThan(0);
    expect(RAW_SQL_TABLES).toEqual(ignored);
    for (const m of Object.keys(ignored)) expect(dispositionOf(m)).toEqual(['WIPE']);
  });

  it('flags a model that is in no list', () => {
    expect(checkClassification([...names, 'BrandNewModel']).missing).toEqual(['BrandNewModel']);
  });

  it('flags a model listed twice', () => {
    expect(dispositionOf('Item')).toEqual(['KEEP']);
    const saved = WIPE_MODELS.Item;
    WIPE_MODELS.Item = 'oops';
    try {
      expect(checkClassification(names).duplicated).toContain('Item');
    } finally {
      if (saved === undefined) delete WIPE_MODELS.Item;
    }
  });

  it('keeps the things the platform needs', () => {
    for (const m of ['Item', 'Category', 'Brand', 'SystemSetting', 'Region', 'Banner', 'BlogPost', 'IntegrationClient', 'CabinOption']) {
      expect(KEEP_MODELS[m]).toBeDefined();
    }
    for (const m of ['Order', 'Invoice', 'CustomerWallet', 'AnalyticsEvent', 'ChatMessage', 'Tender', 'FoundingSlot']) {
      expect(WIPE_MODELS[m]).toBeDefined();
    }
    for (const m of ['User', 'TraderProfile', 'SupplierListing']) expect(SCOPED_MODELS[m]).toBeDefined();
  });
});

describe('reset-prelaunch delete order', () => {
  const wipe = names.filter((n) => dispositionOf(n)[0] !== 'KEEP');
  const order = deleteOrder(graph, wipe);

  it('has no FK cycle and covers every wiped model once', () => {
    expect(order).toHaveLength(wipe.length);
    expect(new Set(order).size).toBe(wipe.length);
  });

  it('deletes children before the parents they reference', () => {
    const pos = new Map(order.map((n, i) => [n, i]));
    for (const m of graph) {
      if (!pos.has(m.name)) continue;
      for (const fk of m.fks) {
        if (fk.onDelete === 'SetNull' || fk.to === m.name || !pos.has(fk.to)) continue;
        expect(pos.get(m.name)!).toBeLessThan(pos.get(fk.to)!);
      }
    }
  });

  it('detects a cycle', () => {
    const g = [
      { name: 'A', fks: [{ relField: 'b', fields: ['bId'], to: 'B', optional: false, onDelete: 'Restrict' as const }] },
      { name: 'B', fks: [{ relField: 'a', fields: ['aId'], to: 'A', optional: false, onDelete: 'Restrict' as const }] },
    ];
    expect(() => deleteOrder(g, ['A', 'B'])).toThrow(/cycle/);
  });
});

describe('reset-prelaunch scoping', () => {
  const ctx = { keepUserIds: ['u1'], keepProfileIds: ['p1'] };

  it('has a scope for every SCOPED model', () => {
    for (const m of Object.keys(SCOPED_MODELS)) expect(() => scopeWhere(graph, m, ctx)).not.toThrow();
  });

  it('derives the owner filter from the FK to TraderProfile', () => {
    expect(scopeWhere(graph, 'SupplierListing', ctx)).toEqual({ OR: [{ supplierId: { notIn: ['p1'] } }] });
  });

  it('wipes users that are not kept', () => {
    expect(scopeWhere(graph, 'User', ctx)).toEqual({ id: { notIn: ['u1'] } });
  });
});

describe('parseDbTarget', () => {
  it('extracts host and database name', () => {
    expect(parseDbTarget('mysql://u:p@mysql:3306/elevator_prod')).toEqual({ host: 'mysql:3306', name: 'elevator_prod' });
    expect(parseDbTarget(undefined)).toBeNull();
    expect(parseDbTarget('not a url')).toBeNull();
  });
});
