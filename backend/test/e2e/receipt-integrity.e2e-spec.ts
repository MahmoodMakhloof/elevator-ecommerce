import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { existsSync, writeFileSync, mkdirSync } from 'fs';
import { join } from 'path';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { uploadReceipt, PNG_BYTES } from '../helpers/receipt.helper';
import { WalletTopupService } from '../../src/wallet/wallet-topup.service';
import { UploadedAssetService, RECEIPT_DIR } from '../../src/upload/uploaded-asset.service';

const P = '/api/v1';

/**
 * Wallet top-up receipts against a real MySQL: who may attach a receipt, the
 * one-receipt-one-top-up rule under concurrency, and a receipt submission
 * that loses a race with finance (confirm/reject) or the customer's cancel.
 *
 * The races are made deterministic by running the competing operation to
 * completion between submitReceipt's read and its write (the service's own
 * loadOwnedTopup step), which is the interleaving that used to overwrite a
 * CONFIRMED/REJECTED/CANCELLED top-up back to RECEIPT_SUBMITTED.
 */
describe('Receipt integrity (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let customer: TestActor;
  let other: TestActor;
  let finance: TestActor;
  let topups: WalletTopupService;

  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    customer = await createActor(app, 'CUSTOMER');
    other = await createActor(app, 'CUSTOMER');
    finance = await createActor(app, 'FINANCE');
    topups = app.get(WalletTopupService);
  });

  afterAll(async () => {
    await app.close();
  });

  const newTopup = async (actor: TestActor = customer, amount = 1000) =>
    (await http().post(`${P}/wallet/topups`).set(auth(actor)).send({ amount, method: 'BANK_TRANSFER' }).expect(201)).body
      .topup;
  const submit = (topupId: string, url: string, actor: TestActor = customer) =>
    http().post(`${P}/wallet/topups/${topupId}/receipt`).set(auth(actor)).send({ proofImageUrl: url });

  /** Runs `between` after submitReceipt has read the top-up, before it writes. */
  const interleave = (between: () => Promise<unknown>) => {
    const original = (topups as any).loadOwnedTopup.bind(topups);
    jest.spyOn(topups as any, 'loadOwnedTopup').mockImplementationOnce(async (...args: unknown[]) => {
      const stale = await original(...args);
      await between();
      return stale;
    });
  };

  afterEach(() => jest.restoreAllMocks());

  // ─────────────────────────── ownership / origin (A3) ───────────────────────────

  describe('who may attach a receipt', () => {
    it('the uploader can attach their own receipt; the stored URL is rebuilt server-side', async () => {
      const topup = await newTopup();
      const url = await uploadReceipt(app, customer);
      const res = await submit(topup.id, url).expect(201);
      expect(res.body.status).toBe('RECEIPT_SUBMITTED');
      const filename = url.slice(url.lastIndexOf('/') + 1);
      expect(res.body.proofImageUrl).toMatch(new RegExp(`/api/v1/files/receipts/${filename}$`));
      expect(res.body.proofImageUrl).not.toContain('//api');
      const asset = await prisma.uploadedAsset.findUnique({ where: { filename } });
      expect(asset).toMatchObject({ uploaderId: customer.id, exclusiveTo: `WalletTopup:${topup.id}` });
      expect(asset!.attachedAt).toBeInstanceOf(Date);
    });

    it("another customer's uploaded receipt cannot be attached", async () => {
      const theirs = await uploadReceipt(app, other);
      const topup = await newTopup();
      const res = await submit(topup.id, theirs).expect(400);
      expect(JSON.stringify(res.body)).toMatch(/Receipt not found/);
      expect((await prisma.walletTopup.findUnique({ where: { id: topup.id } }))!.status).toBe('PENDING');
    });

    it('an external host with our path shape is rejected', async () => {
      const mine = await uploadReceipt(app, customer);
      const path = new URL(mine).pathname;
      const topup = await newTopup();
      await submit(topup.id, `https://evil.example${path}`).expect(400);
    });

    it('a well-formed name nobody uploaded is rejected', async () => {
      const topup = await newTopup();
      await submit(topup.id, '/api/v1/files/receipts/1700000000000-abcdef123456.png').expect(400);
    });

    it('the uploader can read their receipt back; another customer gets 404; finance can read it', async () => {
      const url = await uploadReceipt(app, customer);
      const path = new URL(url).pathname;
      await http().get(path).set(auth(customer)).expect(200);
      await http().get(path).set(auth(other)).expect(404);
      await http().get(path).set(auth(finance)).expect(200);
    });

    it("attaching a stranger's file name to one's own record does not open it up", async () => {
      // The old attack: learn a receipt name, attach it to your own record,
      // then read it through that association.
      const victims = await uploadReceipt(app, other);
      const topup = await newTopup();
      await submit(topup.id, victims).expect(400);
      // Even a record that references it directly (e.g. written before this
      // fix) grants nothing for a tracked file.
      await prisma.walletTopup.update({ where: { id: topup.id }, data: { proofImageUrl: victims } });
      await http().get(new URL(victims).pathname).set(auth(customer)).expect(404);
    });

    it('a legacy receipt (no asset row) stays readable by the owner of the record only', async () => {
      const filename = `${Date.now()}-0123456789ab.png`;
      mkdirSync(RECEIPT_DIR(), { recursive: true });
      writeFileSync(join(RECEIPT_DIR(), filename), PNG_BYTES);
      const topup = await newTopup();
      await prisma.walletTopup.update({
        where: { id: topup.id },
        data: { proofImageUrl: `https://api.montralift.com/api/v1/files/receipts/${filename}`, status: 'RECEIPT_SUBMITTED' },
      });
      await http().get(`${P}/files/receipts/${filename}`).set(auth(customer)).expect(200);
      await http().get(`${P}/files/receipts/${filename}`).set(auth(other)).expect(404);
      // ...and cannot be attached to a new record by anyone (no asset row).
      const another = await newTopup(other);
      await submit(another.id, `/api/v1/files/receipts/${filename}`, other).expect(400);
    });
  });

  // ─────────────────────────── one receipt, one top-up (A2) ───────────────────────────

  it('two top-ups racing for the same receipt: exactly one gets it (database-enforced)', async () => {
    const url = await uploadReceipt(app, customer);
    const [a, b] = [await newTopup(), await newTopup()];
    const results = await Promise.all([submit(a.id, url), submit(b.id, url)]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    const holders = await prisma.walletTopup.findMany({ where: { id: { in: [a.id, b.id] }, status: 'RECEIPT_SUBMITTED' } });
    expect(holders).toHaveLength(1);
  });

  it('a receipt once used for a top-up cannot be moved to another one later', async () => {
    const url = await uploadReceipt(app, customer);
    const a = await newTopup();
    await submit(a.id, url).expect(201);
    // Replace it on A with a new receipt; the first stays bound to A.
    await submit(a.id, await uploadReceipt(app, customer)).expect(201);
    const b = await newTopup();
    await submit(b.id, url).expect(409);
  });

  // ─────────────────────────── stale submit vs finance / cancel (A1) ───────────────────────────

  const submittedTopup = async () => {
    const topup = await newTopup();
    await submit(topup.id, await uploadReceipt(app, customer)).expect(201);
    return topup;
  };

  it('submitReceipt that read before confirmTopup committed cannot reopen the CONFIRMED top-up', async () => {
    const topup = await submittedTopup();
    const before = await prisma.walletTopup.findUniqueOrThrow({ where: { id: topup.id } });
    const second = await uploadReceipt(app, customer);
    interleave(() => topups.confirmTopup(topup.id, finance.id));

    await expect(topups.submitReceipt(customer.id, topup.id, { proofImageUrl: second })).rejects.toMatchObject({ status: 409 });

    const after = await prisma.walletTopup.findUniqueOrThrow({ where: { id: topup.id } });
    expect(after.status).toBe('CONFIRMED');
    expect(after.proofImageUrl).toBe(before.proofImageUrl); // the receipt finance confirmed
    expect(after.reviewedById).toBe(finance.id);
    expect(await prisma.walletTransaction.count({ where: { topupId: topup.id } })).toBe(1);
    // The second receipt was not consumed by the failed submission.
    const secondAsset = await prisma.uploadedAsset.findUniqueOrThrow({ where: { filename: second.slice(second.lastIndexOf('/') + 1) } });
    expect(secondAsset.exclusiveTo).toBeNull();
  });

  it('submitReceipt racing cancelTopup leaves the top-up CANCELLED', async () => {
    const topup = await newTopup();
    const url = await uploadReceipt(app, customer);
    interleave(() => topups.cancelTopup(customer.id, topup.id));
    await expect(topups.submitReceipt(customer.id, topup.id, { proofImageUrl: url })).rejects.toMatchObject({ status: 409 });
    expect((await prisma.walletTopup.findUniqueOrThrow({ where: { id: topup.id } })).status).toBe('CANCELLED');
  });

  it('submitReceipt racing rejectTopup keeps the rejection and its reason', async () => {
    const topup = await submittedTopup();
    interleave(() => topups.rejectTopup(topup.id, finance.id, 'amount never arrived'));
    await expect(
      topups.submitReceipt(customer.id, topup.id, { proofImageUrl: await uploadReceipt(app, customer) }),
    ).rejects.toMatchObject({ status: 409 });
    const after = await prisma.walletTopup.findUniqueOrThrow({ where: { id: topup.id } });
    expect(after).toMatchObject({ status: 'REJECTED', rejectionReason: 'amount never arrived', reviewedById: finance.id });
  });

  it('after a confirmed top-up the ledger and the cached balance agree', async () => {
    const res = await http().get(`${P}/admin/wallet/${customer.id}`).set(auth(finance)).expect(200);
    expect(res.body.reconcile.consistent).toBe(true);
  });

  // ─────────────────────────── quota and orphan cleanup (E3) ───────────────────────────

  describe('upload quota and orphan receipts', () => {
    const OLD = { ...process.env };
    afterEach(() => {
      process.env = { ...OLD };
    });

    it('refuses uploads once the unattached-receipt cap is reached', async () => {
      const heavy = await createActor(app, 'CUSTOMER');
      process.env.UPLOAD_MAX_UNATTACHED_RECEIPTS = '2';
      await uploadReceipt(app, heavy);
      await uploadReceipt(app, heavy);
      const res = await http()
        .post(`${P}/upload/receipt`)
        .set(auth(heavy))
        .attach('file', PNG_BYTES, { filename: 'r.png', contentType: 'image/png' })
        .expect(400);
      expect(JSON.stringify(res.body)).toMatch(/Too many receipts/);
    });

    it('refuses uploads past the per-user storage quota', async () => {
      const heavy = await createActor(app, 'CUSTOMER');
      process.env.UPLOAD_USER_QUOTA_BYTES = String(PNG_BYTES.length * 2);
      await uploadReceipt(app, heavy);
      await uploadReceipt(app, heavy);
      await http()
        .post(`${P}/upload/receipt`)
        .set(auth(heavy))
        .attach('file', PNG_BYTES, { filename: 'r.png', contentType: 'image/png' })
        .expect(400);
    });

    it('the sweep removes old unattached receipts and keeps attached or referenced ones', async () => {
      const sweeper = app.get(UploadedAssetService);
      const orphan = await uploadReceipt(app, customer);
      const attached = await uploadReceipt(app, customer);
      await submit((await newTopup()).id, attached).expect(201);
      const referenced = await uploadReceipt(app, customer);
      // Referenced by a record without going through markAttached.
      await prisma.walletTopup.update({
        where: { id: (await newTopup()).id },
        data: { proofImageUrl: referenced },
      });
      const name = (u: string) => u.slice(u.lastIndexOf('/') + 1);
      const old = new Date(Date.now() - 40 * 86_400_000);
      await prisma.uploadedAsset.updateMany({
        where: { filename: { in: [name(orphan), name(attached), name(referenced)] } },
        data: { createdAt: old },
      });

      const result = await sweeper.sweepOrphanReceipts();
      expect(result.removed).toBeGreaterThanOrEqual(1);

      expect(existsSync(join(RECEIPT_DIR(), name(orphan)))).toBe(false);
      expect((await prisma.uploadedAsset.findUniqueOrThrow({ where: { filename: name(orphan) } })).deletedAt).toBeInstanceOf(Date);
      expect(existsSync(join(RECEIPT_DIR(), name(attached)))).toBe(true);
      expect(existsSync(join(RECEIPT_DIR(), name(referenced)))).toBe(true);
      expect((await prisma.uploadedAsset.findUniqueOrThrow({ where: { filename: name(referenced) } })).attachedAt).toBeInstanceOf(Date);
      // A swept receipt is gone for its uploader too.
      await http().get(new URL(orphan).pathname).set(auth(customer)).expect(404);
    });
  });
});
