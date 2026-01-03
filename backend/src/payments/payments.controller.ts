import {
  Controller,
  Post,
  Body,
  UseGuards,
  Get,
  Param,
  Req,
  Query,
  Res,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { Response } from "express";
import { ApiTags, ApiBearerAuth, ApiOperation } from "@nestjs/swagger";
import { PaymentsService } from "./payments.service";
import { TraderPayoutService } from "./trader-payout.service";
import { FinancialService } from "./financial.service";
import { InvoiceService } from "./invoice.service";
import { UploadService } from "../upload/upload.service";
import { PrismaService } from "../prisma/prisma.service";
import { CreatePaymentDto } from "./dto/create-payment.dto";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { Roles } from "../common/decorators/roles.decorator";
import { UseInterceptors, UploadedFile } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";

@ApiTags("payments")
@Controller("payments")
export class PaymentsController {
  constructor(
    private readonly paymentsService: PaymentsService,
    private readonly traderPayoutService: TraderPayoutService,
    private readonly financialService: FinancialService,
    private readonly invoiceService: InvoiceService,
    private readonly uploadService: UploadService,
    private readonly prisma: PrismaService
  ) {}

  @Post("create")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: "Create payment via Paymob (handles deposit automatically)",
  })
  async createPayment(@Req() req: any, @Body() body: any) {
    const userId = req.user?.id;
    const { orderId, billingData } = body;

    return this.paymentsService.initiatePaymentForOrder({
      orderId,
      userId,
      billingData,
    });
  }

  @Get(":id")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get payment by ID" })
  async getPayment(@Param("id") id: string) {
    return this.paymentsService.getPayment(id);
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "List payments (role-based filtering)" })
  async listPayments(@Req() req: any) {
    const userId = req.user?.id;
    const userRole = req.user?.role;
    return this.paymentsService.listPayments(userId, userRole);
  }

  @Get("paymob-health")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Run Paymob health check (auth→order→key)" })
  async paymobHealth() {
    return this.paymentsService.runPaymobHealthCheck();
  }

  @Get("paymob-diagnose")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Diagnose Paymob configuration and test flow" })
  async paymobDiagnose() {
    return this.paymentsService.diagnosePaymobConfig();
  }
  
