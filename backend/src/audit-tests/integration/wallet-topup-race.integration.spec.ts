import { PrismaClient } from "@prisma/client";
import { WalletService } from "../../wallet/wallet.service";
import { WalletTopupService } from "../../wallet/wallet-topup.service";

/**
 * Integration test for wallet top-up idempotency under real concurrency.
 *
 * Requires a running MySQL test database (see backend/.env.test and
 * docker-compose.test.yml). If the database is unreachable the suite is skipped.
 *
 * This test reproduces the scenario where two finance admins concurrently
 * confirm the same bank-transfer top-up. With the current FOR UPDATE lock the
 * second call should block, then fail with "Top-up already CONFIRMED" instead
 * of creating a duplicate wallet credit.
 */

const DATABASE_URL =
  process.env.DATABASE_URL ||
  "mysql://root:testroot@127.0.0.1:3307/montra_test_cov";

async function createPrisma(): Promise<PrismaClient | null> {
  const prisma = new PrismaClient({ datasources: { db: { url: DATABASE_URL } } });
  try {
    await prisma.$connect();
    await prisma.$queryRaw`SELECT 1`;
    return prisma;
  } catch {
    await prisma.$disconnect();
    return null;
  }
}

const maybeDescribe = process.env.RUN_INTEGRATION_TESTS ? describe : describe.skip;

maybeDescribe("WalletTopupService integration: confirmTopup race", () => {
  let prisma: PrismaClient;
  let wallet: WalletService;
  let topupService: WalletTopupService;
  let userId: string;
  let topupId: string;

  beforeAll(async () => {
    const client = await createPrisma();
    if (!client) {
      throw new Error(
        `Test DB unreachable at ${DATABASE_URL}. Start it with: npm run test:db:up`
      );
    }
    prisma = client;
    wallet = new WalletService(prisma as any);
    topupService = new WalletTopupService(prisma as any, wallet);
  });

  afterAll(async () => {
    await prisma?.$disconnect();
  });

  beforeEach(async () => {
    // Clean tables that this test touches.
    await prisma.walletTransaction.deleteMany({});
    await prisma.walletTopup.deleteMany({});
    await prisma.customerWallet.deleteMany({});
    await prisma.user.deleteMany({ where: { email: "wallet-race-test@montra.local" } });

    const user = await prisma.user.create({
      data: {
        email: "wallet-race-test@montra.local",
        password: "not-used",
        name: "Race Test",
        role: "CUSTOMER",
      },
    });
    userId = user.id;

    const { topup } = await topupService.createTopup(userId, {
      amount: 5000,
      method: "BANK_TRANSFER",
    });
    topupId = topup.id;
  });

  it("does not double-credit a top-up when confirmTopup is called concurrently", async () => {
    const adminA = "admin-a";
    const adminB = "admin-b";

    const results = await Promise.allSettled([
      topupService.confirmTopup(topupId, adminA),
      topupService.confirmTopup(topupId, adminB),
    ]);

    const successes = results.filter((r) => r.status === "fulfilled");
    const failures = results.filter((r) => r.status === "rejected");

    expect(successes).toHaveLength(1);
    expect(failures).toHaveLength(1);

    const walletRecord = await prisma.customerWallet.findUnique({
      where: { userId },
    });
    expect(walletRecord?.balance).toBe(5000);

    const txCount = await prisma.walletTransaction.count({
      where: { topupId },
    });
    expect(txCount).toBe(1);
  });
});
