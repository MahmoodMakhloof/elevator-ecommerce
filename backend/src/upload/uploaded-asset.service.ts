import { BadRequestException, ConflictException, Injectable, Logger } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { Prisma, UploadedAssetKind } from "@prisma/client";
import { join } from "path";
import { PrismaService } from "../prisma/prisma.service";
import { StorageService } from "../storage/storage.service";
import { RECEIPT_FILENAME_PATTERN, receiptPathFor } from "./files-receipt-url";

/** Local-driver location of receipts (StorageService private root + "receipts"); outside the public static root. */
export const RECEIPT_DIR = () => join(process.cwd(), "private-uploads", "receipts");

/** Customer verification documents (IDs, commercial registers): private, admin and uploader only. */
export const VERIFICATION_DIR = () => join(process.cwd(), "private-uploads", "verification");

/** The origin our own upload URLs are written with (UploadService uses the same). */
export function backendHost(): string {
  return process.env.BACKEND_URL || `http://localhost:${process.env.PORT || 4422}`;
}

const MB = 1024 * 1024;
const intEnv = (name: string, fallback: number) => {
  const v = parseInt(process.env[name] ?? "", 10);
  return Number.isFinite(v) && v > 0 ? v : fallback;
};

/**
 * Staff upload catalogue images in bulk (hundreds of products), so the
 * per-user quota applies to everyone else: customers, suppliers, factories.
 */
const QUOTA_EXEMPT_ROLES = new Set(["ADMIN"]);

export const RECEIPT_NOT_AVAILABLE =
  "Receipt not found — upload the receipt image again and attach the new one";

/**
 * Bookkeeping for files written by the upload routes.
 *
 * A receipt URL used to be accepted on its shape alone, and the file route
 * authorised a viewer through whichever record referenced the file name. So a
 * customer who learned another customer's receipt name could attach it to
 * their own top-up and then read it back. Every upload now gets a row naming
 * its uploader; attaching resolves the URL to that row and requires the caller
 * to be the uploader, and the stored URL is rebuilt server-side from the file
 * name instead of echoing whatever host the client sent.
 */
