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

    // Extract order ID from payload for webhook event logging
    let extractedOrderId: string | undefined;
    try {
      const dataToExtract = payload?.obj ?? payload;
      const parsedData = typeof dataToExtract === "string" 
        ? JSON.parse(dataToExtract) 
        : dataToExtract;
      
      if (parsedData?.order) {
        extractedOrderId = typeof parsedData.order === "object" 
          ? String(parsedData.order.id || parsedData.order.merchant_order_id || "")
          : String(parsedData.order);
      } else if (parsedData?.merchant_order_id) {
        extractedOrderId = String(parsedData.merchant_order_id);
      }
    } catch (err) {
      // Ignore extraction errors, continue with webhook processing
    }

    // Save webhook event to database for audit trail (async, don't block processing)
    try {
      const prismaAny = this.prisma as any;
      if (prismaAny.webhookEvent && typeof prismaAny.webhookEvent.create === "function") {
        await prismaAny.webhookEvent.create({
          data: {
            provider: "PAYMOB",
            eventType: payload?.type || "PAYMENT_CALLBACK",
            orderId: extractedOrderId || null,
            payload: payload,
            headers: {
              "user-agent": req.headers["user-agent"],
              "content-type": req.headers["content-type"],
              "x-forwarded-for": req.headers["x-forwarded-for"],
            },
          },
        });
      }
    } catch (webhookEventError) {
      // Log error but don't fail webhook processing
      this.logger.warn("Failed to save webhook event to database:", webhookEventError);
    }

    try {
      // Paymob sometimes wraps the payload as { type, obj } and `obj` may be
      // already an object or a JSON string. Extract the actual data first.
      let dataToValidate: any = payload?.obj ?? payload;
      if (typeof dataToValidate === "string") {
        try {
          dataToValidate = JSON.parse(dataToValidate);
        } catch (err) {
          this.logger.debug(
            "Failed to JSON.parse payload.obj; using raw string"
          );
        }
      }

      // Validate HMAC on the ACTUAL data (not the wrapper)
      const skipHmac =
        process.env.PAYMOB_WEBHOOK_ALWAYS_OK === "true" ||
        (process.env.NODE_ENV !== "production" &&
          process.env.PAYMOB_ENFORCE_WEBHOOK !== "true");

      const isValidHmac = skipHmac || this.paymobService.validateHMAC(dataToValidate);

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

      // Use the same dataToValidate for processing
      const callbackData = this.paymobService.processCallback(dataToValidate);

      // Log the raw webhook data for debugging
      this.logger.debug("Webhook callback data:", {
        success: callbackData.success,
        transactionId: callbackData.transactionId,
        orderId: callbackData.orderId,
        rawWebhookData: {
          order: dataToValidate.order,
          id: dataToValidate.id,
          merchant_order_id: dataToValidate.merchant_order_id,
        },
      });

      if (!callbackData.orderId) {
        this.logger.warn("Missing order ID in webhook");
        return res.status(HttpStatus.BAD_REQUEST).json({
          message: "Invalid webhook payload",
        });
      }

      // Build robust matching candidates for Paymob order / merchant order id
      const rawOrderId = String(callbackData.orderId);
      const transactionId = String(callbackData.transactionId);
      
      // Extract Paymob order ID directly from webhook data (may be nested in dataToValidate.order.id)
      let paymobOrderIdFromWebhook: string | undefined;
      if (dataToValidate.order) {
        if (typeof dataToValidate.order === "object" && dataToValidate.order.id) {
          paymobOrderIdFromWebhook = String(dataToValidate.order.id);
        } else if (typeof dataToValidate.order === "string" || typeof dataToValidate.order === "number") {
          paymobOrderIdFromWebhook = String(dataToValidate.order);
        }
      }
      
      const numericId = /^[0-9]+$/.test(rawOrderId)
        ? String(parseInt(rawOrderId, 10))
        : undefined;
      const numericTransactionId = /^[0-9]+$/.test(transactionId)
        ? transactionId
        : undefined;
      const numericPaymobOrderId = paymobOrderIdFromWebhook && /^[0-9]+$/.test(paymobOrderIdFromWebhook)
        ? paymobOrderIdFromWebhook
        : undefined;
      const containsCandidate = rawOrderId
        .replace(/[^0-9A-Za-z-]/g, "")
        .slice(0, 64);

      this.logger.debug(
        `Searching payment for orderId='${rawOrderId}', transactionId='${transactionId}', paymobOrderIdFromWebhook='${paymobOrderIdFromWebhook}', numericId=${numericId}, numericPaymobOrderId=${numericPaymobOrderId}`
      );

      // Find payment by multiple heuristics:
      // 1. Paymob transaction ID (most reliable - unique per transaction)
      // 2. Paymob order ID from webhook (direct from data.order.id)
      // 3. Processed order ID (may be merchant order ID)
      // 4. Merchant order ID (orderNumber match)
      const payment = await this.prisma.payment.findFirst({
        where: {
          OR: [
            // Try transaction ID first (most reliable match - unique per payment)
            ...(numericTransactionId ? [{ paymobTransactionId: numericTransactionId }] : []),
            // Try Paymob order ID from webhook (direct extraction)
            ...(numericPaymobOrderId ? [{ paymobOrderId: numericPaymobOrderId }] : []),
            // Try processed order ID (numeric)
            ...(numericId ? [{ paymobOrderId: numericId }] : []),
            { paymobOrderId: rawOrderId },
            // Try merchant order ID (orderNumber match)
            { order: { orderNumber: rawOrderId } },
            { order: { orderNumber: { contains: containsCandidate } } },
          ],
        },
        include: { order: true },
      });

      if (!payment) {
        this.logger.error(
          `Payment not found for orderId='${callbackData.orderId}', transactionId='${callbackData.transactionId}'`
        );
        this.logger.debug("Search criteria:", {
          rawOrderId,
          transactionId,
          numericId,
          numericTransactionId,
          containsCandidate,
        });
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

      // Save failed webhook event to database for debugging
      try {
        const prismaAny = this.prisma as any;
        if (prismaAny.webhookEvent && typeof prismaAny.webhookEvent.create === "function") {
          await prismaAny.webhookEvent.create({
            data: {
              provider: "PAYMOB",
              eventType: "ERROR",
              orderId: extractedOrderId || null,
              payload: {
                ...payload,
                error: String(error),
                errorStack: error instanceof Error ? error.stack : undefined,
              },
              headers: {
                "user-agent": req.headers["user-agent"],
                "content-type": req.headers["content-type"],
              },
            },
          });
        }
      } catch (webhookEventError) {
        // Ignore if saving failed event also fails
        this.logger.warn("Failed to save error webhook event:", webhookEventError);
      }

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

  /**
   * Simulate payment webhook (DEV ONLY)
   * Used for testing payment flows in development
   */
  @Post("/simulate-webhook")
  async simulateWebhook(
    @Req() req: Request,
    @Res() res: Response,
    @Body() body: { paymentId: string; success: boolean }
  ) {
    // Only allow in development
    if (process.env.NODE_ENV === "production") {
      return res.status(HttpStatus.FORBIDDEN).json({
        message: "Simulation only available in development",
      });
    }

    const { paymentId, success } = body;

    if (!paymentId) {
      return res.status(HttpStatus.BAD_REQUEST).json({
        message: "paymentId is required",
      });
    }

    try {
      // Find payment
      const payment = await this.prisma.payment.findUnique({
        where: { id: paymentId },
        include: { order: true },
      });

      if (!payment) {
        return res.status(HttpStatus.NOT_FOUND).json({
          message: "Payment not found",
        });
      }

      // Prevent duplicate processing
      if (payment.status === "COMPLETED" || payment.status === "FAILED") {
        return res.status(HttpStatus.OK).json({
          message: "Payment already processed",
          paymentId: payment.id,
          currentStatus: payment.status,
        });
      }

      if (success) {
        // Simulate successful payment
        this.logger.log(
          `[DEV] Simulating successful payment: ${payment.id} for order: ${payment.orderId}`
        );

        const result = await this.paymentsService.handlePaymentSuccess({
          paymentId: payment.id,
          paymobTransactionId: `SIM-${Date.now()}`,
          paymobOrderId: payment.paymobOrderId?.toString() || `SIM-${Date.now()}`,
        });

        this.logger.log(
          `[DEV] Payment simulation successful: ${payment.id}, Invoice: ${result.invoice.invoiceNumber}`
        );

        return res.status(HttpStatus.OK).json({
          message: "Payment simulated successfully",
          paymentId: payment.id,
          orderId: payment.orderId,
          status: "COMPLETED",
          invoice: result.invoice,
        });
      } else {
        // Simulate failed payment
        await this.prisma.payment.update({
          where: { id: payment.id },
          data: {
            status: "FAILED",
            paymobTransactionId: `SIM-FAILED-${Date.now()}`,
            hmacValidated: true,
            webhookReceived: true,
            failedAt: new Date(),
            errorMessage: "Simulated payment failure (DEV)",
          },
        });

        // Update order payment status
        await this.prisma.order.update({
          where: { id: payment.orderId },
          data: { paymentStatus: "FAILED" },
        });

        this.logger.log(`[DEV] Payment simulation failed: ${payment.id}`);

        return res.status(HttpStatus.OK).json({
          message: "Payment simulated as failed",
          paymentId: payment.id,
          orderId: payment.orderId,
          status: "FAILED",
        });
      }
    } catch (error) {
      this.logger.error("[DEV] Error simulating payment webhook:", error);
      return res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
        message: "Error simulating webhook",
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
}
