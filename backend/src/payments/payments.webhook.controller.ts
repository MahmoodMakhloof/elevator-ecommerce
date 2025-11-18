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
      // Persist the raw webhook event for auditing / admin view
      const prismaAny = this.prisma as any;
      if (
        prismaAny.webhookEvent &&
        typeof prismaAny.webhookEvent.create === "function"
      ) {
        await prismaAny.webhookEvent.create({
          data: {
            provider: "fawry",
            eventType: (payload.event || payload.type || null) as string | null,
            orderId: merchantRefNum as string,
            payload: payload as any,
            headers: req.headers as any,
          },
        });
      } else {
        this.logger.warn(
          "Prisma client does not expose webhookEvent model (client may be out of date). Skipping webhookEvent persistence."
        );
      }

      const status =
        String(paymentStatusCode).startsWith("200") ||
        String(paymentStatusCode) === "200" ||
        String(paymentStatusCode).toLowerCase() === "paid"
          ? "PAID"
          : "FAILED";

      await this.prisma.order.update({
        where: { id: merchantRefNum },
        data: { paymentStatus: status },
      });

      return res.status(HttpStatus.OK).send("Webhook processed successfully");
    } catch (error) {
      this.logger.error("Error processing Fawry webhook:", error as any);
      return res
        .status(HttpStatus.INTERNAL_SERVER_ERROR)
        .send("Failed to process webhook");
    }
  }
}
