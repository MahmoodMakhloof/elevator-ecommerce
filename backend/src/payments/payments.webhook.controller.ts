import {
  Controller,
  Post,
  Get,
  Req,
  Res,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import { Request, Response } from "express";
import { PrismaService } from "../prisma/prisma.service";
import { PaymobService } from "./paymob.service";
import { PaymentsService } from "./payments.service";

@Controller("payments")
export class PaymentsWebhookController {
  private readonly logger = new Logger(PaymentsWebhookController.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly paymobService: PaymobService,
    private readonly paymentsService: PaymentsService
  ) {}

  /**
   * Paymob Webhook Handler
   * Called by Paymob after payment completion
   */
  @Post("/webhook/paymob")
  async handlePaymobWebhook(@Req() req: Request, @Res() res: Response) {
    const payload = req.body || {};

    this.logger.log("Paymob webhook received");
    this.logger.debug(`Webhook payload: ${JSON.stringify(payload)}`);

    try {
      // Validate HMAC (skip in dev mode if configured)
      const skipHmac =
        process.env.PAYMOB_WEBHOOK_ALWAYS_OK === "true" ||
        (process.env.NODE_ENV !== "production" &&
          process.env.PAYMOB_ENFORCE_WEBHOOK !== "true");

      const isValidHmac = skipHmac || this.paymobService.validateHMAC(payload);

      if (!isValidHmac) {
        this.logger.error("Invalid HMAC signature");
        return res.status(HttpStatus.UNAUTHORIZED).json({
          message: "Invalid signature",
        });
      }

      if (skipHmac) {
        this.logger.warn(
          "HMAC validation skipped (dev mode) - processing webhook anyway"
        );
      }

      // Paymob sometimes wraps the payload as { type, obj } and `obj` may be
      // already an object or a JSON string. Prefer the inner `obj` when present
      // and parse it if necessary.
      this.logger.debug(
        `Incoming Content-Type: ${req.headers["content-type"]}`
      );
      let dataToProcess: any = payload?.obj ?? payload;
      if (typeof dataToProcess === "string") {
        try {
          dataToProcess = JSON.parse(dataToProcess);
        } catch (err) {
          this.logger.debug(
            "Failed to JSON.parse payload.obj; using raw string"
          );
        }
      }

      // Process callback data
      const callbackData = this.paymobService.processCallback(dataToProcess);

      if (!callbackData.orderId) {
        this.logger.warn("Missing order ID in webhook");
        return res.status(HttpStatus.BAD_REQUEST).json({
          message: "Invalid webhook payload",
        });
      }

      // Build robust matching candidates for Paymob order / merchant order id
      const rawOrderId = String(callbackData.orderId);
      const numericId = /^[0-9]+$/.test(rawOrderId)
        ? String(parseInt(rawOrderId, 10))
        : undefined;
      const containsCandidate = rawOrderId
        .replace(/[^0-9A-Za-z-]/g, "")
        .slice(0, 64);

      this.logger.debug(
        `Searching payment for orderId='${rawOrderId}', numericId=${numericId}, contains='${containsCandidate}'`
      );

      // Find payment by multiple heuristics: exact paymobOrderId, numeric paymob id,
      // exact order.orderNumber, or contains match on order.orderNumber
      const payment = await this.prisma.payment.findFirst({
        where: {
          OR: [
            { paymobOrderId: rawOrderId },
            ...(numericId ? [{ paymobOrderId: numericId }] : []),
            { order: { orderNumber: rawOrderId } },
            { order: { orderNumber: { contains: containsCandidate } } },
          ],
        },
        include: { order: true },
      });

      if (!payment) {
        this.logger.error(
          `Payment not found for order: ${callbackData.orderId}`
        );
        return res.status(HttpStatus.NOT_FOUND).json({
          message: "Payment not found",
        });
      }

      // Prevent duplicate processing
      if (payment.status === "COMPLETED" || payment.status === "FAILED") {
        this.logger.warn(`Payment already processed: ${payment.id}`);
        return res.status(HttpStatus.OK).json({
          message: "Payment already processed",
        });
      }

      // Update payment and process based on status
      if (callbackData.success) {
        this.logger.log(
          `Processing successful payment: ${payment.id} for order: ${payment.orderId}`
        );

        // Use the new handlePaymentSuccess method
        const result = await this.paymentsService.handlePaymentSuccess({
          paymentId: payment.id,
          paymobTransactionId: callbackData.transactionId,
          paymobOrderId: callbackData.orderId,
        });

        this.logger.log(
          `Payment webhook processed successfully: ${payment.id}, Invoice: ${result.invoice.invoiceNumber}`
        );
      } else {
        // Handle failed payment
        await this.prisma.payment.update({
          where: { id: payment.id },
          data: {
            status: "FAILED",
            paymobTransactionId: callbackData.transactionId,
            paymentMethod: callbackData.paymentMethod,
            hmacValidated: true,
            webhookReceived: true,
            webhookData: payload,
            failedAt: new Date(),
            errorMessage: callbackData.errorMessage,
          },
        });

        // Update order payment status
        await this.prisma.order.update({
          where: { id: payment.orderId },
          data: { paymentStatus: "FAILED" },
        });

        this.logger.error(
          `Payment failed: ${payment.id} - ${callbackData.errorMessage}`
        );
      }

      return res.status(HttpStatus.OK).json({
        message: "Webhook processed successfully",
        paymentId: payment.id,
        status: callbackData.success ? "COMPLETED" : "FAILED",
      });
    } catch (error) {
      this.logger.error("Error processing Paymob webhook:", error);

      if (process.env.NODE_ENV !== "production") {
        return res.status(HttpStatus.OK).json({
          message: "Webhook accepted (dev mode)",
          error: String(error),
        });
      }

      return res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
        message: "Webhook processing failed",
      });
    }
  }

  /**
   * Paymob Callback Handler (client redirect)
   * Called when user is redirected back from payment page
   */
  // Paymob typically redirects the user with a GET + query params.
  // We support both GET and POST for resilience.
  @Get("/callback/paymob")
  @Post("/callback/paymob")
  async handlePaymobCallback(@Req() req: Request, @Res() res: Response) {
    const payload = Object.keys(req.query).length ? req.query : req.body || {};

    this.logger.log(
      `Paymob callback received method=${req.method} queryKeys=${Object.keys(req.query).join(",")}`
    );
    this.logger.debug(`Callback raw payload: ${JSON.stringify(payload)}`);

    try {
      const callbackData = this.paymobService.processCallback(payload);
      this.logger.log(
        `Callback parsed success=${callbackData.success} orderId=${callbackData.orderId} tx=${callbackData.transactionId}`
      );

      // Robust lookup similar to webhook handler
      const rawOrderId = String(callbackData.orderId ?? "");
      const numericId = /^[0-9]+$/.test(rawOrderId)
        ? String(parseInt(rawOrderId, 10))
        : undefined;
      const containsCandidate = rawOrderId
        .replace(/[^0-9A-Za-z-]/g, "")
        .slice(0, 64);
      this.logger.debug(
        `Callback: searching payment for orderId='${rawOrderId}', numericId=${numericId}, contains='${containsCandidate}'`
      );

      const payment = await this.prisma.payment.findFirst({
        where: {
          OR: [
            { paymobOrderId: rawOrderId },
            ...(numericId ? [{ paymobOrderId: numericId }] : []),
            { order: { orderNumber: rawOrderId } },
            { order: { orderNumber: { contains: containsCandidate } } },
          ],
        },
      });

      if (payment) {
        // Update callback received flag
        await this.prisma.payment.update({
          where: { id: payment.id },
          data: {
            callbackReceived: true,
            callbackData: payload,
          },
        });
      }

      // Redirect to frontend with status
      const frontendUrl = process.env.FRONTEND_URL || "https://montralifts.com/marketplace" || "http://localhost:3001";
      const redirectUrl = callbackData.success
        ? `${frontendUrl}/checkout/complete?payment=${payment?.id}&success=true`
        : `${frontendUrl}/checkout/complete?payment=${payment?.id}&success=false`;
      this.logger.log(`Redirecting user to ${redirectUrl}`);

      return res.redirect(redirectUrl);
    } catch (error) {
      this.logger.error("Error processing Paymob callback:", error);
      const frontendUrl = process.env.FRONTEND_URL || "https://montralifts.com/marketplace" || "http://localhost:3001";
      return res.redirect(`${frontendUrl}/payment/error`);
    }
  }

  /**
   * Legacy Fawry webhook (for backward compatibility)
   * @deprecated Use /webhook/paymob instead
   */
  @Post("/webhook")
  async handleWebhook(@Req() req: Request, @Res() res: Response) {
    this.logger.warn("Legacy Fawry webhook called - redirecting to Paymob");
    return this.handlePaymobWebhook(req, res);
  }
}