@Injectable()
export class UploadedAssetService {
  private readonly logger = new Logger(UploadedAssetService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  static quotaBytes() {
    return intEnv("UPLOAD_USER_QUOTA_BYTES", 200 * MB);
  }
  static maxUnattachedReceipts() {
    return intEnv("UPLOAD_MAX_UNATTACHED_RECEIPTS", 20);
  }
  static orphanRetentionDays() {
    return intEnv("UPLOAD_ORPHAN_RETENTION_DAYS", 30);
  }

  /** Refuses an upload that would take the user past their storage quota. */
  async assertWithinQuota(user: { id: string; role?: string }, kind: UploadedAssetKind, incomingBytes: number) {
    if (user.role && QUOTA_EXEMPT_ROLES.has(user.role)) return;
    const { _sum } = await this.prisma.uploadedAsset.aggregate({
      where: { uploaderId: user.id, deletedAt: null },
      _sum: { sizeBytes: true },
    });
    const used = _sum.sizeBytes ?? 0;
    if (used + incomingBytes > UploadedAssetService.quotaBytes()) {
      throw new BadRequestException("Upload storage limit reached for this account");
    }
    if (kind === "RECEIPT") {
      const pending = await this.prisma.uploadedAsset.count({
        where: { uploaderId: user.id, kind: "RECEIPT", attachedAt: null, deletedAt: null },
      });
      if (pending >= UploadedAssetService.maxUnattachedReceipts()) {
        throw new BadRequestException(
          "Too many receipts uploaded without being attached — attach or wait for the old ones to expire",
        );
      }
    }
  }

  record(data: {
    kind: UploadedAssetKind;
    filename: string;
    uploaderId: string;
    mimeType: string;
    sizeBytes: number;
    sha256: string;
  }) {
    return this.prisma.uploadedAsset.create({ data });
  }

  /**
   * Resolves a receipt URL the caller wants to attach to one of their records.
   * The URL must be one our upload route issued (our origin or a bare path,
   * our receipts path), for a file this user uploaded that still exists.
   * Returns the asset and the canonical URL to store.
   */
  async resolveReceiptForAttach(userId: string, receiptUrl: string) {
    const filename = parseOwnReceiptUrl(receiptUrl);
    if (!filename) {
      throw new BadRequestException("Receipt must be an image uploaded through /upload/receipt");
    }
    const asset = await this.prisma.uploadedAsset.findUnique({ where: { filename } });
    // One message for "no such file" and "someone else's file": a probe must
    // not learn which receipt names exist.
    if (
      !asset ||
      asset.kind !== "RECEIPT" ||
      asset.uploaderId !== userId ||
      asset.deletedAt ||
      !(await this.storage.exists(`receipts/${filename}`, "private"))
    ) {
      throw new BadRequestException(RECEIPT_NOT_AVAILABLE);
    }
    return { asset, url: canonicalReceiptUrl(filename) };
  }

  /** Marks the asset as used evidence (idempotent; the first time sticks). */
  async markAttached(assetId: string, tx: Prisma.TransactionClient = this.prisma) {
    await tx.uploadedAsset.updateMany({
      where: { id: assetId, attachedAt: null },
      data: { attachedAt: new Date() },
    });
  }

  /**
   * Claims the asset for exactly one record. Runs inside the caller's
   * transaction so a later failure releases the claim with everything else.
   */
  async claimExclusive(tx: Prisma.TransactionClient, assetId: string, owner: string) {
    const { count } = await tx.uploadedAsset.updateMany({
      where: { id: assetId, OR: [{ exclusiveTo: null }, { exclusiveTo: owner }] },
      data: { exclusiveTo: owner },
    });
    if (count !== 1) {
      throw new ConflictException("This receipt is already attached to another top-up");
    }
    await this.markAttached(assetId, tx);
  }

  /**
   * Deletes receipts nobody attached within the retention window. A file is
   * kept if it was ever attached, or if any record still references it by URL
   * (belt and braces for paths that store URLs without going through
   * markAttached). Product images are never swept: they are referenced from
   * free-form content (descriptions, blog posts) that cannot be scanned
   * reliably, so they only count against the quota.
   */
  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async sweepOrphanReceipts(now = new Date()) {
    const cutoff = new Date(now.getTime() - UploadedAssetService.orphanRetentionDays() * 86_400_000);
    const candidates = await this.prisma.uploadedAsset.findMany({
      where: { kind: "RECEIPT", attachedAt: null, deletedAt: null, createdAt: { lt: cutoff } },
      take: 500,
      orderBy: { createdAt: "asc" },
    });
    let removed = 0;
    let freedBytes = 0;
    for (const asset of candidates) {
      if (await this.isReferenced(asset.filename)) {
        await this.markAttached(asset.id);
        continue;
      }
      // Claim the row first so two workers never both count the same file.
      const { count } = await this.prisma.uploadedAsset.updateMany({
        where: { id: asset.id, attachedAt: null, deletedAt: null },
        data: { deletedAt: now },
      });
      if (count !== 1) continue;
      await this.storage.delete(`receipts/${asset.filename}`, "private");
      removed++;
      freedBytes += asset.sizeBytes;
    }
    if (removed > 0) {
      this.logger.log(`Orphan receipt sweep removed ${removed} file(s), ${freedBytes} bytes`);
    }
    return { removed, freedBytes };
  }

  /** Any record that points at this receipt name, under our receipts path. */
  async isReferenced(filename: string): Promise<boolean> {
    const path = receiptPathFor(filename);
    const ends = { endsWith: path };
    const hits = await Promise.all([
      this.prisma.walletTopup.count({ where: { proofImageUrl: ends } }),
      this.prisma.cabinOrder.count({ where: { depositReceiptUrl: ends } }),
      this.prisma.depositTransaction.count({ where: { receiptUrl: ends } }),
      this.prisma.order.count({ where: { paymentReceiptUrl: ends } }),
      this.prisma.serviceRequest.count({ where: { OR: [{ receiptUrl: ends }, { depositReceiptUrl: ends }] } }),
      this.prisma.maintenanceInvoice.count({ where: { receiptUrl: ends } }),
    ]);
    return hits.some((n) => n > 0);
  }

  /** Storage in use, for the admin dashboard and capacity monitoring. */
  async storageStats() {
    const rows = await this.prisma.uploadedAsset.groupBy({
      by: ["kind"],
      where: { deletedAt: null },
      _sum: { sizeBytes: true },
      _count: { _all: true },
    });
    const unattached = await this.prisma.uploadedAsset.aggregate({
      where: { kind: "RECEIPT", attachedAt: null, deletedAt: null },
      _sum: { sizeBytes: true },
      _count: { _all: true },
    });
    return {
      byKind: rows.map((r) => ({ kind: r.kind, files: r._count._all, bytes: r._sum.sizeBytes ?? 0 })),
      unattachedReceipts: { files: unattached._count._all, bytes: unattached._sum.sizeBytes ?? 0 },
    };
  }
}

/**
 * The file name from a receipt URL we issued, or null. Absolute URLs must be
 * on our own origin (BACKEND_URL, plus any RECEIPT_TRUSTED_ORIGINS for an API
 * reachable under more than one host); a bare path is taken as ours.
 */
export function parseOwnReceiptUrl(raw: string): string | null {
  if (typeof raw !== "string" || raw.length > 500) return null;
  let pathname: string;
  if (/^https?:\/\//i.test(raw)) {
    let url: URL;
    try {
      url = new URL(raw);
    } catch {
      return null;
    }
    if (url.search || url.hash || url.username || url.password) return null;
    if (!trustedReceiptOrigins().has(url.origin)) return null;
    pathname = url.pathname.replace(/^\/+/, "/");
  } else if (raw.startsWith("/")) {
    pathname = raw;
  } else {
    return null;
  }
  const filename = pathname.slice(pathname.lastIndexOf("/") + 1);
  if (!RECEIPT_FILENAME_PATTERN.test(filename)) return null;
  return pathname === receiptPathFor(filename) ? filename : null;
}

function trustedReceiptOrigins(): Set<string> {
  const origins = new Set<string>();
  for (const raw of [backendHost(), ...(process.env.RECEIPT_TRUSTED_ORIGINS ?? "").split(",")]) {
    const v = raw.trim();
    if (!v) continue;
    try {
      origins.add(new URL(v).origin);
    } catch {
      // ignore a malformed entry rather than trusting it
    }
  }
  return origins;
}

/** The URL we store for a receipt: always built here, never taken from input. */
export function canonicalReceiptUrl(filename: string): string {
  return `${new URL(backendHost()).origin}${receiptPathFor(filename)}`;
}
