import {
  Injectable,
  BadRequestException,
  InternalServerErrorException,
  Logger,
  Inject,
  forwardRef,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Cron, CronExpression } from "@nestjs/schedule";
import axios from "axios";
import { createHmac, randomUUID } from "crypto";
import { PrismaService } from "../prisma/prisma.service";
import { CronLockService } from "../common/cron-lock.service";
import { OrdersService } from "../orders/orders.service";
import { toNumber } from "../common/money.util";
import { Order, PaymentMethod, PaymentStatus } from "@prisma/client";

interface BillingData {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  governorate?: string;
  apartment?: string;
  floor?: string;
  building?: string;
  postalCode?: string;
}

interface CreatePaymobPaymentResult {
  iframeUrl: string;
  paymobOrderId: number;
  paymentToken: string;
  transactionId: string;
}

@Injectable()
export class PaymobService {
  private readonly logger = new Logger(PaymobService.name);
  private readonly baseUrl = "https://accept.paymob.com/api";

  constructor(
    private prisma: PrismaService,
    private config: ConfigService,
    @Inject(forwardRef(() => OrdersService))
    private ordersService: OrdersService,
    private cronLock: CronLockService
  ) {}

  private get apiKey() {
    return this.config.get<string>("PAYMOB_API_KEY") || "";
  }

  private get integrationId() {
    return this.config.get<string>("PAYMOB_INTEGRATION_ID") || "";
  }

  private get iframeId() {
    return this.config.get<string>("PAYMOB_IFRAME_ID") || "";
  }

  private get hmacSecret() {
    return this.config.get<string>("PAYMOB_HMAC_SECRET") || "";
  }

  private get webhookEnforced() {
    // When true (default), a configured HMAC secret is mandatory and signatures
    // must match. Set to false only during local integration testing without a
    // real Paymob secret.
    const value = this.config.get<string | boolean>("PAYMOB_ENFORCE_WEBHOOK");
    if (value === undefined || value === null) return true;
    return String(value).toLowerCase() !== "false";
  }

  private requireConfig() {
    if (!this.apiKey || !this.integrationId || !this.iframeId) {
      throw new InternalServerErrorException(
        "Paymob is not configured. Set PAYMOB_API_KEY, PAYMOB_INTEGRATION_ID and PAYMOB_IFRAME_ID."
      );
    }
  }

  /**
   * Create a Paymob card-payment intent for an existing order and return the
   * iframe URL the client should load.
   */
  async createPayment(
    order: Order,
    billingData: BillingData
  ): Promise<CreatePaymobPaymentResult> {
    this.requireConfig();

    if (order.paymentStatus === PaymentStatus.PAID) {
      throw new BadRequestException("Order is already paid");
    }

    // Enforce a single active payment intent per order so the webhook always has
    // a unique expected amount and cannot mark multiple intents paid at once.
    const existingPending = await this.prisma.paymentTransaction.findFirst({
      where: { orderId: order.id, status: "PENDING" },
    });
    if (existingPending) {
      throw new BadRequestException("An active payment intent already exists for this order");
    }

    const amountCents = Math.round(toNumber(order.total) * 100);
    if (amountCents <= 0) {
      throw new BadRequestException("Order total must be greater than zero");
    }

    const authToken = await this.authenticate();
    const paymobOrderId = await this.registerOrder(
      authToken,
      amountCents,
      order.orderNumber,
      order.id
    );

    const paymentToken = await this.requestPaymentKey(
      authToken,
      paymobOrderId,
      amountCents,
      billingData
    );

    const transactionId = `ptx-${randomUUID()}`;

    await this.prisma.paymentTransaction.create({
      data: {
        id: transactionId,
        orderId: order.id,
        paymobOrderId,
        amountCents,
        currency: order.currency || "EGP",
        status: "PENDING",
        paymentMethod: "CARD",
      },
    });

    const iframeUrl = `${this.baseUrl}/acceptance/iframes/${this.iframeId}?payment_token=${paymentToken}`;

    return {
      iframeUrl,
      paymobOrderId,
      paymentToken,
      transactionId,
    };
  }

