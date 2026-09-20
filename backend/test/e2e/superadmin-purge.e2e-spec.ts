import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { seedTraderSubtree, TraderSubtree } from '../helpers/purge.fixtures';
import { findDanglingReferences, describeDangling } from '../helpers/dangling.helper';

const P = '/api/v1';

describe('Superadmin purge — trader (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let superadmin: TestActor;
  let plainAdmin: TestActor;
  let subtree: TraderSubtree;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    superadmin = await createActor(app, 'ADMIN', { isSuperAdmin: true });
    plainAdmin = await createActor(app, 'ADMIN');
    subtree = await seedTraderSubtree(prisma);
  });

  afterAll(async () => {
    await app.close();
  });

  it('refuses an ordinary admin — the flag, not the role, is the gate', async () => {
    await request(app.getHttpServer())
      .post(`${P}/superadmin/purge/preview`)
      .set(auth(plainAdmin))
      .send({ kind: 'TRADER', id: subtree.traderId, mode: 'PURGE' })
      .expect(403);
  });

  it('previews the blast radius without deleting anything', async () => {
    const res = await request(app.getHttpServer())
      .post(`${P}/superadmin/purge/preview`)
      .set(auth(superadmin))
      .send({ kind: 'TRADER', id: subtree.traderId, mode: 'PURGE' })
      .expect(201);

    expect(res.body.counts.orders).toBe(1);
    expect(res.body.counts.commissionRecords).toBe(1);
    expect(res.body.counts.traderLedgers).toBe(1);

    // A preview must not be destructive.
    expect(await prisma.traderProfile.findUnique({ where: { id: subtree.traderId } })).not.toBeNull();
  });

  it('the dangling sweep has teeth — it finds the trader everywhere before the purge', async () => {
    const found = await findDanglingReferences(prisma, subtree.ownedIds);

    // If this is ever empty, the "no dangling reference" test below is vacuous.
    expect(found.length).toBeGreaterThan(5);
    expect(found.map((f) => f.table)).toEqual(
      expect.arrayContaining(['orders', 'invoices', 'commission_records', 'trader_ledgers']),
    );
  });

  it('refuses to execute while blocking conditions stand and force was not given', async () => {
    const trader = await prisma.traderProfile.findUniqueOrThrow({
      where: { id: subtree.traderId },
    });

    const res = await request(app.getHttpServer())
      .post(`${P}/superadmin/purge/execute`)
      .set(auth(superadmin))
      .send({
        kind: 'TRADER',
        id: subtree.traderId,
        mode: 'PURGE',
        confirmationText: trader.companyName,
      })
      .expect(409);

    // AllExceptionsFilter spreads a hand-written exception body's extras to the
    // top level, so the UI can read the blocker list without unwrapping.
    expect(res.body.blockers.map((b: any) => b.code)).toContain('RETURNS_PENDING');
    expect(res.body.blockers.every((b: any) => b.messageAr && b.messageEn)).toBe(true);
    expect(await prisma.traderProfile.findUnique({ where: { id: subtree.traderId } })).not.toBeNull();
  });

  it('rejects an execute whose confirmation text does not match the target label', async () => {
    await request(app.getHttpServer())
      .post(`${P}/superadmin/purge/execute`)
      .set(auth(superadmin))
      .send({
        kind: 'TRADER',
        id: subtree.traderId,
        mode: 'PURGE',
        force: true,
        confirmationText: 'definitely not the company name',
      })
      .expect(400);

    expect(await prisma.traderProfile.findUnique({ where: { id: subtree.traderId } })).not.toBeNull();
  });

  it('purges the trader leaving no dangling reference in ANY table', async () => {
    const trader = await prisma.traderProfile.findUniqueOrThrow({
      where: { id: subtree.traderId },
    });

    await request(app.getHttpServer())
      .post(`${P}/superadmin/purge/execute`)
      .set(auth(superadmin))
      .send({
        kind: 'TRADER',
        id: subtree.traderId,
        mode: 'PURGE',
        force: true,
        confirmationText: trader.companyName,
      })
      .expect(201);

    const dangling = await findDanglingReferences(prisma, subtree.ownedIds);
    expect(
      dangling.length === 0 ? '' : `dangling references remain: ${describeDangling(dangling)}`,
    ).toBe('');
  });

  it("leaves another installer's project intact, with the trader reference nulled", async () => {
    const project = await prisma.project.findUnique({ where: { id: subtree.foreignProjectId } });

    expect(project).not.toBeNull();
    expect(project!.assignedTraderId).toBeNull();
    expect(
      await prisma.user.findUnique({ where: { id: subtree.foreignInstallerId } }),
    ).not.toBeNull();
  });

  it('records an audit row that outlives the purged trader', async () => {
    const audit = await prisma.purgeAudit.findFirst({
      where: { targetKind: 'TRADER', targetId: subtree.traderId },
    });

    expect(audit).not.toBeNull();
    expect(audit!.mode).toBe('PURGE');
    expect(audit!.forced).toBe(true);
    expect(audit!.performedByEmail).toBe(superadmin.email);
    expect(audit!.snapshot).not.toBeNull();
  });
});

