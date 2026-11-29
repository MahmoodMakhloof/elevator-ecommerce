import { PrismaClient } from "@prisma/client";
import { mkdirSync, writeFileSync, rmSync } from "fs";
import { join } from "path";
import { randomBytes } from "crypto";
import { WalletService } from "../../wallet/wallet.service";
import { WalletTopupService } from "../../wallet/wallet-topup.service";
import { UploadedAssetService, RECEIPT_DIR } from "../../upload/uploaded-asset.service";
import { StorageService } from "../../storage/storage.service";
import { receiptPathFor } from "../../upload/files-receipt-url";
import { assertDisposableTestDatabase } from "../../../test/helpers/test-db-guard";

/**
 * Two finance users confirm the same top-up at once, against a real MySQL.
 * The row lock in confirmTopup serializes them: exactly one credit, one
 * ledger entry, and the second call fails cleanly.
 *
 * Opt-in only: RUN_INTEGRATION_TESTS=1 (exactly). The database comes from
 * INTEGRATION_DATABASE_URL, else the local e2e database, and must pass the
 * disposable-test-database guard before anything connects. The schema is
 * created by the e2e global setup (run the e2e suite once first).
 *
 * It only ever deletes the rows it created itself.
 */
const DATABASE_URL =
  process.env.INTEGRATION_DATABASE_URL || "mysql://root:testroot@127.0.0.1:3307/montra_test_cov";

const enabled = process.env.RUN_INTEGRATION_TESTS === "1";
const maybeDescribe = enabled ? describe : describe.skip;

maybeDescribe("WalletTopupService integration: confirmTopup race", () => {
  let prisma: PrismaClient;
  let topupService: WalletTopupService;
  const email = `wallet-race-${randomBytes(4).toString("hex")}@montra.test`;
  let userId: string;
  let topupId: string;
  const filenames: string[] = [];

  beforeAll(async () => {
    // Before connecting: never point a destructive test at a real database.
    assertDisposableTestDatabase(DATABASE_URL);
    prisma = new PrismaClient({ datasources: { db: { url: DATABASE_URL } } });
    await prisma.$connect();
    const wallet = new WalletService(prisma as any);
    topupService = new WalletTopupService(prisma as any, wallet, new UploadedAssetService(prisma as any, new StorageService()));
    const user = await prisma.user.create({
      data: { email, password: "not-used", name: "Race Test", role: "CUSTOMER" },
    });
    userId = user.id;
  });

  afterAll(async () => {
    if (prisma && userId) {
      const wallet = await prisma.customerWallet.findUnique({ where: { userId } });
      if (wallet) {
        await prisma.walletTransaction.deleteMany({ where: { walletId: wallet.id } });
        await prisma.walletTopup.deleteMany({ where: { walletId: wallet.id } });
        await prisma.customerWallet.delete({ where: { id: wallet.id } });
      }
      await prisma.uploadedAsset.deleteMany({ where: { uploaderId: userId } });
      await prisma.user.delete({ where: { id: userId } });
    }
    for (const f of filenames) rmSync(join(RECEIPT_DIR(), f), { force: true });
    await prisma?.$disconnect();
  });

  /** A receipt this customer uploaded: the file on disk plus its asset row. */
  async function uploadedReceipt() {
    const filename = `${Date.now()}-${randomBytes(6).toString("hex")}.png`;
    mkdirSync(RECEIPT_DIR(), { recursive: true });
    writeFileSync(join(RECEIPT_DIR(), filename), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    filenames.push(filename);
    await prisma.uploadedAsset.create({
      data: { kind: "RECEIPT", filename, uploaderId: userId, mimeType: "image/png", sizeBytes: 8, sha256: "0".repeat(64) },
    });
    return receiptPathFor(filename);
  }

  beforeEach(async () => {
    const { topup } = await topupService.createTopup(userId, { amount: 5000, method: "BANK_TRANSFER" });
    topupId = topup.id;
    // The current contract: finance confirms a top-up only once a receipt is
    // attached (PENDING cannot be confirmed).
    await topupService.submitReceipt(userId, topupId, { proofImageUrl: await uploadedReceipt() });
  });

  it("credits exactly once when two confirms race", async () => {
    const wallet = await prisma.customerWallet.findUniqueOrThrow({ where: { userId } });
    const before = Number(wallet.balance);

    const results = await Promise.allSettled([
      topupService.confirmTopup(topupId, "finance-a"),
      topupService.confirmTopup(topupId, "finance-b"),
    ]);

    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
    const after = await prisma.customerWallet.findUniqueOrThrow({ where: { userId } });
    expect(Number(after.balance) - before).toBe(5000);
    expect(await prisma.walletTransaction.count({ where: { topupId } })).toBe(1);
    expect((await prisma.walletTopup.findUniqueOrThrow({ where: { id: topupId } })).status).toBe("CONFIRMED");
  });
});