  /**
   * Handle the Paymob transaction-processed callback (server-to-server webhook).
   * Idempotent: repeated calls for the same transaction are ignored.
   *
   * Security:
   *   - Verifies the HMAC-SHA512 signature when PAYMOB_HMAC_SECRET is set.
   *   - Validates that amount_cents and currency match the order.
   *   - Rejects callbacks that fail validation unless PAYMOB_ENFORCE_WEBHOOK=false.
   */
  async handleWebhook(
    payload: any,
    signature?: string
  ): Promise<{ success: boolean; message: string }> {
    const obj = payload?.obj;
    if (!obj) {
      throw new BadRequestException("Missing Paymob callback object");
    }

    const paymobTransactionId = obj.id;
    const paymobOrderId = obj.order?.id;
    const merchantOrderId = obj.order?.merchant_order_id;
    const success = obj.success === true;
    const amountCents = obj.amount_cents;
    const currency = obj.currency;

    if (!merchantOrderId) {
      throw new BadRequestException("Missing merchant order id");
    }

    // HMAC verification. The signature may arrive in the header, the top-level
    // payload, or nested inside obj (depending on Paymob integration version).
    if (this.webhookEnforced) {
      if (!this.hmacSecret) {
        throw new UnauthorizedException(
          "Paymob webhook HMAC secret is not configured"
        );
      }
      const providedHmac = signature || payload?.hmac || obj?.hmac;
      if (!providedHmac) {
        throw new UnauthorizedException("Missing Paymob HMAC signature");
      }
      const computedHmac = this.computeHmac(obj);
      if (!this.timingSafeCompare(providedHmac, computedHmac)) {
        throw new UnauthorizedException("Invalid Paymob HMAC signature");
      }
    }

    const order = await this.prisma.order.findUnique({
      where: { id: merchantOrderId },
    });

    if (!order) {
      throw new BadRequestException("Order not found");
    }

    // Idempotency: already paid.
    if (order.paymentStatus === PaymentStatus.PAID) {
      return { success: true, message: "Order already paid" };
    }

    // Validate amount and currency to prevent price tampering.
    const expectedAmountCents = Math.round(toNumber(order.total) * 100);
    if (typeof amountCents !== "number" || amountCents !== expectedAmountCents) {
      throw new BadRequestException(
        `Payment amount mismatch: expected ${expectedAmountCents} cents, received ${amountCents}`
      );
    }

    const expectedCurrency = order.currency || "EGP";
    if (currency && currency !== expectedCurrency) {
      throw new BadRequestException(
        `Payment currency mismatch: expected ${expectedCurrency}, received ${currency}`
      );
    }

    await this.prisma.paymentTransaction.updateMany({
      where: {
        orderId: order.id,
        paymobOrderId: paymobOrderId || undefined,
        status: "PENDING",
      },
      data: {
        paymobTransactionId,
        status: success ? "PAID" : "FAILED",
        payload: payload as any,
      },
    });

    if (!success) {
      return { success: false, message: "Payment failed or cancelled" };
    }

    // Fulfill the paid order atomically.
    await this.prisma.$transaction(async (tx) => {
      await tx.order.update({
        where: { id: order.id },
        data: {
          paymentStatus: PaymentStatus.PAID,
          status: "CONFIRMED",
          paymentMethod: PaymentMethod.CARD,
        },
      });

      // Update any open PENDING transaction for this order to PAID.
      await tx.paymentTransaction.updateMany({
        where: {
          orderId: order.id,
          status: { not: "PAID" },
        },
        data: {
          paymobTransactionId,
          status: "PAID",
          payload: payload as any,
        },
      });
    });

    // Release supplier assignment, invoices and notifications.
    try {
      await this.ordersService.releasePaidOrder(order.id);
    } catch (err) {
      this.logger.error(
        `Failed to release fulfillment after Paymob payment for order ${order.id}:`
      );
    }

    return { success: true, message: "Payment confirmed" };
  }

  private async authenticate(): Promise<string> {
    try {
      const res = await axios.post(`${this.baseUrl}/auth/tokens`, {
        api_key: this.apiKey,
      });
      return res.data.token;
    } catch (error: any) {
      this.logger.error(
        "Paymob auth failed:",
        error.response?.data || error.message
      );
      throw new InternalServerErrorException("Could not authenticate with Paymob");
    }
  }

  private async registerOrder(
    authToken: string,
    amountCents: number,
    orderNumber: string,
    merchantOrderId: string
  ): Promise<number> {
    try {
      const res = await axios.post(`${this.baseUrl}/ecommerce/orders`, {
        auth_token: authToken,
        delivery_needed: false,
        amount_cents: amountCents,
        currency: "EGP",
        merchant_order_id: merchantOrderId,
        items: [
          {
            name: `Order ${orderNumber}`,
            amount_cents: amountCents,
            description: `Montra Lifts order ${orderNumber}`,
            quantity: 1,
          },
        ],
      });
      return res.data.id;
    } catch (error: any) {
      this.logger.error(
        "Paymob order registration failed:",
        error.response?.data || error.message
      );
      throw new InternalServerErrorException("Could not register order with Paymob");
    }
  }

