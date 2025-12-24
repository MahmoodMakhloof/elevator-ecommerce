import { Injectable, Logger, BadRequestException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import axios from "axios";
import * as crypto from "crypto";

/**
 * ============================================================================
 * PAYMOB INTEGRATION SERVICE
 * ============================================================================
 * 
 * This service handles all Paymob payment gateway integrations for Egypt.
 * 
 * PAYMOB PAYMENT FLOW:
 * ====================
 * 1. authenticate()      - Get auth token from Paymob (valid for 1 hour)
 * 2. createOrder()       - Register order with Paymob, get paymob_order_id
 * 3. generatePaymentKey() - Get payment key for iframe (valid for 1 hour)
 * 4. getIframeUrl()      - Build iframe URL for customer payment
 * 5. Customer completes payment in iframe
 * 6. Paymob sends:
 *    - Webhook (POST to /payments/webhook/paymob) - Server-to-server notification
 *    - Callback (GET to /payments/callback/paymob) - Browser redirect
 * 7. validateHMAC()      - Verify signature to ensure data integrity
 * 
 * ENVIRONMENT VARIABLES REQUIRED:
 * ===============================
 * - PAYMOB_API_KEY        : Your Paymob API key (from dashboard > Settings > API)
 * - PAYMOB_INTEGRATION_ID : Card payment integration ID (from dashboard > Integrations)
 * - PAYMOB_IFRAME_ID      : Iframe ID for card payments (from dashboard > iframes)
 * - PAYMOB_HMAC_SECRET    : HMAC secret for signature validation (from dashboard > Settings)
 * 
 * PAYMOB API ENDPOINTS USED:
 * ==========================
 * - POST /api/auth/tokens              - Authentication
 * - POST /api/ecommerce/orders         - Order registration
 * - POST /api/acceptance/payment_keys  - Payment key generation
 * 
 * HMAC VALIDATION:
 * ================
 * Paymob uses HMAC-SHA512 to sign callback/webhook data. The signature is computed
 * by concatenating specific fields in a specific order, then hashing with the secret.
 * 
 * Fields concatenated (IN THIS EXACT ORDER):
 * amount_cents, created_at, currency, error_occured, has_parent_transaction,
 * id, integration_id, is_3d_secure, is_auth, is_capture, is_refunded,
 * is_standalone_payment, is_voided, order.id, owner, pending,
 * source_data.pan, source_data.sub_type, source_data.type, success
 * 
 * @see https://docs.paymob.com/docs/accept-standard-redirect
 * @see https://docs.paymob.com/docs/hmac-calculation
 * ============================================================================
 */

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

/**
 * Interface for normalized HMAC data - handles both webhook (nested) and callback (flat) formats
 */
interface HmacData {
  amount_cents: string | number;
  created_at: string;
  currency: string;
  error_occured: string | boolean;
  has_parent_transaction: string | boolean;
  id: string | number;
  integration_id: string | number;
  is_3d_secure: string | boolean;
  is_auth: string | boolean;
  is_capture: string | boolean;
  is_refunded: string | boolean;
  is_standalone_payment: string | boolean;
  is_voided: string | boolean;
  order: string | number | { id: string | number; merchant_order_id?: string };
  owner: string | number;
  pending: string | boolean;
  source_data_pan?: string;
  source_data_sub_type?: string;
  source_data_type?: string;
  source_data?: { pan?: string; sub_type?: string; type?: string };
  "source_data.pan"?: string;
  "source_data.sub_type"?: string;
  "source_data.type"?: string;
  success: string | boolean;
  hmac: string;
}

@Injectable()
export class PaymobService {
  private readonly logger = new Logger(PaymobService.name);
  
  /**
   * Paymob Accept API base URL
   * @see https://accept.paymob.com/api
   */
  private readonly baseUrl = "https://accept.paymob.com/api";

  // Paymob credentials from environment variables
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
   * ============================================================================
   * STEP 1: AUTHENTICATE WITH PAYMOB
   * ============================================================================
   * 
   * Obtain an authentication token from Paymob. This token is required for all
   * subsequent API calls.
   * 
   * API Endpoint: POST https://accept.paymob.com/api/auth/tokens
   * 
   * Request Body:
   * {
   *   "api_key": "YOUR_API_KEY"
   * }
   * 
   * Response:
   * {
   *   "token": "eyJ...",  // Auth token (valid for 1 hour)
   *   "profile": { ... }   // Merchant profile info
   * }
   * 
   * @returns Promise<string> - The authentication token
   * @throws BadRequestException if authentication fails
   * 
   * @example
   * const authToken = await paymobService.authenticate();
   */
  async authenticate(): Promise<string> {
    try {
      this.logger.debug("Authenticating with Paymob...");
      
      const response = await axios.post<PaymobAuthResponse>(
        `${this.baseUrl}/auth/tokens`,
        { api_key: this.apiKey }
      );

      this.logger.log("Paymob authentication successful");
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
   * ============================================================================
   * STEP 2: CREATE ORDER (REGISTER ORDER WITH PAYMOB)
   * ============================================================================
   * 
   * Register your order with Paymob to get a paymob_order_id. This ID is used
   * to track the payment and link it back to your merchant order.
   * 
   * API Endpoint: POST https://accept.paymob.com/api/ecommerce/orders
   * 
   * Request Body:
   * {
   *   "auth_token": "eyJ...",           // Token from Step 1
   *   "delivery_needed": "false",        // Set to "true" if using Paymob delivery
   *   "amount_cents": 10000,             // Amount in cents (100 EGP = 10000 cents)
   *   "currency": "EGP",                 // Currency code
   *   "merchant_order_id": "ORD-123",    // Your unique order ID
   *   "items": [                         // Optional: line items
   *     {
   *       "name": "Product Name",
   *       "amount_cents": 5000,
   *       "description": "Description",
   *       "quantity": 2
   *     }
   *   ]
   * }
   * 
   * Response:
   * {
   *   "id": 12345678,                    // Paymob order ID (use this in Step 3)
   *   "merchant_order_id": "ORD-123",    // Your order ID echoed back
   *   "amount_cents": 10000,
   *   "currency": "EGP",
   *   ...
   * }
   * 
   * @param params.authToken - Authentication token from Step 1
   * @param params.merchantOrderId - Your unique order identifier
   * @param params.amountCents - Total amount in cents
   * @param params.currency - Currency code (default: "EGP")
   * @param params.items - Optional array of line items
   * @returns Promise<PaymobOrderResponse> - The created order details
   * @throws BadRequestException if order creation fails
   * 
   * @example
   * const order = await paymobService.createOrder({
   *   authToken: "eyJ...",
   *   merchantOrderId: "ORD-12345",
   *   amountCents: 15000, // 150 EGP
   *   currency: "EGP",
   *   items: [{ name: "Widget", amount_cents: 15000, quantity: 1 }]
   * });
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
      this.logger.debug(`Creating Paymob order for merchant order: ${params.merchantOrderId}`);
      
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
   * ============================================================================
   * STEP 3: GENERATE PAYMENT KEY
   * ============================================================================
   * 
   * Generate a payment key (token) for the iframe. This key contains all payment
   * details and is used to display the payment form to the customer.
   * 
   * API Endpoint: POST https://accept.paymob.com/api/acceptance/payment_keys
   * 
   * Request Body:
   * {
   *   "auth_token": "eyJ...",           // Token from Step 1
   *   "amount_cents": 10000,             // Must match order amount
   *   "expiration": 3600,                // Key validity in seconds (max 1 hour)
   *   "order_id": 12345678,              // Paymob order ID from Step 2
   *   "billing_data": {                  // Customer billing information
   *     "first_name": "John",            // Required
   *     "last_name": "Doe",              // Required
   *     "email": "john@example.com",     // Required
   *     "phone_number": "01234567890",   // Required (Egyptian format)
   *     "apartment": "NA",               // Required (use "NA" if not applicable)
   *     "floor": "NA",                   // Required
   *     "street": "NA",                  // Required
   *     "building": "NA",                // Required
   *     "city": "Cairo",                 // Required
   *     "country": "EG",                 // Required (ISO 2-letter code)
   *     "state": "Cairo",                // Optional
   *     "postal_code": "11511"           // Optional
   *   },
   *   "currency": "EGP",
   *   "integration_id": 123456,          // Your card integration ID
   *   "lock_order_when_paid": "true"     // Prevent duplicate payments
   * }
   * 
   * Response:
   * {
   *   "token": "eyJ..."  // Payment key for iframe
   * }
   * 
   * IMPORTANT NOTES:
   * - All billing_data fields are required by Paymob (use "NA" for unavailable fields)
   * - Phone number must be in Egyptian format (start with 01)
   * - Amount must match the order amount exactly
   * 
   * @param params.authToken - Authentication token from Step 1
   * @param params.orderId - Paymob order ID from Step 2
   * @param params.amountCents - Amount in cents (must match order)
   * @param params.currency - Currency code (default: "EGP")
   * @param params.billingData - Customer billing information
   * @returns Promise<string> - The payment key token
   * @throws BadRequestException if key generation fails
   * 
   * @example
   * const paymentKey = await paymobService.generatePaymentKey({
   *   authToken: "eyJ...",
   *   orderId: 12345678,
   *   amountCents: 15000,
   *   currency: "EGP",
   *   billingData: {
   *     first_name: "Ahmed",
   *     last_name: "Mohamed",
   *     email: "ahmed@example.com",
   *     phone_number: "01012345678",
   *     street: "123 Main St",
   *     city: "Cairo",
   *     country: "EG"
   *   }
   * });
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
      this.logger.debug(`Generating payment key for order: ${params.orderId}`);
      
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
   * ============================================================================
   * STEP 4: GET IFRAME URL
   * ============================================================================
   * 
   * Build the iframe URL for displaying the payment form to the customer.
   * 
   * URL Format:
   * https://accept.paymob.com/api/acceptance/iframes/{IFRAME_ID}?payment_token={PAYMENT_KEY}
   * 
   * The iframe displays a secure payment form where customers enter their card details.
   * 
   * @param paymentKey - The payment key from Step 3
   * @returns string - The complete iframe URL
   * 
   * @example
   * const iframeUrl = paymobService.getIframeUrl("eyJ...");
   * // Returns: https://accept.paymob.com/api/acceptance/iframes/123456?payment_token=eyJ...
   */
  getIframeUrl(paymentKey: string): string {
    return `https://accept.paymob.com/api/acceptance/iframes/${this.iframeId}?payment_token=${paymentKey}`;
  }

  /**
   * ============================================================================
   * HMAC VALIDATION
   * ============================================================================
   * 
   * Validate the HMAC signature from Paymob callback/webhook to ensure data integrity.
   * 
   * Paymob sends callback data via:
   * 1. **Webhook (POST)** - Server-to-server notification with JSON body
   *    - source_data is a nested object: { pan: "xxx", sub_type: "xxx", type: "xxx" }
   * 
   * 2. **Callback (GET)** - Browser redirect with query parameters
   *    - source_data fields are flattened: source_data.pan, source_data.sub_type, source_data.type
   * 
   * HMAC CALCULATION STEPS:
   * =======================
   * 1. Concatenate the following fields in EXACT order (no separator):
   *    amount_cents + created_at + currency + error_occured + has_parent_transaction +
   *    id + integration_id + is_3d_secure + is_auth + is_capture + is_refunded +
   *    is_standalone_payment + is_voided + order.id + owner + pending +
   *    source_data.pan + source_data.sub_type + source_data.type + success
   * 
   * 2. Hash the concatenated string with HMAC-SHA512 using your HMAC secret
   * 
   * 3. Compare the computed hash with the received hmac value
   * 
   * @param data - The callback/webhook data from Paymob
   * @returns boolean - true if HMAC is valid, false otherwise
   * 
   * @example
   * const isValid = paymobService.validateHMAC(webhookPayload);
   * if (!isValid) {
   *   throw new UnauthorizedException("Invalid HMAC signature");
   * }
   */
  validateHMAC(data: HmacData | any): boolean {
    if (!this.hmacSecret) {
      this.logger.warn(
        "HMAC validation skipped - PAYMOB_HMAC_SECRET not configured"
      );
      return true; // Allow in dev mode when secret is not configured
    }

    try {
      // Extract the HMAC from the data
      const receivedHmac = data.hmac;
      
      if (!receivedHmac) {
        this.logger.error("HMAC validation failed: No HMAC provided in data");
        return false;
      }

      // Helper function to convert value to string for HMAC calculation
      const toHmacString = (value: any): string => {
        if (value === null || value === undefined) {
          return "";
        }
        // Convert boolean to lowercase string "true" or "false"
        if (typeof value === "boolean") {
          return value ? "true" : "false";
        }
        // Convert number to string
        if (typeof value === "number") {
          return String(value);
        }
        // Already a string
        return String(value);
      };

      // Extract and convert values
      const amount_cents = toHmacString(data.amount_cents);
      const created_at = toHmacString(data.created_at);
      const currency = toHmacString(data.currency);
      const error_occured = toHmacString(data.error_occured);
      const has_parent_transaction = toHmacString(data.has_parent_transaction);
      const id = toHmacString(data.id);
      const integration_id = toHmacString(data.integration_id);
      const is_3d_secure = toHmacString(data.is_3d_secure);
      const is_auth = toHmacString(data.is_auth);
      const is_capture = toHmacString(data.is_capture);
      const is_refunded = toHmacString(data.is_refunded);
      const is_standalone_payment = toHmacString(data.is_standalone_payment);
      const is_voided = toHmacString(data.is_voided);
      
      // Order ID: can be nested object (webhook) or plain value (callback)
      let order_id = "";
      if (data.order !== undefined && data.order !== null) {
        if (typeof data.order === "object" && data.order.id !== undefined) {
          order_id = toHmacString(data.order.id);
        } else {
          order_id = toHmacString(data.order);
        }
      }
      
      const owner = toHmacString(data.owner);
      const pending = toHmacString(data.pending);
      
      // Source data: handle three possible formats
      // 1. Nested object (webhook POST): source_data: { pan: "xxx", sub_type: "xxx", type: "xxx" }
      // 2. Dot notation (callback GET): "source_data.pan", "source_data.sub_type", "source_data.type"
      // 3. Underscore notation (pre-mapped): source_data_pan, source_data_sub_type, source_data_type
      let source_data_pan = "";
      let source_data_sub_type = "";
      let source_data_type = "";
      
      if (data.source_data && typeof data.source_data === "object") {
        // Format 1: Nested object (webhook POST body)
        source_data_pan = toHmacString(data.source_data.pan);
        source_data_sub_type = toHmacString(data.source_data.sub_type);
        source_data_type = toHmacString(data.source_data.type);
      } else if (data["source_data.pan"] !== undefined) {
        // Format 2: Dot notation (callback GET query params)
        source_data_pan = toHmacString(data["source_data.pan"]);
        source_data_sub_type = toHmacString(data["source_data.sub_type"]);
        source_data_type = toHmacString(data["source_data.type"]);
      } else {
        // Format 3: Underscore notation (pre-mapped data)
        source_data_pan = toHmacString(data.source_data_pan);
        source_data_sub_type = toHmacString(data.source_data_sub_type);
        source_data_type = toHmacString(data.source_data_type);
      }
      
      const success = toHmacString(data.success);

      // Concatenate fields in EXACT order as per Paymob documentation
      // IMPORTANT: The order must be exactly as specified by Paymob
      // NOTE: hmac is NOT included in the concatenation - it's the signature we're verifying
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
        order_id,
        owner,
        pending,
        source_data_pan,
        source_data_sub_type,
        source_data_type,
        success,
      ].join("");

      // Compute HMAC-SHA512
      const computedHmac = crypto
        .createHmac("sha512", this.hmacSecret)
        .update(concatenatedString)
        .digest("hex");

      const isValid = computedHmac === receivedHmac;

      if (!isValid) {
        this.logger.error("HMAC validation failed", {
          received: receivedHmac,
          computed: computedHmac,
          concatenated: concatenatedString,
          extractedValues: {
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
            order_id,
            owner,
            pending,
            source_data_pan,
            source_data_sub_type,
            source_data_type,
            success,
          },
        });
      } else {
        this.logger.debug("HMAC validation successful");
      }

      return isValid;
    } catch (error) {
      this.logger.error("HMAC validation error:", error);
      return false;
    }
  }

  /**
   * ============================================================================
   * PROCESS CALLBACK DATA
   * ============================================================================
   * 
   * Parse and normalize the callback/webhook data from Paymob into a consistent format.
   * 
   * Paymob sends data in different formats depending on the callback type:
   * - Webhook (POST): Nested JSON with `type` and `obj` wrapper
   * - Callback (GET): Flat query parameters
   * 
   * This method handles all formats and extracts the relevant payment information.
   * 
   * @param data - Raw callback/webhook data from Paymob
   * @returns Normalized payment result object
   * 
   * @example
   * const result = paymobService.processCallback(webhookPayload);
   * if (result.success) {
   *   // Handle successful payment
   * } else {
   *   // Handle failed payment
   * }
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
      data.id?.toString() || data.transaction_id?.toString() || "";

    // Order ID can appear in multiple locations depending on the webhook shape
    let orderId: any = undefined;
    if (data.order) {
      // data.order may be an object or a string/number
      if (typeof data.order === "object") {
        orderId =
          data.order.merchant_order_id || data.order.id || data.order.order_id;
      } else if (typeof data.order === "string" || typeof data.order === "number") {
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
    
    // Payment method: handle nested source_data object
    let paymentMethod = "unknown";
    if (data.source_data && typeof data.source_data === "object") {
      paymentMethod = data.source_data.type || data.source_data.sub_type || "unknown";
    } else if (data["source_data.type"]) {
      paymentMethod = data["source_data.type"];
    } else if (data.payment_method) {
      paymentMethod = data.payment_method;
    }
    
    // Error message extraction
    let errorMessage: string | undefined;
    if (data.error_occured === true || data.error_occured === "true") {
      errorMessage = data.data?.message || data.txn_response_code || "Payment failed";
    }

    // Log suspicious short orderIds for debugging
    if (orderId && String(orderId).length < 3) {
      this.logger.debug(
        `processCallback: extracted unusually short orderId='${orderId}' from payload keys=${Object.keys(data).join(",")}`
      );
    }

    return {
      success,
      transactionId,
      orderId: orderId || "",
      amountCents,
      currency,
      paymentMethod,
      errorMessage,
    };
  }

  /**
   * ============================================================================
   * FULL PAYMENT FLOW (CONVENIENCE METHOD)
   * ============================================================================
   * 
   * Execute the complete payment initiation flow in one call:
   * 1. Authenticate with Paymob
   * 2. Create order
   * 3. Generate payment key
   * 4. Build iframe URL
   * 
   * This is the recommended method for initiating payments as it handles
   * all steps automatically.
   * 
   * @param params.merchantOrderId - Your unique order identifier
   * @param params.amountCents - Total amount in cents
   * @param params.currency - Currency code (default: "EGP")
   * @param params.billingData - Customer billing information
   * @param params.items - Optional array of line items
   * @returns Promise with paymobOrderId, paymentKey, and iframeUrl
   * 
   * @example
   * const result = await paymobService.initiatePayment({
   *   merchantOrderId: "ORD-12345",
   *   amountCents: 15000, // 150 EGP
   *   currency: "EGP",
   *   billingData: {
   *     first_name: "Ahmed",
   *     last_name: "Mohamed",
   *     email: "ahmed@example.com",
   *     phone_number: "01012345678",
   *     street: "123 Main St",
   *     city: "Cairo",
   *     country: "EG"
   *   },
   *   items: [{ name: "Product", amount_cents: 15000, quantity: 1 }]
   * });
   * 
   * // Redirect customer to iframe
   * res.redirect(result.iframeUrl);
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
    this.logger.log(`Initiating payment for merchant order: ${params.merchantOrderId}`);
    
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

    this.logger.log(`Payment initiated successfully. Paymob Order ID: ${order.id}`);
    
    return {
      paymobOrderId: order.id,
      paymentKey,
      iframeUrl,
    };
  }

  /**
   * ============================================================================
   * DIAGNOSTIC: CHECK CONFIGURATION
   * ============================================================================
   * 
   * Test Paymob configuration by running through the complete flow with test data.
   * Useful for debugging integration issues.
   * 
   * @returns Configuration status and test results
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