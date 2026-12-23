import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import * as XLSX from 'xlsx';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createCategory, createItem, createListing } from '../helpers/fixtures';

const P = '/api/v1';
const NIL = '00000000-0000-0000-0000-000000000000';

describe('Supplier Listings (e2e)', () => {
  let app: INestApplication;
  let traderA: TestActor;
  let traderB: TestActor;
  let customer: TestActor;
  let admin: TestActor;

  let categoryId: string;
  let item1Id: string; // listed by A (in beforeAll)
  let item2Id: string; // listed by B (in beforeAll)
  let item3Id: string; // unlisted
  let listingA1Id: string; // A's listing on item1
  let listingB2Id: string; // B's listing on item2

  beforeAll(async () => {
    app = await createTestApp();
    const prisma = getPrisma(app);
    await truncateAll(prisma);
    traderA = await createActor(app, 'TRADER');
    traderB = await createActor(app, 'TRADER');
    customer = await createActor(app, 'CUSTOMER');
    admin = await createActor(app, 'ADMIN');

    const cat = await createCategory(prisma);
    categoryId = cat.id;
    item1Id = (await createItem(prisma, { categoryId })).id;
    item2Id = (await createItem(prisma, { categoryId })).id;
    item3Id = (await createItem(prisma, { categoryId })).id;

    listingA1Id = (
      await createListing(prisma, {
        itemId: item1Id,
        supplierId: traderA.traderProfileId!,
        supplierPrice: 500,
        stock: 20,
      })
    ).id;
    listingB2Id = (
      await createListing(prisma, {
        itemId: item2Id,
        supplierId: traderB.traderProfileId!,
        supplierPrice: 700,
        stock: 7,
      })
    ).id;
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  // ---------------- Auth matrix (controller is TRADER-only) ----------------

  describe('auth matrix', () => {
    const routes: Array<[string, (r: any) => request.Test]> = [
      ['GET /supplier/listings', (r) => r.get(`${P}/supplier/listings`)],
      ['POST /supplier/listings', (r) => r.post(`${P}/supplier/listings`)],
      ['GET /supplier/listings/available-items', (r) => r.get(`${P}/supplier/listings/available-items`)],
      ['GET /supplier/listings/:id', (r) => r.get(`${P}/supplier/listings/${NIL}`)],
      ['PATCH /supplier/listings/:id', (r) => r.patch(`${P}/supplier/listings/${NIL}`)],
      ['DELETE /supplier/listings/:id', (r) => r.delete(`${P}/supplier/listings/${NIL}`)],
      ['GET /supplier/listings/export/excel', (r) => r.get(`${P}/supplier/listings/export/excel`)],
      ['POST /supplier/listings/upload/excel', (r) => r.post(`${P}/supplier/listings/upload/excel`)],
      ['POST /supplier/listings/bulk', (r) => r.post(`${P}/supplier/listings/bulk`).send({ rows: [] })],
    ];

    it.each(routes)('%s -> 401 without token', async (_n, mk) => {
      await mk(http()).expect(401);
    });

    it.each(routes)('%s -> 403 as CUSTOMER', async (_n, mk) => {
      await mk(http()).set(auth(customer)).expect(403);
    });

    it.each(routes)('%s -> 403 as ADMIN', async (_n, mk) => {
      await mk(http()).set(auth(admin)).expect(403);
    });
  });

  // ---------------- POST ----------------

  describe('POST /supplier/listings', () => {
    it('400: negative supplierPrice', async () => {
      await http()
        .post(`${P}/supplier/listings`)
        .set(auth(traderA))
        .send({ itemId: item3Id, supplierPrice: -10, stock: 5, leadTimeDays: 1 })
        .expect(400);
    });

    it('400: negative stock', async () => {
      await http()
        .post(`${P}/supplier/listings`)
        .set(auth(traderA))
        .send({ itemId: item3Id, supplierPrice: 100, stock: -5, leadTimeDays: 1 })
        .expect(400);
    });

    it('400: invalid status enum', async () => {
      await http()
        .post(`${P}/supplier/listings`)
        .set(auth(traderA))
        .send({ itemId: item3Id, supplierPrice: 100, stock: 5, leadTimeDays: 1, status: 'SOLD_OUT' })
        .expect(400);
    });

    it('404: nonexistent item', async () => {
      await http()
        .post(`${P}/supplier/listings`)
        .set(auth(traderA))
        .send({ itemId: NIL, supplierPrice: 100, stock: 5, leadTimeDays: 1 })
        .expect(404);
    });

    it('201: creates a listing bound to the caller profile; duplicate for same item -> 400', async () => {
      const res = await http()
        .post(`${P}/supplier/listings`)
        .set(auth(traderA))
        .send({ itemId: item3Id, supplierPrice: 250, stock: 3, leadTimeDays: 4 })
        .expect(201);

      expect(res.body).toEqual(
        expect.objectContaining({
          itemId: item3Id,
          supplierId: traderA.traderProfileId,
          supplierPrice: 250,
          stock: 3,
          leadTimeDays: 4,
          status: 'ACTIVE',
        }),
      );
      expect(res.body.item.category.id).toBe(categoryId);

      const dup = await http()
        .post(`${P}/supplier/listings`)
        .set(auth(traderA))
        .send({ itemId: item3Id, supplierPrice: 999, stock: 1, leadTimeDays: 1 })
        .expect(400);
      expect(dup.body.message).toMatch(/already exists/i);
    });
  });

  // ---------------- Reads ----------------

  describe('GET /supplier/listings', () => {
    it('200: trader sees ONLY their own listings', async () => {
      const res = await http().get(`${P}/supplier/listings`).set(auth(traderB)).expect(200);
      const ids = res.body.map((l: any) => l.id);
      expect(ids).toContain(listingB2Id);
      expect(ids).not.toContain(listingA1Id);
      for (const l of res.body) {
        expect(l.supplierId).toBe(traderB.traderProfileId);
      }
    });
  });

  describe('GET /supplier/listings/available-items', () => {
    it('200: only items the caller has not listed yet', async () => {
      const res = await http()
        .get(`${P}/supplier/listings/available-items`)
        .set(auth(traderB))
        .expect(200);
      const ids = res.body.map((i: any) => i.id);
      expect(ids).toContain(item1Id); // B never listed item1
      expect(ids).not.toContain(item2Id); // B already listed item2
    });

    it('200: compact answers with the names, brand and category only', async () => {
      const res = await http()
        .get(`${P}/supplier/listings/available-items?compact=true`)
        .set(auth(traderB))
        .expect(200);
      const row = res.body.find((i: any) => i.id === item1Id);
      expect(Object.keys(row).sort()).toEqual(['brand', 'category', 'id', 'name', 'nameAr']);
      expect(Object.keys(row.category).sort()).toEqual(['id', 'name', 'nameAr']);
      expect(res.body.map((i: any) => i.id)).not.toContain(item2Id); // still only what B has not listed
    });

    it('200: leaves out items hidden from the store', async () => {
      const hidden = await createItem(getPrisma(app), { categoryId });
      await getPrisma(app).item.update({ where: { id: hidden.id }, data: { isActive: false } });
      const res = await http()
        .get(`${P}/supplier/listings/available-items`)
        .set(auth(traderB))
        .expect(200);
      expect(res.body.map((i: any) => i.id)).not.toContain(hidden.id);
    });
  });

  describe('GET /supplier/listings/:id', () => {
    it('200: own listing', async () => {
      const res = await http()
        .get(`${P}/supplier/listings/${listingA1Id}`)
        .set(auth(traderA))
        .expect(200);
      expect(res.body.id).toBe(listingA1Id);
      expect(res.body.item.id).toBe(item1Id);
    });

    it('404: nonexistent id', async () => {
      await http().get(`${P}/supplier/listings/${NIL}`).set(auth(traderA)).expect(404);
    });

    it("403 IDOR: cannot read another trader's listing", async () => {
      await http().get(`${P}/supplier/listings/${listingB2Id}`).set(auth(traderA)).expect(403);
    });
  });

  // ---------------- PATCH ----------------

  describe('PATCH /supplier/listings/:id', () => {
    it("403 IDOR: cannot update another trader's listing; row unchanged", async () => {
      const prisma = getPrisma(app);
      const before = await prisma.supplierListing.findUnique({ where: { id: listingB2Id } });

      await http()
        .patch(`${P}/supplier/listings/${listingB2Id}`)
        .set(auth(traderA))
        .send({ supplierPrice: 1, stock: 0 })
        .expect(403);

      const after = await prisma.supplierListing.findUnique({ where: { id: listingB2Id } });
      expect(after).toEqual(before);
    });

    it('400: negative price rejected', async () => {
      await http()
        .patch(`${P}/supplier/listings/${listingA1Id}`)
        .set(auth(traderA))
        .send({ supplierPrice: -1 })
        .expect(400);
    });

    it('404: nonexistent listing', async () => {
      await http()
        .patch(`${P}/supplier/listings/${NIL}`)
        .set(auth(traderA))
        .send({ stock: 1 })
        .expect(404);
    });

    it('200: updates price/stock/status', async () => {
      const res = await http()
        .patch(`${P}/supplier/listings/${listingA1Id}`)
        .set(auth(traderA))
        .send({ supplierPrice: 550, stock: 18, status: 'INACTIVE' })
        .expect(200);
      expect(res.body).toEqual(
        expect.objectContaining({ supplierPrice: 550, stock: 18, status: 'INACTIVE' }),
      );
      // restore for later tests
      await http()
        .patch(`${P}/supplier/listings/${listingA1Id}`)
        .set(auth(traderA))
        .send({ status: 'ACTIVE' })
        .expect(200);
    });

    it('200: empty payload is a no-op returning the current listing', async () => {
      const prisma = getPrisma(app);
      const before = await prisma.supplierListing.findUnique({ where: { id: listingA1Id } });
      const res = await http()
        .patch(`${P}/supplier/listings/${listingA1Id}`)
        .set(auth(traderA))
        .send({})
        .expect(200);
      expect(res.body.id).toBe(listingA1Id);
      const after = await prisma.supplierListing.findUnique({ where: { id: listingA1Id } });
      expect(after!.updatedAt).toEqual(before!.updatedAt);
    });
  });

  // ---------------- DELETE ----------------

  describe('DELETE /supplier/listings/:id', () => {
    it("403 IDOR: cannot delete another trader's listing; row survives", async () => {
      await http().delete(`${P}/supplier/listings/${listingB2Id}`).set(auth(traderA)).expect(403);
      const still = await getPrisma(app).supplierListing.findUnique({
        where: { id: listingB2Id },
      });
      expect(still).not.toBeNull();
    });

    it('404: nonexistent listing', async () => {
      await http().delete(`${P}/supplier/listings/${NIL}`).set(auth(traderA)).expect(404);
    });

    it('200: deletes own listing', async () => {
      const prisma = getPrisma(app);
      const itemX = await createItem(prisma, { categoryId });
      const tmp = await createListing(prisma, {
        itemId: itemX.id,
        supplierId: traderA.traderProfileId!,
      });
      await http().delete(`${P}/supplier/listings/${tmp.id}`).set(auth(traderA)).expect(200);
      const gone = await prisma.supplierListing.findUnique({ where: { id: tmp.id } });
      expect(gone).toBeNull();
    });
  });

  // ---------------- Excel export / import ----------------

  describe('Excel export/import', () => {
    it('GET export/excel: 200 with an xlsx payload containing own listings only', async () => {
      const res = await http()
        .get(`${P}/supplier/listings/export/excel`)
        .set(auth(traderB))
        .buffer(true)
        .parse((r, cb) => {
          const chunks: Buffer[] = [];
          r.on('data', (c: Buffer) => chunks.push(c));
          r.on('end', () => cb(null, Buffer.concat(chunks)));
        })
        .expect(200);

      expect(res.headers['content-type']).toContain('spreadsheetml');
      const wb = XLSX.read(res.body as Buffer, { type: 'buffer' });
      const rows = XLSX.utils.sheet_to_json<any>(wb.Sheets[wb.SheetNames[0]]);
      const itemIds = rows.map((r) => r['Item ID']);
      expect(itemIds).toContain(item2Id);
      expect(itemIds).not.toContain(item1Id); // A's listing not exported for B
    });

    it('POST upload/excel: updates existing rows, creates new ones, reports bad item ids', async () => {
      const prisma = getPrisma(app);
      const newItem = await createItem(prisma, { categoryId });

      const sheetRows = [
        ['item_id', 'item_name', 'supplier_price', 'stock'],
        [item2Id, 'Existing', 720, 11], // update path (B already lists item2)
        [newItem.id, 'Brand New', 300, 4], // create path
        [NIL, 'Ghost', 100, 1], // error path
      ];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(sheetRows), 'Listings');
      const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;

      const res = await http()
        .post(`${P}/supplier/listings/upload/excel`)
        .set(auth(traderB))
        .attach('file', buf, 'listings.xlsx')
        .expect(201);

      expect(res.body.updated).toBe(1);
      expect(res.body.created).toBe(1);
      expect(res.body.errors).toHaveLength(1);
      expect(res.body.errors[0]).toContain(NIL);

      const updated = await prisma.supplierListing.findUnique({ where: { id: listingB2Id } });
      expect(Number(updated!.supplierPrice)).toBe(720);
      expect(updated!.stock).toBe(11);

      const created = await prisma.supplierListing.findUnique({
        where: {
          itemId_supplierId: { itemId: newItem.id, supplierId: traderB.traderProfileId! },
        },
      });
      expect(created).toEqual(
        expect.objectContaining({
          stock: 4,
          status: 'ACTIVE',
        }),
      );
      expect(Number(created!.supplierPrice)).toBe(300);
    });
    it('POST upload/excel: every bad row carries a stable error code (preview and commit)', async () => {
      const prisma = getPrisma(app);
      const fresh = await createItem(prisma, { categoryId });
      const sheetRows = [
        ['item_id', 'item_name', 'supplier_price', 'stock'],
        [fresh.id, 'Fresh', 150, 2],
        [fresh.id, 'Fresh twice', 160, 3],
        [NIL, 'Ghost', 100, 1],
        [fresh.id + 'x', 'Zero price', 0, 1],
        [fresh.id + 'y', 'Negative stock', 50, -4],
      ];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(sheetRows), 'Listings');
      const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;

      const preview = await http()
        .post(`${P}/supplier/listings/upload/excel?dryRun=true`)
        .set(auth(traderB))
        .attach('file', buf, 'listings.xlsx')
        .expect(201);
      expect(preview.body.rows.map((r: any) => r.errorCode ?? null)).toEqual([
        null,
        'DUPLICATE_ROW',
        'ITEM_NOT_FOUND',
        'PRICE_NOT_POSITIVE',
        'INVALID_STOCK',
      ]);
      expect(preview.body.summary.errors).toBe(4);

      const res = await http()
        .post(`${P}/supplier/listings/upload/excel`)
        .set(auth(traderB))
        .attach('file', buf, 'listings.xlsx')
        .expect(201);
      expect(res.body.created).toBe(1);
      expect(res.body.rowErrors.map((e: any) => [e.row, e.code])).toEqual([
        [2, 'DUPLICATE_ROW'],
        [3, 'ITEM_NOT_FOUND'],
        [4, 'PRICE_NOT_POSITIVE'],
        [5, 'INVALID_STOCK'],
      ]);
      expect(res.body.errors).toHaveLength(4);
      const listing = await prisma.supplierListing.findUnique({
        where: { itemId_supplierId: { itemId: fresh.id, supplierId: traderB.traderProfileId! } },
      });
      expect(Number(listing!.supplierPrice)).toBe(150);
    });
  });

  describe('quick edit (POST bulk)', () => {
    it('400: a malformed row', async () => {
      await http()
        .post(`${P}/supplier/listings/bulk?dryRun=true`)
        .set(auth(traderA))
        .send({ rows: [{ itemId: item3Id, supplierPrice: 'ten' }] })
        .expect(400);
    });

    it('previews without writing, then saves: new rows created, no-price rows skipped, own listings only', async () => {
      const prisma = getPrisma(app);
      const fresh = await createItem(prisma, { categoryId });
      const unpriced = await createItem(prisma, { categoryId });
      const before = await prisma.supplierListing.count({ where: { supplierId: traderA.traderProfileId! } });
      const rows = [
        { itemId: fresh.id, supplierPrice: 250, stock: null },
        { itemId: unpriced.id, supplierPrice: null, stock: 5 },
        { itemId: NIL, supplierPrice: 10, stock: 1 },
      ];

      const preview = await http()
        .post(`${P}/supplier/listings/bulk?dryRun=true`)
        .set(auth(traderA))
        .send({ rows })
        .expect(201);
      expect(preview.body.dryRun).toBe(true);
      expect(preview.body.summary.skipped).toBe(1);
      expect(preview.body.rows.map((r: any) => [r.item_id, r.change ?? r.errorCode])).toEqual([
        [fresh.id, 'NEW'],
        [NIL, 'ITEM_NOT_FOUND'],
      ]);
      expect(await prisma.supplierListing.count({ where: { supplierId: traderA.traderProfileId! } })).toBe(before);

      const saved = await http().post(`${P}/supplier/listings/bulk`).set(auth(traderA)).send({ rows }).expect(201);
      expect(saved.body).toEqual(expect.objectContaining({ created: 1, updated: 0, skipped: 1 }));
      expect(saved.body.rowErrors.map((e: any) => e.code)).toEqual(['ITEM_NOT_FOUND']);

      const listing = await prisma.supplierListing.findUnique({
        where: { itemId_supplierId: { itemId: fresh.id, supplierId: traderA.traderProfileId! } },
      });
      expect(listing).toEqual(expect.objectContaining({ stock: 0, status: 'ACTIVE' }));
      expect(Number(listing!.supplierPrice)).toBe(250);
      expect(
        await prisma.listingPriceHistory.findFirst({ where: { listingId: listing!.id, source: 'QUICK_EDIT' } }),
      ).not.toBeNull();
      // The row with stock but no price is not listed.
      expect(
        await prisma.supplierListing.findUnique({
          where: { itemId_supplierId: { itemId: unpriced.id, supplierId: traderA.traderProfileId! } },
        }),
      ).toBeNull();
    });
  });

  describe('all-products sheet', () => {
    const download = (actor: TestActor) =>
      http()
        .get(`${P}/supplier/listings/export/catalog`)
        .set(auth(actor))
        .buffer(true)
        .parse((r, cb) => {
          const chunks: Buffer[] = [];
          r.on('data', (c: Buffer) => chunks.push(c));
          r.on('end', () => cb(null, Buffer.concat(chunks)));
        });

    it('GET export/catalog: every active item, Arabic names, only own prices pre-filled, hidden items left out', async () => {
      const prisma = getPrisma(app);
      const arabic = await createItem(prisma, { categoryId, nameAr: 'كالون باب' });
      const hidden = await createItem(prisma, { categoryId, isActive: false });

      const res = await download(traderA).expect(200);
      expect(res.headers['content-type']).toContain('spreadsheetml');
      const wb = XLSX.read(res.body as Buffer, { type: 'buffer' });
      const rows = XLSX.utils.sheet_to_json<any[]>(wb.Sheets[wb.SheetNames[0]], { header: 1 });
      expect(rows[0]).toEqual(['كود الصنف (متغيرهوش)', 'اسم الصنف', 'السعر التجاري', 'المخزون']);
      const byId = new Map(rows.slice(1).map((r) => [r[0], r]));

      // A's own listing, as it stands now (earlier tests edit it)
      const own = await prisma.supplierListing.findUniqueOrThrow({ where: { id: listingA1Id } });
      expect(byId.get(item1Id)?.slice(2)).toEqual([Number(own.supplierPrice), own.stock]);
      expect(byId.get(item2Id)?.slice(2).filter((v) => v !== undefined && v !== '')).toEqual([]); // B's price never leaks to A
      expect(byId.get(arabic.id)?.[1]).toBe('كالون باب');
      expect(byId.has(hidden.id)).toBe(false);
    });

    it('403 for a customer', async () => {
      await http().get(`${P}/supplier/listings/export/catalog`).set(auth(customer)).expect(403);
    });

    it('uploading it back: blank prices skipped, untouched rows ignored, preview edits applied', async () => {
      const prisma = getPrisma(app);
      const trader = await createActor(app, 'TRADER');
      const [a, b, c, d] = await Promise.all(
        [1, 2, 3, 4].map(() => createItem(prisma, { categoryId })),
      );
      const kept = await createListing(prisma, {
        itemId: d.id,
        supplierId: trader.traderProfileId!,
        supplierPrice: 80,
        stock: 4,
      });

      const sheetRows = [
        ['كود الصنف (متغيرهوش)', 'اسم الصنف', 'السعر التجاري', 'المخزون'],
        [a.id, 'A', 100, 5], // row 1: new
        [b.id, 'B', '', ''], // row 2: not sold — skipped
        [c.id, 'C', 0, 1], // row 3: invalid in the file, fixed in the preview
        [d.id, 'D', 80, 4], // row 4: same as the listing — unchanged
      ];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(sheetRows), 'المنتجات');
      const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;

      const preview = await http()
        .post(`${P}/supplier/listings/upload/excel?dryRun=true`)
        .set(auth(trader))
        .attach('file', buf, 'catalog.xlsx')
        .expect(201);
      expect(preview.body.rows.map((r: any) => [r.row, r.errorCode ?? r.change])).toEqual([
        [1, 'NEW'],
        [3, 'PRICE_NOT_POSITIVE'],
      ]);
      expect(preview.body.summary).toMatchObject({ skipped: 1, unchanged: 1, errors: 1 });

      // The supplier unticks row 1 and fixes row 3's price in the preview.
      const res = await http()
        .post(`${P}/supplier/listings/upload/excel`)
        .set(auth(trader))
        .field('exclude', JSON.stringify([1]))
        .field('overrides', JSON.stringify({ 3: { supplierPrice: 45, stock: 2 } }))
        .attach('file', buf, 'catalog.xlsx')
        .expect(201);
      expect(res.body).toMatchObject({
        created: 1,
        updated: 0,
        excluded: 1,
        skipped: 1,
        unchanged: 1,
        errors: [],
      });

      const mine = await prisma.supplierListing.findMany({
        where: { supplierId: trader.traderProfileId! },
      });
      expect(mine.map((l) => [l.itemId, Number(l.supplierPrice), l.stock]).sort()).toEqual(
        [
          [c.id, 45, 2],
          [d.id, 80, 4],
        ].sort(),
      );
      expect(await prisma.listingPriceHistory.count({ where: { listingId: kept.id } })).toBe(0);
    });

    it('Arabic digits in price and stock are read as numbers; preview rows carry the item photo', async () => {
      const prisma = getPrisma(app);
      const trader = await createActor(app, 'TRADER');
      const item = await createItem(prisma, { categoryId, images: ['/uploads/x.jpg'] });
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.aoa_to_sheet([['id', 'name', 'price', 'stock'], [item.id, 'X', '١٬٢٥٠٫٥', '١٢']]),
        'S',
      );
      const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;

      const preview = await http()
        .post(`${P}/supplier/listings/upload/excel?dryRun=true`)
        .set(auth(trader))
        .attach('file', buf, 'x.xlsx')
        .expect(201);
      expect(preview.body.rows[0]).toMatchObject({
        supplier_price: 1250.5,
        stock: 12,
        images: ['/uploads/x.jpg'],
      });

      await http()
        .post(`${P}/supplier/listings/upload/excel`)
        .set(auth(trader))
        .attach('file', buf, 'x.xlsx')
        .expect(201);
      const listing = await prisma.supplierListing.findUniqueOrThrow({
        where: { itemId_supplierId: { itemId: item.id, supplierId: trader.traderProfileId! } },
      });
      expect([Number(listing.supplierPrice), listing.stock]).toEqual([1250.5, 12]);
    });

    it('400 for malformed preview edits — nothing is written', async () => {
      const prisma = getPrisma(app);
      const item = await createItem(prisma, { categoryId });
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.aoa_to_sheet([['id', 'name', 'price', 'stock'], [item.id, 'X', 10, 1]]),
        'S',
      );
      const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
      await http()
        .post(`${P}/supplier/listings/upload/excel`)
        .set(auth(traderA))
        .field('exclude', 'oops')
        .attach('file', buf, 'x.xlsx')
        .expect(400);
      expect(await prisma.supplierListing.count({ where: { itemId: item.id } })).toBe(0);
    });
  });

  // ---------------- PENDING_REVIEW hold, stock race, price > 0 ----------------

  describe('hold / race / price guards', () => {
    const newHeldListing = async () => {
      const prisma = getPrisma(app);
      const item = await createItem(prisma, { categoryId });
      return createListing(prisma, {
        itemId: item.id,
        supplierId: traderA.traderProfileId!,
        supplierPrice: 400,
        stock: 9,
        status: 'PENDING_REVIEW',
      });
    };

    it('400: supplier cannot release a PENDING_REVIEW listing via PATCH {status:"ACTIVE"}', async () => {
      const held = await newHeldListing();
      const res = await http()
        .patch(`${P}/supplier/listings/${held.id}`)
        .set(auth(traderA))
        .send({ status: 'ACTIVE' })
        .expect(400);
      expect(res.body.message).toMatch(/pending admin price review/i);
      const row = await getPrisma(app).supplierListing.findUnique({ where: { id: held.id } });
      expect(row!.status).toBe('PENDING_REVIEW');
    });

    it('200: supplier can still edit stock, lead time and price while held (stays PENDING_REVIEW)', async () => {
      const held = await newHeldListing();
      const res = await http()
        .patch(`${P}/supplier/listings/${held.id}`)
        .set(auth(traderA))
        .send({ stock: 3, leadTimeDays: 5, supplierPrice: 410 })
        .expect(200);
      expect(res.body.stock).toBe(3);
      expect(res.body.leadTimeDays).toBe(5);
      expect(Number(res.body.supplierPrice)).toBe(410);
      expect(res.body.status).toBe('PENDING_REVIEW');
      // price change re-ran the guard and was audited
      expect(res.body.priceGuard).toBeDefined();
      const history = await getPrisma(app).listingPriceHistory.count({ where: { listingId: held.id } });
      expect(history).toBe(1);
    });

    it('Excel import cannot release a held listing', async () => {
      const held = await newHeldListing();
      const sheetRows = [
        ['item_id', 'item_name', 'supplier_price', 'stock'],
        [held.itemId, 'Held', 400, 15],
      ];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(sheetRows), 'Listings');
      const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
      const res = await http()
        .post(`${P}/supplier/listings/upload/excel`)
        .set(auth(traderA))
        .attach('file', buf, 'listings.xlsx')
        .expect(201);
      expect(res.body.updated).toBe(1);
      const row = await getPrisma(app).supplierListing.findUnique({ where: { id: held.id } });
      expect(row!.status).toBe('PENDING_REVIEW');
      expect(row!.stock).toBe(15);
    });

    it('400: price must be > 0 on create, update and import', async () => {
      const prisma = getPrisma(app);
      const item = await createItem(prisma, { categoryId });
      await http()
        .post(`${P}/supplier/listings`)
        .set(auth(traderA))
        .send({ itemId: item.id, supplierPrice: 0, stock: 1, leadTimeDays: 1 })
        .expect(400);
      await http()
        .patch(`${P}/supplier/listings/${listingA1Id}`)
        .set(auth(traderA))
        .send({ supplierPrice: 0 })
        .expect(400);

      const sheetRows = [
        ['item_id', 'item_name', 'supplier_price', 'stock'],
        [item.id, 'Zero', 0, 1],
      ];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(sheetRows), 'Listings');
      const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
      const res = await http()
        .post(`${P}/supplier/listings/upload/excel`)
        .set(auth(traderA))
        .attach('file', buf, 'listings.xlsx')
        .expect(201);
      expect(res.body.created).toBe(0);
      expect(res.body.errors[0]).toMatch(/greater than 0/);
    });

    it('409: expectedStock that no longer matches the stored stock is rejected; matching one applies', async () => {
      const prisma = getPrisma(app);
      const item = await createItem(prisma, { categoryId });
      const listing = await createListing(prisma, {
        itemId: item.id,
        supplierId: traderA.traderProfileId!,
        stock: 10,
      });
      // someone else (e.g. an order) changed stock meanwhile
      await prisma.supplierListing.update({ where: { id: listing.id }, data: { stock: 8 } });

      await http()
        .patch(`${P}/supplier/listings/${listing.id}`)
        .set(auth(traderA))
        .send({ stock: 25, expectedStock: 10 })
        .expect(409);
      expect((await prisma.supplierListing.findUnique({ where: { id: listing.id } }))!.stock).toBe(8);

      const ok = await http()
        .patch(`${P}/supplier/listings/${listing.id}`)
        .set(auth(traderA))
        .send({ stock: 25, expectedStock: 8 })
        .expect(200);
      expect(ok.body.stock).toBe(25);
    });
  });
});
