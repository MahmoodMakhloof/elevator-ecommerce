import { Test } from "@nestjs/testing";
import { CronLockService } from "../common/cron-lock.service";
import { ConfigService } from "@nestjs/config";
import { createHmac } from "crypto";
import { PaymobService } from "./paymob.service";
import { OrdersService } from "../orders/orders.service";
import { PrismaService } from "../prisma/prisma.service";
import { PaymentStatus } from "@prisma/client";

/**
 * Regression tests for the Paymob webhook security fixes documented in
 * audit report 04-payments-wallet-paymob.md.
 *
 * These tests verify that handleWebhook:
 *   - rejects forged HMAC signatures when PAYMOB_HMAC_SECRET is configured
 *   - rejects amount/currency mismatches (price tampering)
 *   - still accepts valid Paymob callbacks
 *   - remains idempotent for already-paid orders
 */

describe("PaymobService.handleWebhook (security fixes)", () => {
  let service: PaymobService;
  let prisma: any;
  let ordersService: OrdersService;

  const HMAC_SECRET = "super-secret-hmac-key";

  const mockOrder = {
    id: "order-1",
    orderNumber: "ORD-1",
    total: 5000,
    currency: "EGP",
    paymentStatus: PaymentStatus.PENDING,
    userId: "user-1",
  };

  beforeEach(async () => {
    prisma = {
      order: {
        findUnique: jest.fn(),
        update: jest.fn().mockResolvedValue({ ...mockOrder, paymentStatus: PaymentStatus.PAID }),
      },
      paymentTransaction: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        create: jest.fn(),
      },
      $transaction: jest.fn(async (cb: any) => cb(prisma)),
    };

    ordersService = { releasePaidOrder: jest.fn().mockResolvedValue(undefined) } as any;

    const moduleRef = await Test.createTestingModule({
      providers: [
        PaymobService,
        { provide: PrismaService, useValue: prisma },
        { provide: OrdersService, useValue: ordersService },
        { provide: CronLockService, useValue: { withLock: (_name: string, _ttl: number, fn: () => any) => fn() } },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) => {
              if (key === "PAYMOB_API_KEY") return "pk_test_xxx";
              if (key === "PAYMOB_INTEGRATION_ID") return "123";
              if (key === "PAYMOB_IFRAME_ID") return "456";
              if (key === "PAYMOB_HMAC_SECRET") return HMAC_SECRET;
              return "";
            }),
          },
        },
      ],
    }).compile();

    service = moduleRef.get<PaymobService>(PaymobService);
  });

  function buildHmacString(obj: any): string {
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

  function computeHmac(obj: any): string {
    return createHmac("sha512", HMAC_SECRET).update(buildHmacString(obj)).digest("hex");
  }

  function buildWebhookPayload(overrides: any = {}) {
    const obj = {
      id: 999,
      created_at: "2024-01-01T00:00:00.000Z",
      order: { id: 111, merchant_order_id: mockOrder.id },
      amount_cents: mockOrder.total * 100,
      currency: "EGP",
      success: true,
      owner: 1,
      integration_id: 123,
      error_occured: false,
      has_parent_transaction: false,
      is_3d_secure: true,
      is_auth: false,
      is_capture: false,
      is_refunded: false,
      is_standalone_payment: true,
      is_voided: false,
      pending: false,
      source_data: { pan: "1234", sub_type: "CreditCard", type: "card" },
      ...overrides,
    };
    const hmac = computeHmac(obj);
    return { obj: { ...obj, hmac }, hmac };
  }

  it("CRITICAL: accepts a webhook with a valid HMAC signature", async () => {
    prisma.order.findUnique.mockResolvedValue(mockOrder);

    const payload = buildWebhookPayload();
    const res = await service.handleWebhook(payload, payload.hmac);

    expect(res.success).toBe(true);
    expect(res.message).toBe("Payment confirmed");
    expect(prisma.order.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: mockOrder.id },
        data: expect.objectContaining({ paymentStatus: PaymentStatus.PAID }),
      })
    );
  });

  it("CRITICAL: rejects a webhook with a forged HMAC signature", async () => {
    prisma.order.findUnique.mockResolvedValue(mockOrder);

    const payload = buildWebhookPayload();
    await expect(service.handleWebhook(payload, "forged-signature")).rejects.toThrow(
      /Invalid Paymob HMAC signature/
    );
    expect(prisma.order.update).not.toHaveBeenCalled();
  });

  it("CRITICAL: rejects amount_cents=0 (price tampering)", async () => {
    prisma.order.findUnique.mockResolvedValue(mockOrder);

    const payload = buildWebhookPayload({ amount_cents: 0 });
    await expect(service.handleWebhook(payload, payload.hmac)).rejects.toThrow(
      /Payment amount mismatch/
    );
    expect(prisma.order.update).not.toHaveBeenCalled();
  });

  it("CRITICAL: rejects a callback in a different currency", async () => {
    prisma.order.findUnique.mockResolvedValue(mockOrder);

    const payload = buildWebhookPayload({ currency: "USD" });
    await expect(service.handleWebhook(payload, payload.hmac)).rejects.toThrow(
      /Payment currency mismatch/
    );
    expect(prisma.order.update).not.toHaveBeenCalled();
  });

  it("CRITICAL: rejects a callback with a higher amount than the order", async () => {
    prisma.order.findUnique.mockResolvedValue(mockOrder);

    const payload = buildWebhookPayload({ amount_cents: mockOrder.total * 100 + 100 });
    await expect(service.handleWebhook(payload, payload.hmac)).rejects.toThrow(
      /Payment amount mismatch/
    );
    expect(prisma.order.update).not.toHaveBeenCalled();
  });

  it("MEDIUM: repeated webhooks for an already-paid order are idempotent", async () => {
    prisma.order.findUnique.mockResolvedValue({ ...mockOrder, paymentStatus: PaymentStatus.PAID });

    const payload = buildWebhookPayload();
    const res = await service.handleWebhook(payload, payload.hmac);

    expect(res.success).toBe(true);
    expect(res.message).toBe("Order already paid");
    expect(prisma.order.update).not.toHaveBeenCalled();
  });
});