@Post("paymob-verify")
@ApiOperation({ summary: "Verify Paymob return (HMAC + update payment)" })
async paymobVerify(@Body() body: any) {
  return this.paymentsService.verifyPaymobReturn(body);
}

  @Get("callback/paymob")
  @ApiOperation({
    summary: "Handle Paymob browser redirect and forward to frontend",
  })
  async paymobCallbackGet(@Req() req: any, @Res() res: Response) {
    const frontendUrl = process.env.FRONTEND_URL || "https://montralifts.com/marketplace" || "http://localhost:3001";
    const search = new URLSearchParams(req.query || {}).toString();
    const redirectUrl = `${frontendUrl}/checkout/complete${search ? `?${search}` : ""}`;
    return res.redirect(302, redirectUrl);
  }

  @Post("retry/:orderId")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: "Retry payment for a failed or pending order",
  })
  async retryPayment(
    @Param("orderId") orderId: string,
    @Req() req: any,
    @Body() body: { billingData: any }
  ) {
    const userId = req.user?.id;
    return this.paymentsService.retryPayment({
      orderId,
      userId,
      billingData: body.billingData,
    });
  }

  @Get("analytics")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("ADMIN")
  @ApiBearerAuth()
  @ApiOperation({
    summary: "Get payment analytics for admin dashboard",
  })
  async getAnalytics(@Query() query: { days?: string }) {
    try {
      const days = query.days ? parseInt(query.days) : 30;
      
      // Log query parameters
      console.log(`[Payment Analytics] Requested days: ${days}`);
      
      const analytics = await this.paymentsService.getPaymentAnalytics({ days });
      
      // Log analytics summary
      console.log(`[Payment Analytics] Response:`, {
        totalPayments: analytics?.overview?.totalPayments,
        successfulPayments: analytics?.overview?.successfulPayments,
        totalRevenue: analytics?.overview?.totalRevenue,
        trendsCount: analytics?.trends?.length,
        paymentMethodsCount: analytics?.paymentMethods?.length,
      });
      
      // Ensure we always return a valid object structure
      if (!analytics || typeof analytics !== 'object') {
        console.error("Invalid analytics response:", analytics);
        return {
          overview: {
            totalPayments: 0,
            successfulPayments: 0,
            failedPayments: 0,
            pendingPayments: 0,
            totalRevenue: 0,
            successRate: 0,
          },
          deposits: {
            totalDepositsRequired: 0,
            depositsPaid: 0,
            depositsExpired: 0,
            depositsPending: 0,
            depositConversionRate: 0,
            averageDepositAmount: 0,
            totalDepositRevenue: 0,
          },
          retries: {
            totalRetries: 0,
            successfulRetries: 0,
            failedRetries: 0,
            retrySuccessRate: 0,
            averageRetriesPerOrder: 0,
            ordersRequiringRetry: 0,
          },
          trends: [],
          paymentMethods: [],
          recentFailures: [],
        };
      }
      
      return analytics;
    } catch (error) {
      console.error("Error in getAnalytics:", error);
      console.error("Error stack:", error instanceof Error ? error.stack : 'No stack');
      throw error;
    }
  }

  @Post("confirm-cash/:orderId")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: "Confirm cash on delivery payment (for traders)",
  })
  async confirmCashPayment(
    @Param("orderId") orderId: string,
    @Req() req: any,
    @Body() body: { amount: number }
  ) {
    const userId = req.user?.id;
    return this.paymentsService.confirmCashPayment({
      orderId,
      userId,
      amount: body.amount,
    });
  }

  // ========== Trader Payout Endpoints ==========

  @Get("traders/:traderId/balance")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get trader balance (payable - receivable)" })
  async getTraderBalance(@Param("traderId") traderId: string, @Req() req: any) {
    const userRole = req.user?.role;
    const userId = req.user?.id;

    // Traders can only see their own balance
    if (userRole === "TRADER") {
      const trader = await this.prisma.traderProfile.findUnique({
        where: { userId },
      });
      if (!trader || trader.id !== traderId) {
        throw new ForbiddenException("You can only view your own balance");
      }
    }

    return this.traderPayoutService.calculateTraderBalance(traderId);
  }

  @Get("traders/:traderId/payouts")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get trader payout history" })
  async getTraderPayouts(@Param("traderId") traderId: string, @Req() req: any) {
    const userRole = req.user?.role;
    const userId = req.user?.id;

    // Traders can only see their own payouts
    if (userRole === "TRADER") {
      const trader = await this.prisma.traderProfile.findUnique({
        where: { userId },
      });
      if (!trader || trader.id !== traderId) {
        throw new ForbiddenException("You can only view your own payouts");
      }
    }

    return this.traderPayoutService.getTraderPayoutHistory(traderId);
  }

  @Post("traders/:traderId/payouts")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("ADMIN")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Create payout to trader (admin only)" })
  async createPayout(
    @Param("traderId") traderId: string,
    @Req() req: any,
    @Body() body: { amount: number; receiptImage?: string; notes?: string }
  ) {
    const createdBy = req.user?.id;
    return this.traderPayoutService.createPayoutByAdmin({
      traderId,
      amount: body.amount,
      receiptImage: body.receiptImage,
      notes: body.notes,
      createdBy,
    });
  }

  @Post("traders/:traderId/payouts/request")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Request payout (trader only)" })
  async requestPayout(
    @Param("traderId") traderId: string,
    @Req() req: any,
    @Body() body: { amount: number; notes?: string }
  ) {
    const requestedBy = req.user?.id;
    return this.traderPayoutService.requestPayoutByTrader({
      traderId,
      amount: body.amount,
      notes: body.notes,
      requestedBy,
    });
  }

  @Post("payouts/:paymentId/confirm")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Confirm payout (trader only)" })
  async confirmPayout(@Param("paymentId") paymentId: string, @Req() req: any) {
    const confirmedBy = req.user?.id;

    // Get payment to find traderId
    const payment: any = await this.prisma.payment.findUnique({
      where: { id: paymentId },
    });

    if (!payment || !payment.isTraderPayout) {
      throw new NotFoundException("Payout not found");
    }

    if (!payment.traderId) {
      throw new BadRequestException("Invalid payout");
    }

    return this.traderPayoutService.confirmPayoutByTrader({
      paymentId,
      traderId: payment.traderId,
      confirmedBy,
    });
  }

  @Post("payouts/:paymentId/upload-receipt")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("ADMIN")
  @UseInterceptors(FileInterceptor("file"))
  @ApiBearerAuth()
  @ApiOperation({ summary: "Upload receipt image for payout (admin only)" })
  async uploadReceipt(
    @Param("paymentId") paymentId: string,
    @UploadedFile() file: Express.Multer.File
  ) {
    if (!file) {
      throw new BadRequestException("No file uploaded");
    }

    const receiptImageUrl = await this.uploadService.uploadImage(file);
    return this.traderPayoutService.uploadReceiptImage(paymentId, receiptImageUrl);
  }

  @Get("payouts/pending")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("ADMIN")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get pending payouts (admin only)" })
  async getPendingPayouts() {
    return this.traderPayoutService.getPendingPayouts();
  }

  @Get("payouts/statistics")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("ADMIN")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get payout statistics (admin only)" })
  async getPayoutStatistics() {
    return this.financialService.getPayoutStatistics();
  }

  @Get("payouts/:paymentId/invoice")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get payout invoice" })
  async getPayoutInvoice(@Param("paymentId") paymentId: string) {
    // Find invoice by paymentId
    const invoice = await this.prisma.invoice.findFirst({
      where: { paymentId },
      include: {
        payment: true,
        user: true,
      },
    });

    if (!invoice) {
      throw new NotFoundException("Invoice not found for this payout");
    }

    return invoice;
  }

  // ========== Commission Payment Endpoints ==========

  @Get("traders/:traderId/commission-owed")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get commission owed by trader" })
  async getTraderCommissionOwed(@Param("traderId") traderId: string, @Req() req: any) {
    const userRole = req.user?.role;
    const userId = req.user?.id;

    // Traders can only see their own commission
    if (userRole === "TRADER") {
      const trader = await this.prisma.traderProfile.findUnique({
        where: { userId },
      });
      if (!trader || trader.id !== traderId) {
        throw new ForbiddenException("You can only view your own commission");
      }
    }

    return this.financialService.getTraderCommissionOwed(traderId);
  }

  @Post("traders/:traderId/commission-payment")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("ADMIN")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Create commission payment from trader to platform (admin only)" })
  async createCommissionPayment(
    @Param("traderId") traderId: string,
    @Req() req: any,
    @Body()
    body: {
      amount: number;
      commissionAmount: number;
      orderId?: string;
      subOrderId?: string;
      receiptImage?: string;
      notes?: string;
    }
  ) {
    const createdBy = req.user?.id;
    return this.traderPayoutService.createTraderToPlatformPayment({
      traderId,
      amount: body.amount,
      commissionAmount: body.commissionAmount,
      orderId: body.orderId,
      subOrderId: body.subOrderId,
      receiptImage: body.receiptImage,
      notes: body.notes,
      createdBy,
    });
  }

  @Post("traders/:traderId/commission-payment/request")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Request commission payment (trader only)" })
  async requestCommissionPayment(
    @Param("traderId") traderId: string,
    @Req() req: any,
    @Body()
    body: {
      amount: number;
      commissionAmount: number;
      orderId?: string;
      subOrderId?: string;
      receiptImage?: string;
      notes?: string;
    }
  ) {
    const requestedBy = req.user?.id;
    return this.traderPayoutService.requestCommissionPaymentByTrader({
      traderId,
      amount: body.amount,
      commissionAmount: body.commissionAmount,
      orderId: body.orderId,
      subOrderId: body.subOrderId,
      receiptImage: body.receiptImage,
      notes: body.notes,
      requestedBy,
    });
  }

  @Post("traders/:traderId/commission-payment/process")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("ADMIN")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Process commission payment for SubOrders (admin only)" })
  async processCommissionPayment(
    @Param("traderId") traderId: string,
    @Req() req: any,
    @Body()
    body: {
      subOrderIds?: string[];
      receiptImage?: string;
      notes?: string;
    }
  ) {
    const createdBy = req.user?.id;
    return this.traderPayoutService.processCommissionPayment({
      traderId,
      subOrderIds: body.subOrderIds,
      receiptImage: body.receiptImage,
      notes: body.notes,
      createdBy,
    });
  }

  @Get("traders/:traderId/transactions")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get all transactions for trader (both directions)" })
  async getTraderTransactions(@Param("traderId") traderId: string, @Req() req: any) {
    const userRole = req.user?.role;
    const userId = req.user?.id;

    // Traders can only see their own transactions
    if (userRole === "TRADER") {
      const trader = await this.prisma.traderProfile.findUnique({
        where: { userId },
      });
      if (!trader || trader.id !== traderId) {
        throw new ForbiddenException("You can only view your own transactions");
      }
    }

    return this.financialService.getTraderPaymentHistory(traderId);
  }

  @Get("commission/summary")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("ADMIN")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get platform commission summary (admin only)" })
  async getPlatformCommissionSummary(
    @Query("startDate") startDate?: string,
    @Query("endDate") endDate?: string,
    @Query("traderId") traderId?: string
  ) {
    return this.financialService.getPlatformCommissionSummary({
      startDate: startDate ? new Date(startDate) : undefined,
      endDate: endDate ? new Date(endDate) : undefined,
      traderId,
    });
  }
}