describe('Superadmin purge — trader ANONYMIZE (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let superadmin: TestActor;
  let subtree: TraderSubtree;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    superadmin = await createActor(app, 'ADMIN', { isSuperAdmin: true });
    subtree = await seedTraderSubtree(prisma);
  });

  afterAll(async () => {
    await app.close();
  });

  it('scrubs the identity but leaves every financial row attached and unchanged', async () => {
    const trader = await prisma.traderProfile.findUniqueOrThrow({
      where: { id: subtree.traderId },
    });
    const commissionBefore = await prisma.commissionRecord.findUniqueOrThrow({
      where: { id: subtree.commissionRecordId },
    });

    await request(app.getHttpServer())
      .post(`${P}/superadmin/purge/execute`)
      .set(auth(superadmin))
      .send({
        kind: 'TRADER',
        id: subtree.traderId,
        mode: 'ANONYMIZE',
        force: true,
        confirmationText: trader.companyName,
      })
      .expect(201);

    const after = await prisma.traderProfile.findUnique({ where: { id: subtree.traderId } });
    expect(after).not.toBeNull();
    expect(after!.companyName).toContain('حساب محذوف');
    expect(after!.anonymizedAt).not.toBeNull();
    expect(after!.isActive).toBe(false);
    expect(after!.taxId).toBeNull();

    // The whole point of this mode: the money survives.
    const commissionAfter = await prisma.commissionRecord.findUnique({
      where: { id: subtree.commissionRecordId },
    });
    expect(commissionAfter).not.toBeNull();
    expect(commissionAfter!.margin.toString()).toBe(commissionBefore.margin.toString());
    expect(await prisma.traderLedger.findUnique({ where: { id: subtree.traderLedgerId } })).not.toBeNull();
    expect(await prisma.invoice.findUnique({ where: { id: subtree.invoiceId } })).not.toBeNull();
    expect(await prisma.order.findUnique({ where: { id: subtree.orderId } })).not.toBeNull();
  });

  it('kills the login: the email is released, the account deactivated, and live tokens revoked', async () => {
    const user = await prisma.user.findUniqueOrThrow({ where: { id: subtree.traderUserId } });

    expect(user.email).toBe(`deleted-${subtree.traderUserId}@montralift.invalid`);
    expect(user.isActive).toBe(false);
    expect(user.anonymizedAt).not.toBeNull();
    // Without this bump, a JWT already in circulation stays valid until expiry.
    expect(user.tokenVersion).toBe(1);
  });

  it('stores no archive for an anonymize, because nothing was deleted', async () => {
    const audit = await prisma.purgeAudit.findFirstOrThrow({
      where: { targetKind: 'TRADER', targetId: subtree.traderId, mode: 'ANONYMIZE' },
    });

    expect(audit.snapshot).toBeNull();
  });
});
