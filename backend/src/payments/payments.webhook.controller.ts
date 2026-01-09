import {
  Controller,
  Post,
  Get,
  Req,
  Res,
  Body,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import { Request, Response } from "express";
import { PrismaService } from "../prisma/prisma.service";
import { PaymentsService } from "./payments.service";

@Controller("payments")
export class PaymentsWebhookController {
  private readonly logger = new Logger(PaymentsWebhookController.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly paymentsService: PaymentsService
  ) {}

  /**
   * Payment webhook handler (removed - no online payments)
   */
  @Post("/webhook/paymob")
  async handlePaymobWebhook(@Req() req: Request, @Res() res: Response) {
    return res.status(HttpStatus.NOT_FOUND).json({
      message: "Online payments are not supported",
    });
  }

  /**
   * Payment callback handler (removed - no online payments)
   */
  @Get("/callback/paymob")
  @Post("/callback/paymob")
  async handlePaymobCallback(@Req() req: Request, @Res() res: Response) {
    return res.status(HttpStatus.NOT_FOUND).json({
      message: "Online payments are not supported",
    });
  }

  /**
   * Legacy webhook (removed - no online payments)
   */
  @Post("/webhook")
  async handleWebhook(@Req() req: Request, @Res() res: Response) {
    return res.status(HttpStatus.NOT_FOUND).json({
      message: "Online payments are not supported",
    });
  }

  /**
   * Simulate payment webhook (removed - no online payments)
   */
  @Post("/simulate-webhook")
  async simulateWebhook(
    @Req() req: Request,
    @Res() res: Response,
    @Body() body: { paymentId: string; success: boolean }
  ) {
    return res.status(HttpStatus.NOT_FOUND).json({
      message: "Online payments are not supported",
    });
  }
}
