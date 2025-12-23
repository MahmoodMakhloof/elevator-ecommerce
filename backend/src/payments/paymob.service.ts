import { Injectable, Logger, BadRequestException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import axios from "axios";
import * as crypto from "crypto";

interface PaymobAuthResponse {
  token: string;
  profile: any;
}

interface PaymobOrderResponse {
  id: number;
  created_at: string;
  delivery_needed: boolean;
  merchant: any;
  collector: any;
  amount_cents: number;
  shipping_data: any;
  currency: string;
  is_payment_locked: boolean;
  merchant_order_id: string;
  wallet_notification: any;
  paid_amount_cents: number;
  notify_user_with_email: boolean;
  items: any[];
  order_url: string;
  commission_fees: number;
  delivery_fees_cents: number;
  delivery_vat_cents: number;
  payment_method: string;
  merchant_staff_tag: any;
  api_source: string;
  data: any;
}

interface PaymobPaymentKeyResponse {
  token: string;
}

@Injectable()
export class PaymobService {
  private readonly logger = new Logger(PaymobService.name);
  private readonly baseUrl = "https://accept.paymob.com/api";

  // Paymob credentials from .env
  private readonly apiKey: string;
  private readonly integrationId: string;
  private readonly iframeId: string;
  private readonly hmacSecret: string;

  constructor(private configService: ConfigService) {
    this.apiKey = this.configService.get<string>("PAYMOB_API_KEY") || "";
    this.integrationId =
      this.configService.get<string>("PAYMOB_INTEGRATION_ID") || "";
    this.iframeId = this.configService.get<string>("PAYMOB_IFRAME_ID") || "";
    this.hmacSecret =
      this.configService.get<string>("PAYMOB_HMAC_SECRET") || "";

    if (!this.apiKey) {
      this.logger.warn(
        "PAYMOB_API_KEY not configured. Paymob integration will not work."
      );
    }
  }

  /**
   * Step 1: Authenticate with Paymob and get auth token
   */
  async authenticate(): Promise<string> {
    try {
      const response = await axios.post<PaymobAuthResponse>(
        `${this.baseUrl}/auth/tokens`,
        { api_key: this.apiKey }
      );

      return response.data.token;
    } catch (error: any) {
      this.logger.error(
        "Paymob authentication failed:",
        error.response?.data || error.message
      );
      throw new BadRequestException(
        "Failed to authenticate with payment provider"
      );
    }
  }

  /**
   * Step 2: Create order (register order with Paymob)
   */
  async createOrder(params: {
    authToken: string;
    merchantOrderId: string;
    amountCents: number;
    currency?: string;
    items?: Array<{
      name: string;
      amount_cents: number;
      description?: string;
      quantity: number;
    }>;
  }): Promise<PaymobOrderResponse> {
    try {
      const response = await axios.post<PaymobOrderResponse>(
        `${this.baseUrl}/ecommerce/orders`,
        {
          auth_token: params.authToken,
          delivery_needed: "false",
          amount_cents: params.amountCents,
          currency: params.currency || "EGP",
          merchant_order_id: params.merchantOrderId,
          items: params.items || [],
        }
      );

      this.logger.log(
        `Paymob order created: ${response.data.id} for merchant order ${params.merchantOrderId}`
      );
      return response.data;
    } catch (error: any) {
      this.logger.error(
        "Paymob order creation failed:",
        error.response?.data || error.message
      );
      throw new BadRequestException("Failed to create payment order");
    }
  }

  /**
   * Step 3: Generate payment key (for iframe)
   */
  async generatePaymentKey(params: {
    authToken: string;
    orderId: number;
    amountCents: number;
    currency?: string;
    billingData: {
      first_name: string;
      last_name: string;
      email: string;
      phone_number: string;
      apartment?: string;
      floor?: string;
      street?: string;
      building?: string;
      city?: string;
      country?: string;
      state?: string;
      postal_code?: string;
    };
  }): Promise<string> {
    try {
      const response = await axios.post<PaymobPaymentKeyResponse>(
        `${this.baseUrl}/acceptance/payment_keys`,
        {
          auth_token: params.authToken,
          amount_cents: params.amountCents,
          expiration: 3600, // 1 hour
          order_id: params.orderId,
          billing_data: params.billingData,
          currency: params.currency || "EGP",
          integration_id: parseInt(this.integrationId),
          lock_order_when_paid: "true",
        }
      );

      this.logger.log(`Payment key generated for order ${params.orderId}`);
      return response.data.token;
    } catch (error: any) {
      const errorDetails = {
        status: error.response?.status,
        data: error.response?.data,
        message: error.message,
        integrationId: this.integrationId,
        amountCents: params.amountCents,
      };
      this.logger.error(
        "Payment key generation failed:",
        JSON.stringify(errorDetails, null, 2)
      );
      throw new BadRequestException(
        `Failed to generate payment key: ${JSON.stringify(error.response?.data || error.message)}`
      );
    }
  }

  /**
   * Get iframe URL for payment
   */
  getIframeUrl(paymentKey: string): string {
    return `https://accept.paymob.com/api/acceptance/iframes/${this.iframeId}?payment_token=${paymentKey}`;
  }

  /**
   * Validate HMAC signature from Paymob callback/webhook
   */
  validateHMAC(data: any): boolean {
    if (!this.hmacSecret) {
      this.logger.warn(
        "HMAC validation skipped - PAYMOB_HMAC_SECRET not configured"
      );
      return true; // Allow in dev mode
    }

    try {
      const {
        amount_cents,
        created_at,
        currency,
        error_occured,
        has_parent_transaction,
        id,
        integration_id,
        is_3d_secure,
        is_auth,
        is_capture,
        is_refunded,
        is_standalone_payment,
        is_voided,
        order,
        owner,
        pending,
        source_data_pan,
        source_data_sub_type,
        source_data_type,
        success,
        hmac,
      } = data;

      this.logger.log("Validating HMAC with data:", {
        amount_cents,
        created_at,
        currency,
        error_occured,
        has_parent_transaction,
        id,
        integration_id,
        is_3d_secure,
        is_auth,
        is_capture,
        is_refunded,
        is_standalone_payment,
        is_voided,
        order,
        owner,
        pending,
        source_data_pan,
        source_data_sub_type,
        source_data_type,
        success,
        hmac_present: !!hmac,
      });

      // Concatenate fields in exact order as per Paymob documentation
      const concatenatedString = [
        amount_cents,
        created_at,
        currency,
        error_occured,
        has_parent_transaction,
        id,
        integration_id,
        is_3d_secure,
        is_auth,
        is_capture,
        is_refunded,
        is_standalone_payment,
        is_voided,
        order?.id || order,
        owner,
        pending,
        source_data_pan,
        source_data_sub_type,
        source_data_type,
        success,
      ].join("");

      const computedHmac = crypto
        .createHmac("sha512", this.hmacSecret)
        .update(concatenatedString)
        .digest("hex");

      const isValid = computedHmac === hmac;

      if (!isValid) {
        this.logger.error("HMAC validation failed", {
          received: hmac,
          computed: computedHmac,
          concatenated: concatenatedString,
        });
      }

      return isValid;
    } catch (error) {
      this.logger.error("HMAC validation error:", error);
      return false;
    }
  }

  /**
   * Process Paymob callback/webhook data
   */
  processCallback(data: any): {
    success: boolean;
    transactionId: string;
    orderId: string;
    amountCents: number;
    currency: string;
    paymentMethod: string;
    errorMessage?: string;
  } {
    // Defensive extraction for different payload shapes observed from Paymob
    const success = data.success === "true" || data.success === true;
    const transactionId =
      data.id?.toString() || data.transaction_id?.toString();

    // Order ID can appear in multiple locations depending on the webhook shape
    let orderId: any = undefined;
    if (data.order) {
      // data.order may be an object or a string
      if (typeof data.order === "object") {
        orderId =
          data.order.merchant_order_id || data.order.id || data.order.order_id;
      } else if (typeof data.order === "string") {
        orderId = data.order;
      }
    }
    orderId =
      orderId ||
      data.merchant_order_id ||
      data.merchantOrderId ||
      data.order_id ||
      data.orderId;
    if (orderId !== undefined && orderId !== null) {
      orderId = String(orderId).trim();
    }

    const amountCents =
      parseInt(data.amount_cents) || parseInt(data.paid_amount_cents) || 0;
    const currency = data.currency || "EGP";
    const paymentMethod =
      data.source_data?.type || data.payment_method || "unknown";
    const errorMessage = data.error_occured
      ? data.data?.message || "Payment failed"
      : undefined;

    // Log suspicious short orderIds for debugging
    if (this.logger && orderId && String(orderId).length < 3) {
      this.logger.debug(
        `processCallback: extracted unusually short orderId='${orderId}' from payload keys=${Object.keys(data).join(",")}`
      );
    }

    return {
      success,
      transactionId,
      orderId,
      amountCents,
      currency,
      paymentMethod,
      errorMessage,
    };
  }

  /**
   * Full payment flow: authenticate → create order → generate key → get iframe URL
   */
  async initiatePayment(params: {
    merchantOrderId: string;
    amountCents: number;
    currency?: string;
    billingData: {
      first_name: string;
      last_name: string;
      email: string;
      phone_number: string;
      apartment?: string;
      floor?: string;
      street?: string;
      building?: string;
      city?: string;
      country?: string;
      state?: string;
      postal_code?: string;
    };
    items?: Array<{
      name: string;
      amount_cents: number;
      description?: string;
      quantity: number;
    }>;
  }): Promise<{
    paymobOrderId: number;
    paymentKey: string;
    iframeUrl: string;
  }> {
    // Step 1: Authenticate
    const authToken = await this.authenticate();

    // Step 2: Create order
    const order = await this.createOrder({
      authToken,
      merchantOrderId: params.merchantOrderId,
      amountCents: params.amountCents,
      currency: params.currency,
      items: params.items,
    });

    // Step 3: Generate payment key
    const paymentKey = await this.generatePaymentKey({
      authToken,
      orderId: order.id,
      amountCents: params.amountCents,
      currency: params.currency,
      billingData: params.billingData,
    });

    // Step 4: Get iframe URL
    const iframeUrl = this.getIframeUrl(paymentKey);

    return {
      paymobOrderId: order.id,
      paymentKey,
      iframeUrl,
    };
  }

  /**
   * Diagnostic: Check Paymob configuration and test payment flow
   */
  async diagnoseConfiguration(): Promise<any> {
    const config = {
      hasApiKey: !!this.apiKey,
      hasIntegrationId: !!this.integrationId,
      hasIframeId: !!this.iframeId,
      hasHmacSecret: !!this.hmacSecret,
      integrationId: this.integrationId,
      iframeId: this.iframeId,
    };

    try {
      // Test authentication
      const authToken = await this.authenticate();
      config["authSuccess"] = true;

      // Test order creation
      const testOrder = await this.createOrder({
        authToken,
        merchantOrderId: `DIAG-${Date.now()}`,
        amountCents: 1000,
        currency: "EGP",
        items: [{ name: "Test Item", amount_cents: 1000, quantity: 1 }],
      });
      config["orderSuccess"] = true;
      config["orderId"] = testOrder.id;

      // Test payment key generation with minimal valid data
      const paymentKey = await this.generatePaymentKey({
        authToken,
        orderId: testOrder.id,
        amountCents: 1000,
        currency: "EGP",
        billingData: {
          first_name: "Test",
          last_name: "User",
          email: "test@paymob.com",
          phone_number: "01000000000",
          street: "Test Street",
          city: "Cairo",
          country: "EG",
          apartment: "NA",
          floor: "NA",
          building: "NA",
        },
      });
      config["paymentKeySuccess"] = true;
      config["iframeUrl"] = this.getIframeUrl(paymentKey);

      return { success: true, config };
    } catch (error: any) {
      return {
        success: false,
        config,
        error: {
          message: error.message,
          response: error.response?.data,
          status: error.response?.status,
        },
      };
    }
  }
}
