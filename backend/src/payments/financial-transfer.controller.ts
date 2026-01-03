import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  UseGuards,
  Req,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiTags, ApiBearerAuth, ApiOperation, ApiConsumes } from "@nestjs/swagger";
import { FinancialTransferService } from "./financial-transfer.service";
import { UploadService } from "../upload/upload.service";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { Roles } from "../common/decorators/roles.decorator";
import { PrismaService } from "../prisma/prisma.service";
import { ForbiddenException } from "@nestjs/common";

@ApiTags("financial-transfers")
@Controller("financial-transfers")
export class FinancialTransferController {
  constructor(
    private financialTransferService: FinancialTransferService,
    private uploadService: UploadService,
    private prisma: PrismaService
  ) {}

  // ========== PAYOUT Endpoints (Platform → Trader) ==========

  @Post("payout")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("ADMIN")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Create PAYOUT transfer (Platform → Trader) - Admin only" })
  @UseInterceptors(FileInterceptor("file"))
  @ApiConsumes("multipart/form-data")
  async createPayout(
    @Req() req: any,
    @Body()
    body: {
      traderId: string;
      amount: number;
      currency?: string;
      method: "BANK_TRANSFER" | "CASH" | "MOBILE_WALLET" | "OTHER";
      referenceNote?: string;
      invoiceIds?: string; // Comma-separated invoice IDs
    },
    @UploadedFile() file: Express.Multer.File
  ) {
    if (!file) {
      throw new BadRequestException("Attachment file is required");
    }

    const attachmentUrl = await this.uploadService.uploadImage(file);
    const invoiceIds = body.invoiceIds
      ? body.invoiceIds.split(",").map((id) => id.trim())
      : undefined;

    return this.financialTransferService.createPayoutTransfer({
      traderId: body.traderId,
      amount: parseFloat(body.amount.toString()),
      currency: body.currency || "EGP",
      method: body.method,
      referenceNote: body.referenceNote,
      attachmentUrl,
      invoiceIds,
      initiatedByUserId: req.user?.id,
    });
  }

  // ========== PAYIN Endpoints (Trader → Platform) ==========

  @Post("payin")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Create PAYIN transfer (Trader → Platform)" })
  @UseInterceptors(FileInterceptor("file"))
  @ApiConsumes("multipart/form-data")
  async createPayin(
    @Req() req: any,
    @Body()
    body: {
      traderId?: string; // Optional for Admin, required for Trader
      amount: number;
      currency?: string;
      method: "BANK_TRANSFER" | "CASH" | "MOBILE_WALLET" | "OTHER";
      referenceNote?: string;
      invoiceIds?: string; // Comma-separated invoice IDs
    },
    @UploadedFile() file: Express.Multer.File
  ) {
    if (!file) {
      throw new BadRequestException("Attachment file is required");
    }

    const userRole = req.user?.role;
    let traderId: string;

    if (userRole === "ADMIN") {
      // Admin can create PAYIN for any trader
      if (!body.traderId) {
        throw new BadRequestException("traderId is required when creating PAYIN as admin");
      }
      traderId = body.traderId;
    } else {
      // Trader can only create PAYIN for themselves
      const trader = await this.prisma.traderProfile.findUnique({
        where: { userId: req.user?.id },
      });

      if (!trader) {
        throw new ForbiddenException("Trader profile not found");
      }

      // If traderId is provided, verify it matches the logged-in trader
      if (body.traderId && body.traderId !== trader.id) {
        throw new ForbiddenException("You can only create transfers for your own account");
      }

      traderId = trader.id;
    }

    const attachmentUrl = await this.uploadService.uploadImage(file);
    const invoiceIds = body.invoiceIds
      ? body.invoiceIds.split(",").map((id) => id.trim())
      : undefined;

    return this.financialTransferService.createPayinTransfer({
      traderId,
      amount: parseFloat(body.amount.toString()),
      currency: body.currency || "EGP",
      method: body.method,
      referenceNote: body.referenceNote,
      attachmentUrl,
      invoiceIds,
      initiatedByUserId: req.user?.id,
    });
  }

  // ========== Confirmation Endpoints ==========

  @Post(":transferId/confirm")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Confirm transfer (by receiver)" })
  async confirmTransfer(
    @Param("transferId") transferId: string,
    @Req() req: any,
    @Body() body: { notes?: string }
  ) {
    return this.financialTransferService.confirmTransfer({
      transferId,
      confirmedByUserId: req.user?.id,
      notes: body.notes,
    });
  }

  @Post(":transferId/reject")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Reject transfer (by receiver)" })
  async rejectTransfer(
    @Param("transferId") transferId: string,
    @Req() req: any,
    @Body() body: { rejectionReason: string }
  ) {
    if (!body.rejectionReason || body.rejectionReason.trim().length === 0) {
      throw new BadRequestException("Rejection reason is required");
    }

    return this.financialTransferService.rejectTransfer({
      transferId,
      rejectedByUserId: req.user?.id,
      rejectionReason: body.rejectionReason,
    });
  }

  // ========== Query Endpoints ==========

  // IMPORTANT: Specific routes must come before parameterized routes
  @Get("pending")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("ADMIN")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get pending transfers (admin only)" })
  async getPendingTransfers(@Query("direction") direction?: "PAYOUT" | "PAYIN") {
    return this.financialTransferService.getPendingTransfers({ direction });
  }

  @Get("traders/:traderId/transfers")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get transfers for a trader" })
  async getTraderTransfers(
    @Param("traderId") traderId: string,
    @Req() req: any,
    @Query("direction") direction?: "PAYOUT" | "PAYIN",
    @Query("status") status?: "PENDING_CONFIRMATION" | "CONFIRMED" | "REJECTED"
  ) {
    const userRole = req.user?.role;
    const userId = req.user?.id;

    // Traders can only see their own transfers
    if (userRole === "TRADER") {
      const trader = await this.prisma.traderProfile.findUnique({
        where: { userId },
      });

      if (!trader || trader.id !== traderId) {
        throw new ForbiddenException("You can only view your own transfers");
      }
    }

    return this.financialTransferService.getTraderTransfers(traderId, {
      direction,
      status,
    });
  }

  @Get(":transferId")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get transfer by ID" })
  async getTransfer(@Param("transferId") transferId: string, @Req() req: any) {
    const transfer = await this.financialTransferService.getTransferById(transferId);

    // Permission check: user must be involved in the transfer
    const userId = req.user?.id;
    const userRole = req.user?.role;

    if (
      userRole !== "ADMIN" &&
      transfer.fromUserId !== userId &&
      transfer.toUserId !== userId
    ) {
      throw new ForbiddenException("You don't have access to this transfer");
    }

    return transfer;
  }
}