  private async requestPaymentKey(
    authToken: string,
    paymobOrderId: number,
    amountCents: number,
    billingData: BillingData
  ): Promise<string> {
    const normalizedPhone = this.normalizePhone(billingData.phone);

    try {
      const res = await axios.post(`${this.baseUrl}/acceptance/payment_keys`, {
        auth_token: authToken,
        amount_cents: amountCents,
        expiration: 3600,
        order_id: paymobOrderId,
        billing_data: {
          first_name: billingData.firstName || "Customer",
          last_name: billingData.lastName || "",
          email: billingData.email,
          phone_number: normalizedPhone,
          street: billingData.address || "NA",
          city: billingData.city || "Cairo",
          country: "EG",
          apartment: billingData.apartment || "1",
          floor: billingData.floor || "1",
          building: billingData.building || "1",
          postal_code: billingData.postalCode || "11511",
          state: billingData.governorate || billingData.city || "Cairo",
        },
        currency: "EGP",
        integration_id: parseInt(this.integrationId, 10),
        lock_order_when_paid: false,
      });
      return res.data.token;
    } catch (error: any) {
      this.logger.error(
        "Paymob payment key failed:",
        error.response?.data || error.message
      );
      throw new InternalServerErrorException(
        error.response?.data?.message || "Could not generate Paymob payment key"
      );
    }
  }

  private normalizePhone(phone: string): string {
    const digits = phone.replace(/\D/g, "");
    if (digits.startsWith("20") && digits.length === 12) {
      return digits.slice(2);
    }
    if (digits.startsWith("2") && digits.length === 11) {
      return "0" + digits.slice(1);
    }
    if (digits.startsWith("1") && digits.length === 10) {
      return "0" + digits;
    }
    if (digits.startsWith("0") && digits.length === 11) {
      return digits;
    }
    return digits;
  }

  /**
   * Reconciliation: cancel card orders that have been pending payment for more
   * than 24 hours. This prevents abandoned checkout sessions from clogging the
   * pending queue and frees any held supplier listings.
   */
  @Cron(CronExpression.EVERY_HOUR)
  async cancelStaleCardOrders() {
    return this.cronLock.withLock("cancel-stale-card-orders", 30 * 60_000, () =>
      this.cancelStaleCardOrdersLocked(),
    );
  }

  private async cancelStaleCardOrdersLocked() {
    const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);

    try {
      const staleOrders = await this.prisma.order.findMany({
        where: {
          paymentMethod: PaymentMethod.CARD,
          paymentStatus: PaymentStatus.PENDING,
          status: "PENDING",
          createdAt: { lt: cutoff },
        },
        select: { id: true, orderNumber: true, userId: true },
      });

      for (const order of staleOrders) {
        await this.prisma.$transaction([
          this.prisma.order.update({
            where: { id: order.id },
            data: {
              status: "CANCELLED",
              paymentStatus: PaymentStatus.FAILED,
            },
          }),
          this.prisma.paymentTransaction.updateMany({
            where: { orderId: order.id, status: "PENDING" },
            // Documented status set is PENDING | PAID | FAILED | CANCELLED —
            // keep the spelling consistent with OrderStatus.CANCELLED.
            data: { status: "CANCELLED" },
          }),
        ]);

        // Release any checkout stock reservations so stale card orders don't
        // permanently block inventory.
        try {
          await this.ordersService.releaseCheckoutReservations(order.id);
        } catch (err) {
          this.logger.error(
            `Failed to release stock reservations for stale order ${order.id}:`
          );
        }

        try {
          await this.prisma.notification.create({
            data: {
              userId: order.userId,
              title: "Order cancelled",
              message: `Order ${order.orderNumber} was cancelled because payment was not completed within 24 hours.`,
              type: "ORDER" as any,
              metadata: { orderId: order.id },
            },
          });
        } catch (err) {
          this.logger.error(
            `Failed to notify user about stale order ${order.id}`,
            err
          );
        }
      }

      if (staleOrders.length > 0) {
        this.logger.log(`Cancelled ${staleOrders.length} stale card order(s)`);
      }
    } catch (err) {
      this.logger.error("Stale card order reconciliation failed", err);
    }
  }

  /**
   * Build the concatenated string Paymob uses for HMAC signatures.
   * The exact field list varies by integration; this is the documented Accept
   * v1 callback order. If Paymob changes the order, update PAYMOB_HMAC_FIELDS.
   */
  private buildHmacString(obj: any): string {
    const pieces = [
      obj.amount_cents,
      obj.created_at,
      obj.currency,
      obj.error_occured,
      obj.has_parent_transaction,
      obj.id,
      obj.integration_id,
      obj.is_3d_secure,
      obj.is_auth,
      obj.is_capture,
      obj.is_refunded,
      obj.is_standalone_payment,
      obj.is_voided,
      obj.order?.id,
      obj.owner,
      obj.pending,
      obj.source_data?.pan,
      obj.source_data?.sub_type,
      obj.source_data?.type,
      obj.success,
    ];
    return pieces.map((p) => (p === undefined || p === null ? "" : String(p))).join("");
  }

  private computeHmac(obj: any): string {
    const hmacString = this.buildHmacString(obj);
    return createHmac("sha512", this.hmacSecret).update(hmacString).digest("hex");
  }

  private timingSafeCompare(a: string, b: string): boolean {
    const bufA = Buffer.from(a, "utf8");
    const bufB = Buffer.from(b, "utf8");
    if (bufA.length !== bufB.length) {
      return false;
    }
    return require("crypto").timingSafeEqual(bufA, bufB);
  }
}
