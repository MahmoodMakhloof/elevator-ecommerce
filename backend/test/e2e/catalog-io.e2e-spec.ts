import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import * as XLSX from 'xlsx';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createCategory, createSubCategory, createItem } from '../helpers/fixtures';
import { CATALOG_COLUMNS } from '../../src/items/catalog-io.service';

const P = '/api/v1';

/** Collects a binary response body so supertest hands back a real Buffer. */
const collectBuffer = (res: any, callback: (err: Error | null, body: any) => void) => {
  const chunks: Buffer[] = [];
  res.on('data', (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
  res.on('end', () => callback(null, Buffer.concat(chunks)));
};

/** Builds an .xlsx with the catalog header row and the given records. */
const buildSheet = (rows: Array<Record<string, any>>): Buffer => {
  const filled = rows.map((row) => {
    const complete: Record<string, any> = {};
    for (const column of CATALOG_COLUMNS) {
      complete[column] = row[column] ?? '';
    }
    return complete;
  });
  const worksheet = XLSX.utils.json_to_sheet(filled, {
    header: [...CATALOG_COLUMNS],
  });
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Items');
  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
};

describe('Catalog import/export (e2e)', () => {
  let app: INestApplication;
  let admin: TestActor;
  let trader: TestActor;
  let mainSlug: string;
  let subASlug: string;
  let subAId: string;

  beforeAll(async () => {
    app = await createTestApp();
    const prisma = getPrisma(app);
    await truncateAll(prisma);
    admin = await createActor(app, 'ADMIN');
    trader = await createActor(app, 'TRADER');

    const main = await createCategory(prisma, { name: 'IO Main', slug: 'io-main' });
    mainSlug = main.slug;
    const subA = await createSubCategory(prisma, main.id, {
      name: 'IO Sub A',
      slug: 'io-sub-a',
    });
    subAId = subA.id;
    subASlug = subA.slug;

    await createItem(prisma, {
      name: 'Alpha Machine',
      nameAr: 'ماكينة ألفا',
      slug: 'alpha-machine',
      brand: 'Ziehl',
      categoryId: subAId,
      minStock: 4,
      images: ['https://cdn/a.jpg', 'https://cdn/b.jpg'],
      specifications: { power: '5kW' },
    });
    await createItem(prisma, {
      name: 'Beta Machine',
      slug: 'beta-machine',
      categoryId: subAId,
      isActive: false,
    });
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  const exportSheet = async (query = '') =>
    http()
      .get(`${P}/items/export${query}`)
      .set(auth(admin))
      .expect(200)
      .buffer()
      .parse(collectBuffer);

  const readRows = (buffer: Buffer): any[] => {
    const workbook = XLSX.read(buffer, { type: 'buffer' });
    return XLSX.utils.sheet_to_json(workbook.Sheets.Items, { defval: '' });
  };

  // ---------------------------------------------------------------- auth

  describe('auth', () => {
    it('GET /items/export -> 401 without a token', async () => {
      await http().get(`${P}/items/export`).expect(401);
    });

    it('GET /items/export -> 403 as TRADER', async () => {
      await http().get(`${P}/items/export`).set(auth(trader)).expect(403);
    });

    it('POST /items/import -> 403 as TRADER', async () => {
      await http()
        .post(`${P}/items/import`)
        .set(auth(trader))
        .attach('file', buildSheet([]), 'empty.xlsx')
        .expect(403);
    });
  });

  // ---------------------------------------------------------------- export

  describe('export', () => {
    it('returns an xlsx with the catalog columns', async () => {
      const res = await exportSheet();
      expect(res.headers['content-type']).toMatch(/spreadsheetml/);

      const rows = readRows(res.body);
      expect(rows.map((r) => r.name).sort()).toEqual([
        'Alpha Machine',
        'Beta Machine',
      ]);
      expect(Object.keys(rows[0])).toEqual(expect.arrayContaining([...CATALOG_COLUMNS]));
    });

    it('includes disabled products — the admin exports what it manages', async () => {
      const rows = readRows((await exportSheet()).body);
      expect(rows.find((r) => r.name === 'Beta Machine').isActive).toBe('FALSE');
    });

    it('honours the filter', async () => {
      const rows = readRows((await exportSheet('?search=Alpha')).body);
      expect(rows.map((r) => r.name)).toEqual(['Alpha Machine']);
    });

    it('an explicit id selection wins over the filter', async () => {
      const prisma = getPrisma(app);
      const beta = await prisma.item.findFirst({ where: { name: 'Beta Machine' } });
      const rows = readRows((await exportSheet(`?search=Alpha&ids=${beta!.id}`)).body);
      expect(rows.map((r) => r.name)).toEqual(['Beta Machine']);
    });
  });

  // ---------------------------------------------------------------- import

  describe('import', () => {
    it('dryRun reports what would happen and writes nothing', async () => {
      const prisma = getPrisma(app);
      const before = await prisma.item.count();

      const res = await http()
        .post(`${P}/items/import`)
        .set(auth(admin))
        .attach('file', buildSheet([{ name: 'Dry Run Product', categorySlug: subASlug }]), 'new.xlsx')
        .field('dryRun', 'true')
        .expect(201);

      expect(res.body.dryRun).toBe(true);
      expect(res.body.created).toBe(1);
      expect(res.body.errors).toBe(0);
      expect(await prisma.item.count()).toBe(before);
    });

    it('creates a product, generating its slug and logging the activity', async () => {
      const prisma = getPrisma(app);

      const res = await http()
        .post(`${P}/items/import`)
        .set(auth(admin))
        .attach(
          'file',
          buildSheet([
            {
              name: 'Imported Encoder',
              nameAr: 'إنكودر مستورد',
              categorySlug: subASlug,
              brand: 'Montanari',
              isActive: 'FALSE',
              minStock: 7,
              images: 'https://cdn/x.jpg, https://cdn/y.jpg',
              specifications: '{"ppr":1024}',
            },
          ]),
          'create.xlsx',
        )
        .field('dryRun', 'false')
        .expect(201);

      expect(res.body.created).toBe(1);
      expect(res.body.errors).toBe(0);

      const created = await prisma.item.findFirst({
        where: { name: 'Imported Encoder' },
      });
      expect(created).not.toBeNull();
      expect(created!.brand).toBe('Montanari');
      expect(created!.minStock).toBe(7);
      // The string "FALSE" must disable it, not read as truthy.
      expect(created!.isActive).toBe(false);
      expect(created!.images).toEqual(['https://cdn/x.jpg', 'https://cdn/y.jpg']);
      expect(created!.specifications).toEqual({ ppr: 1024 });
      // Routed through ItemsService, so it gets an Arabic SEO slug like any
      // hand-created product.
      expect(created!.slug).toBeTruthy();

      const log = await prisma.activityLog.findFirst({
        where: { entityId: created!.id, type: 'ITEM_CREATED' },
      });
      expect(log).not.toBeNull();
    });

    it('updates by id', async () => {
      const prisma = getPrisma(app);
      const alpha = await prisma.item.findFirst({ where: { name: 'Alpha Machine' } });

      const res = await http()
        .post(`${P}/items/import`)
        .set(auth(admin))
        .attach(
          'file',
          buildSheet([
            { id: alpha!.id, name: 'Alpha Machine', categorySlug: subASlug, brand: 'Rewritten' },
          ]),
          'update.xlsx',
        )
        .field('dryRun', 'false')
        .expect(201);

      expect(res.body.updated).toBe(1);
      expect(res.body.created).toBe(0);

      const after = await prisma.item.findUnique({ where: { id: alpha!.id } });
      expect(after!.brand).toBe('Rewritten');
      // The slug column is exported for reference but never written back.
      expect(after!.slug).toBe(alpha!.slug);
    });

    it('applies valid rows and reports invalid ones, per row', async () => {
      const prisma = getPrisma(app);
      const before = await prisma.item.count();

      const res = await http()
        .post(`${P}/items/import`)
        .set(auth(admin))
        .attach(
          'file',
          buildSheet([
            { name: 'Good Product', categorySlug: subASlug },
            { name: '', categorySlug: subASlug },
            { name: 'Bad Category', categorySlug: mainSlug },
            { name: 'Ghost Update', id: 'no-such-id', categorySlug: subASlug },
            { name: 'Bad Specs', categorySlug: subASlug, specifications: '{not json' },
          ]),
          'mixed.xlsx',
        )
        .field('dryRun', 'false')
        .expect(201);

      expect(res.body.created).toBe(1);
      expect(res.body.errors).toBe(4);

      const byRow = (row: number) => res.body.rows.find((r: any) => r.row === row);
      expect(byRow(3).error).toMatch(/name is required/i);
      expect(byRow(4).error).toMatch(/sub-category/i);
      expect(byRow(5).error).toMatch(/no product with id/i);
      expect(byRow(6).error).toMatch(/not valid JSON/i);

      // One bad cell must not block the good rows.
      expect(await prisma.item.count()).toBe(before + 1);
    });

    it('rejects a file that is not a spreadsheet', async () => {
      await http()
        .post(`${P}/items/import`)
        .set(auth(admin))
        .attach('file', Buffer.from('this is not a workbook'), 'notes.txt')
        .field('dryRun', 'true')
        .expect(400);
    });

    it('400 when no file is attached', async () => {
      await http()
        .post(`${P}/items/import`)
        .set(auth(admin))
        .field('dryRun', 'true')
        .expect(400);
    });
  });

  // ------------------------------------------------------------ round trip

  describe('legacy products on a main category', () => {
    let legacyId: string;

    beforeAll(async () => {
      const prisma = getPrisma(app);
      // The shape the scraped catalog still carries: a product attached
      // directly to a main category, which the sub-category rule forbids for
      // new writes.
      const legacy = await createItem(prisma, {
        name: 'Legacy Orphan Product',
        slug: 'legacy-orphan-product',
        categoryId: (await prisma.category.findFirst({
          where: { slug: mainSlug },
        }))!.id,
      });
      legacyId = legacy.id;
    });

    it('can be edited without re-categorizing it first', async () => {
      // Round-tripping such a product echoes its current (main) category back.
      // That is not a change, so it must not be rejected — otherwise every
      // export/re-import would fail on data the admin has not touched.
      const res = await http()
        .post(`${P}/items/import`)
        .set(auth(admin))
        .attach(
          'file',
          buildSheet([
            {
              id: legacyId,
              name: 'Legacy Orphan Product',
              categorySlug: mainSlug,
              brand: 'Edited Anyway',
            },
          ]),
          'legacy.xlsx',
        )
        .field('dryRun', 'false')
        .expect(201);

      expect(res.body.errors).toBe(0);
      expect(res.body.updated).toBe(1);

      const prisma = getPrisma(app);
      const after = await prisma.item.findUnique({ where: { id: legacyId } });
      expect(after!.brand).toBe('Edited Anyway');
    });

    it('still refuses to MOVE a product onto a main category', async () => {
      const prisma = getPrisma(app);
      const onASub = await prisma.item.findFirst({
        where: { name: 'Alpha Machine' },
      });

      const res = await http()
        .post(`${P}/items/import`)
        .set(auth(admin))
        .attach(
          'file',
          buildSheet([
            { id: onASub!.id, name: 'Alpha Machine', categorySlug: mainSlug },
          ]),
          'move.xlsx',
        )
        .field('dryRun', 'true')
        .expect(201);

      expect(res.body.errors).toBe(1);
      expect(res.body.rows[0].error).toMatch(/sub-category/i);
    });
  });

  describe('round trip', () => {
    it('export then re-import unchanged modifies nothing', async () => {
      const prisma = getPrisma(app);
      const strip = (rows: any[]) =>
        rows.map(({ updatedAt, ...rest }) => rest).sort((a, b) => a.id.localeCompare(b.id));

      const before = strip(await prisma.item.findMany());
      const exported = await exportSheet();

      const res = await http()
        .post(`${P}/items/import`)
        .set(auth(admin))
        .attach('file', exported.body, 'items.xlsx')
        .field('dryRun', 'false')
        .expect(201);

      expect(res.body.created).toBe(0);
      expect(res.body.errors).toBe(0);
      expect(res.body.updated).toBe(before.length);

      const after = strip(await prisma.item.findMany());
      expect(after).toEqual(before);
    });
  });
});
