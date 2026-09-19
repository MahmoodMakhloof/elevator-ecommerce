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
import { existsSync } from "fs";
import { join } from "path";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { PrismaService } from "../prisma/prisma.service";

const FILENAME_PATTERN = /^[0-9]+-[a-f0-9]+\.(jpg|png|webp|gif)$/;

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
 * only receipts attached to their own top-ups or cabin orders.
 */
@ApiTags("files")
@Controller("files")
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class FilesController {
  constructor(private readonly prisma: PrismaService) {}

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

    const filePath = join(process.cwd(), "private-uploads", "receipts", filename);
    if (!existsSync(filePath)) {
      throw new NotFoundException("Receipt not found");
    }

    const ext = filename.slice(filename.lastIndexOf(".") + 1);
    res.setHeader("Content-Type", CONTENT_TYPES[ext] ?? "application/octet-stream");
    res.setHeader("Cache-Control", "private, max-age=300");
    res.sendFile(filePath);
  }

  private async mayViewReceipt(
    filename: string,
    user: { id: string; role: string },
  ): Promise<boolean> {
    if (user.role === "ADMIN" || user.role === "FINANCE") return true;

    // Owner check: the receipt must be attached to one of the caller's own
    // records. Unattached receipts (uploaded but never submitted) are only
    // visible to staff — the uploader still has the local file.
    const [topup, cabinOrder, order] = await Promise.all([
      this.prisma.walletTopup.findFirst({
        where: {
          proofImageUrl: { endsWith: `/${filename}` },
          wallet: { userId: user.id },
        },
        select: { id: true },
      }),
      this.prisma.cabinOrder.findFirst({
        where: {
          depositReceiptUrl: { endsWith: `/${filename}` },
          userId: user.id,
        },
        select: { id: true },
      }),
      // A deposit-held marketplace order takes a bank-transfer receipt too
      // (Order.paymentReceiptUrl). Without this the buyer who had just
      // uploaded one got a 404 opening their own receipt back.
      this.prisma.order.findFirst({
        where: {
          paymentReceiptUrl: { endsWith: `/${filename}` },
          userId: user.id,
        },
        select: { id: true },
      }),
    ]);

    return Boolean(topup || cabinOrder || order);
  }
}
