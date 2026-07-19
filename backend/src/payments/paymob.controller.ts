import {
  Controller,
  Post,
  Body,
  UseGuards,
  BadRequestException,
  Headers,
  HttpCode,
  HttpStatus,
  Get,
  Query,
} from "@nestjs/common";
import { ApiTags, ApiOperation, ApiBearerAuth } from "@nestjs/swagger";
import { PaymobService } from "./paymob.service";
import { CreatePaymobPaymentDto } from "./dto/create-paymob-payment.dto";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { Public } from "../common/decorators/public.decorator";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { PrismaService } from "../prisma/prisma.service";

@ApiTags("payments")
@Controller("payments")
export class PaymobController {
  constructor(
    private paymobService: PaymobService,
    private prisma: PrismaService
  ) {}

  @Post("paymob")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Create a Paymob card payment iframe for an order" })
  async createPayment(
    @CurrentUser() user: any,
    @Body() dto: CreatePaymobPaymentDto
  ): Promise<any> {
    const order = await this.prisma.order.findUnique({
      where: { id: dto.orderId },
    });

    if (!order) {
      throw new BadRequestException("Order not found");
    }

    if (order.userId !== user.id) {
      throw new BadRequestException("Order does not belong to this user");
    }

    return this.paymobService.createPayment(order, {
      firstName: dto.firstName,
      lastName: dto.lastName,
      email: dto.email,
      phone: dto.phone,
      address: dto.address,
      city: dto.city,
      governorate: dto.governorate,
      apartment: dto.apartment,
      floor: dto.floor,
      building: dto.building,
      postalCode: dto.postalCode,
    });
  }

  @Public()
  @Post("paymob/callback")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Paymob transaction processed webhook" })
  async handleCallback(
    @Body() payload: any,
    @Headers("x-paymob-signature") signature?: string
  ) {
    // The endpoint is unauthenticated because it is called by Paymob, but the
    // service validates the HMAC signature and payment amount/currency.
    return this.paymobService.handleWebhook(payload, signature);
  }

  @Public()
  @Get("paymob/health")
  @ApiOperation({ summary: "Check whether Paymob credentials are configured" })
  health() {
    const apiKey = process.env.PAYMOB_API_KEY;
    const integrationId = process.env.PAYMOB_INTEGRATION_ID;
    const iframeId = process.env.PAYMOB_IFRAME_ID;

    const configured = !!(apiKey && integrationId && iframeId);
    return {
      status: configured ? "ok" : "not_configured",
      message: configured
        ? "Paymob credentials configured"
        : "Paymob credentials missing",
    };
  }
}
