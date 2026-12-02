import {
  BadRequestException,
  Controller,
  Get,
  NotFoundException,
  Param,
  Res,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Response } from "express";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { PrismaService } from "../prisma/prisma.service";
import { StorageService } from "../storage/storage.service";
import {
  RECEIPT_FILENAME_PATTERN as FILENAME_PATTERN,
  isReceiptUrlFor,
  receiptPathFor,
} from "./files-receipt-url";

const CONTENT_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
};

/**
 * Serves payment receipts (wallet top-ups, cabin deposits) from the private
 * upload tree. Unlike /uploads (public product images), each request is
 * authorized: finance/admin staff can view any receipt; a customer can view
 * only receipts they uploaded (or, for receipts uploaded before upload
 * tracking, receipts attached to their own top-ups, cabin orders,
 * marketplace orders, service requests or maintenance invoices).
 */
@ApiTags("files")
@Controller("files")
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class FilesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  /**
   * Sends an authorised private file: streamed from disk (local driver) or
   * via a 302 to a signed link valid for a few minutes (object storage).
   * Callers check permission before calling this.
   */
  private async sendPrivate(res: Response, key: string, filename: string, cacheControl: string, notFound: string) {
    const ext = filename.slice(filename.lastIndexOf(".") + 1);
    const contentType = CONTENT_TYPES[ext] ?? "application/octet-stream";
    const file = await this.storage.privateFile(key, contentType);
    if (file.kind === "redirect") {
      // The link itself is the secret: never cache the redirect.
      res.setHeader("Cache-Control", "no-store");
      return res.redirect(302, file.url);
    }
    if (!(await this.storage.exists(key, "private"))) throw new NotFoundException(notFound);
    res.setHeader("Content-Type", contentType);
    res.setHeader("Cache-Control", cacheControl);
    res.sendFile(file.path);
  }

  @Get("receipts/:filename")
  @ApiOperation({ summary: "Serve a payment receipt image (owner or finance/admin only)" })
  async getReceipt(
    @Param("filename") filename: string,
    @CurrentUser() user: { id: string; role: string },
    @Res() res: Response,
  ) {
    // Strict allow-list of the filenames uploadReceipt generates — nothing
    // else can be addressed, so path traversal is structurally impossible.
    if (!FILENAME_PATTERN.test(filename)) {
      throw new BadRequestException("Invalid receipt filename");
    }

    if (!(await this.mayViewReceipt(filename, user))) {
      // 404, not 403: don't confirm the receipt exists to non-owners.
      throw new NotFoundException("Receipt not found");
    }

    await this.sendPrivate(res, `receipts/${filename}`, filename, "private, max-age=300", "Receipt not found");
  }

  @Get("verification/:filename")
  @ApiOperation({ summary: "Serve a verification document (the uploader or an admin only)" })
  async getVerificationDoc(
    @Param("filename") filename: string,
    @CurrentUser() user: { id: string; role: string },
    @Res() res: Response,
  ) {
    if (!FILENAME_PATTERN.test(filename)) {
      throw new BadRequestException("Invalid filename");
    }
    const asset = await this.prisma.uploadedAsset.findUnique({
      where: { filename },
      select: { kind: true, uploaderId: true, deletedAt: true },
    });
    const allowed =
      asset?.kind === "VERIFICATION_DOC" &&
      !asset.deletedAt &&
      (user.role === "ADMIN" || asset.uploaderId === user.id);
    if (!allowed) throw new NotFoundException("Document not found");

    // Identity documents: never cached by shared caches or kept by the browser.
    await this.sendPrivate(res, `verification/${filename}`, filename, "private, no-store", "Document not found");
  }

  private async mayViewReceipt(
    filename: string,
    user: { id: string; role: string },
  ): Promise<boolean> {
    if (user.role === "ADMIN" || user.role === "FINANCE") return true;

    // Uploads tracked since UploadedAsset: the uploader, and only the
    // uploader. Attaching requires being the uploader too, so every record
    // that references a tracked receipt belongs to them; a record cannot be
    // used to borrow access to someone else's file.
    const asset = await this.prisma.uploadedAsset.findUnique({
      where: { filename },
      select: { kind: true, uploaderId: true, deletedAt: true },
    });
    if (asset) {
      return asset.kind === "RECEIPT" && !asset.deletedAt && asset.uploaderId === user.id;
    }

    // Older receipts have no asset row: the receipt must be attached to one of
    // the caller's own records. Unattached legacy receipts are staff-only.
    //
    // The DB filter narrows on the full receipts path; isReceiptUrlFor then
    // requires the stored URL's path to be exactly that path (a bare
    // `/<filename>` suffix used to match any URL ending in the same name).
    const path = receiptPathFor(filename);
    const [topup, cabinOrder, order, serviceRequests, maintenanceInvoice] = await Promise.all([
      this.prisma.walletTopup.findFirst({
        where: {
          proofImageUrl: { endsWith: path },
          wallet: { userId: user.id },
        },
        select: { proofImageUrl: true },
      }),
      this.prisma.cabinOrder.findFirst({
        where: {
          depositReceiptUrl: { endsWith: path },
          userId: user.id,
        },
        select: { depositReceiptUrl: true },
      }),
      // A deposit-held marketplace order takes a bank-transfer receipt too
      // (Order.paymentReceiptUrl). Without this the buyer who had just
      // uploaded one got a 404 opening their own receipt back.
      this.prisma.order.findFirst({
        where: {
          paymentReceiptUrl: { endsWith: path },
          userId: user.id,
        },
        select: { paymentReceiptUrl: true },
      }),
      // Service requests carry two receipts: the inspection fee
      // (receiptUrl) and the job deposit (depositReceiptUrl).
      this.prisma.serviceRequest.findMany({
        where: {
          customerId: user.id,
          OR: [
            { receiptUrl: { endsWith: path } },
            { depositReceiptUrl: { endsWith: path } },
          ],
        },
        select: { receiptUrl: true, depositReceiptUrl: true },
        take: 5,
      }),
      // Monthly maintenance invoices, owned through their subscription.
      this.prisma.maintenanceInvoice.findFirst({
        where: {
          receiptUrl: { endsWith: path },
          subscription: { customerId: user.id },
        },
        select: { receiptUrl: true },
      }),
    ]);

    return (
      isReceiptUrlFor(topup?.proofImageUrl, filename) ||
      isReceiptUrlFor(cabinOrder?.depositReceiptUrl, filename) ||
      isReceiptUrlFor(order?.paymentReceiptUrl, filename) ||
      isReceiptUrlFor(maintenanceInvoice?.receiptUrl, filename) ||
      serviceRequests.some(
        (sr) =>
          isReceiptUrlFor(sr.receiptUrl, filename) ||
          isReceiptUrlFor(sr.depositReceiptUrl, filename),
      )
    );
  }
}
