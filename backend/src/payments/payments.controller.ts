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
import { CreatePaymentDto } from "./dto/create-payment.dto";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { Roles } from "../common/decorators/roles.decorator";

@ApiTags("payments")
@Controller("payments")
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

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
}
