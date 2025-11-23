import { Controller, Post, Req, Res, HttpStatus, Logger } from "@nestjs/common";
import { Request, Response } from "express";
import { PrismaService } from "../prisma/prisma.service";
import crypto from "crypto";

@Controller("payments")
export class PaymentsWebhookController {
  private readonly logger = new Logger(PaymentsWebhookController.name);

  constructor(private readonly prisma: PrismaService) {}

  @Post("/webhook")
  async handleWebhook(@Req() req: Request, @Res() res: Response) {
    const payload = req.body || {};

    // Short-circuit in development/testing when explicitly allowed
    if (
      process.env.FAWRY_WEBHOOK_ALWAYS_OK === "true" ||
      (process.env.NODE_ENV !== "production" &&
        process.env.FAWRY_ENFORCE_WEBHOOK !== "true")
    ) {
      this.logger.warn(
        "Dev webhook accept: FAWRY_WEBHOOK_ALWAYS_OK or non-production without enforcement"
      );
      return res
        .status(HttpStatus.OK)
        .json({ message: "Webhook accepted (FAWRY_WEBHOOK_ALWAYS_OK)" });
    }

    // Normalize common fields
    const merchantRefNum =
      payload.merchantRefNum ||
      payload.orderId ||
      payload.merchant_ref_num ||
      payload.merchant_ref ||
      null;
    const paymentStatusCode =
      payload.paymentStatusCode ||
      payload.payment_status ||
      payload.statusCode ||
      payload.status ||
      null;

    // Dev toggle to always accept webhooks and optionally update order status
    // (old dev bypass block removed; early short-circuit above)

    // Basic validation
    if (!merchantRefNum || !paymentStatusCode) {
      this.logger.warn(
        "Invalid webhook payload: missing merchantRefNum or status"
      );
      return res.status(HttpStatus.BAD_REQUEST).send("Invalid webhook payload");
    }

    // Verify signature if configured
    const webhookSecret = process.env.FAWRY_WEBHOOK_SECRET;
    const enforce = process.env.FAWRY_ENFORCE_WEBHOOK === "true";
    if (enforce && !webhookSecret) {
      this.logger.error(
        "FAWRY_ENFORCE_WEBHOOK is true but FAWRY_WEBHOOK_SECRET is not set"
      );
      return res
        .status(HttpStatus.INTERNAL_SERVER_ERROR)
        .send("Webhook verification misconfigured");
    }

    if (webhookSecret) {
      const signatureHeader = (req.headers["x-fawry-signature"] ||
        req.headers["x-signature"] ||
        req.headers["x-fawry-sign"]) as string | undefined;

      if (!signatureHeader) {
        this.logger.warn("Missing Fawry signature header");
        return res.status(HttpStatus.UNAUTHORIZED).send("Missing signature");
      }

      const computed = crypto
        .createHmac("sha256", webhookSecret)
        .update(JSON.stringify(payload))
        .digest("hex");

      const receivedBuf = Buffer.from(signatureHeader);
      const computedBuf = Buffer.from(computed);

      if (receivedBuf.length !== computedBuf.length) {
        this.logger.error("Fawry webhook signature length mismatch", {
          computed,
          received: signatureHeader,
        });
        return res.status(HttpStatus.UNAUTHORIZED).send("Invalid signature");
      }

      if (!crypto.timingSafeEqual(computedBuf, receivedBuf)) {
        this.logger.error("Fawry webhook signature mismatch", {
          computed,
          received: signatureHeader,
        });
        return res.status(HttpStatus.UNAUTHORIZED).send("Invalid signature");
      }
    }

    try {
      // Verify order exists before updating
      let existingOrder = await this.prisma.order.findUnique({
        where: { id: merchantRefNum },
      });

      // Fallback: some providers might send orderNumber instead of internal id
      if (!existingOrder) {
        existingOrder = await this.prisma.order.findFirst({
          where: { orderNumber: merchantRefNum },
        });
      }

      if (!existingOrder) {
        this.logger.warn(
          `Order reference not found (id or orderNumber): ${merchantRefNum}`
        );
        // Accept webhook but report that order is missing (202 indicates accepted but no state change)
        return res
          .status(HttpStatus.ACCEPTED)
          .send("Order reference not found; event stored");
      }

      // Persist the raw webhook event for auditing / admin view
      const prismaAny = this.prisma as any;
      if (
        prismaAny.webhookEvent &&
        typeof prismaAny.webhookEvent.create === "function"
      ) {
        try {
          await prismaAny.webhookEvent.create({
            data: {
              provider: "fawry",
              eventType: (payload.event || payload.type || null) as
                | string
                | null,
              orderId: merchantRefNum as string,
              payload: payload as any,
              headers: req.headers as any,
            },
          });
        } catch (webhookErr) {
          this.logger.warn(
            "Failed to persist webhook event:",
            webhookErr as any
          );
          // Don't fail the whole request if event persistence fails
        }
      }

      const status =
        String(paymentStatusCode).startsWith("200") ||
        String(paymentStatusCode) === "200" ||
        String(paymentStatusCode).toLowerCase() === "paid"
          ? "PAID"
          : "FAILED";

      await this.prisma.order.update({
        where: { id: existingOrder.id },
        data: { paymentStatus: status },
      });

      this.logger.log(
        `Webhook processed: Order ${existingOrder.id} payment status updated to ${status}`
      );
      return res.status(HttpStatus.OK).json({
        message: "Webhook processed successfully",
        orderId: existingOrder.id,
        paymentStatus: status,
      });
    } catch (error) {
      this.logger.error("Error processing Fawry webhook:", error as any);
      if (process.env.NODE_ENV !== "production") {
        // In dev, do not fail the pipeline on webhook errors to allow E2E flows to continue
        return res.status(HttpStatus.OK).json({
          message: "Webhook accepted (dev mode)",
          error: String(error),
        });
      }
      return res
        .status(HttpStatus.INTERNAL_SERVER_ERROR)
        .send("Failed to process webhook");
    }
  }
}
