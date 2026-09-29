import { ForbiddenException } from "@nestjs/common";
import { SubOrdersService } from "./sub-orders.service";
import { toCustomerSafe } from "./customer-view.util";

/**
 * GET /sub-orders/:id and GET /sub-orders/order/:orderId used to hand the raw
 * Prisma row to a CUSTOMER — trader name/email, the assignment history naming
 * every supplier, internalPrice/adminMargin/commission* and the order items'
 * internalSupplierPrice/reservedSupplierId. The customer now gets a stripped view.
 */
const FORBIDDEN_KEYS = [
  "trader",
  "traderId",
  "assignmentHistory",
  "internalPrice",
  "adminMargin",
  "commissionRate",
  "commissionAmount",
  "commissionAccrued",
  "internalSupplierPrice",
  "reservedSupplierId",
  "rejectionReason",
];

function collectKeys(value: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(value)) value.forEach((v) => collectKeys(v, out));
  else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      out.add(k);
      collectKeys(v, out);
    }
  }
  return out;
}

const rawSubOrder = () => ({
  id: "so-1",
  orderId: "order-1",
  traderId: "trader-1",
  status: "SHIPPED",
  total: 100,
  internalPrice: 80,
  adminMargin: 20,
  commissionRate: 0.2,
  commissionAmount: 20,
  commissionAccrued: false,
  rejectionReason: "busy",
  shippingCost: 10,
  createdAt: new Date("2026-01-01"),
  order: { id: "order-1", userId: "cust-1", adminMargin: 20, internalSupplierPrice: 80 },
  trader: { id: "trader-1", user: { name: "Supplier Co", email: "s@x.com" } },
  subOrderItems: [
    {
      orderItem: {
        id: "oi-1",
        quantity: 1,
        price: 100,
        internalSupplierPrice: 80,
        adminMargin: 20,
        reservedSupplierId: "trader-1",
        item: { id: "item-1", name: "Door" },
      },
    },
  ],
  assignmentHistory: [{ trader: { user: { name: "Other Co", email: "o@x.com" } } }],
});

describe("customer sub-order view", () => {
  let service: SubOrdersService;
  let prisma: any;

  beforeEach(() => {
    prisma = {
      subOrder: { findUnique: jest.fn(), findMany: jest.fn() },
      order: { findUnique: jest.fn() },
      traderProfile: { findUnique: jest.fn() },
    };
    service = new SubOrdersService(
      prisma,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any
    );
  });

  it("toCustomerSafe keeps Date values and customer-facing money", () => {
    const view: any = toCustomerSafe(rawSubOrder());
    expect(view.createdAt).toBeInstanceOf(Date);
    expect(view.total).toBe(100);
    expect(view.subOrderItems[0].orderItem.item.name).toBe("Door");
  });

  it("GET /sub-orders/:id strips identity, history and cost for the owning customer", async () => {
    prisma.subOrder.findUnique.mockResolvedValue(rawSubOrder());
    const view = await service.getSubOrderById("so-1", "cust-1", "CUSTOMER");
    const keys = collectKeys(view);
    for (const k of FORBIDDEN_KEYS) expect(keys.has(k)).toBe(false);
    expect(JSON.stringify(view)).not.toContain("Supplier Co");
    expect(JSON.stringify(view)).not.toContain("s@x.com");
  });

  it("GET /sub-orders/:id still returns the full row to ADMIN", async () => {
    prisma.subOrder.findUnique.mockResolvedValue(rawSubOrder());
    const view: any = await service.getSubOrderById("so-1", "admin-1", "ADMIN");
    expect(view.trader).toBeDefined();
    expect(view.internalPrice).toBe(80);
  });

  it("GET /sub-orders/:id forbids another customer and unknown roles", async () => {
    prisma.subOrder.findUnique.mockResolvedValue(rawSubOrder());
    await expect(service.getSubOrderById("so-1", "cust-2", "CUSTOMER")).rejects.toBeInstanceOf(
      ForbiddenException
    );
    await expect(service.getSubOrderById("so-1", "u-1", "SUPPORT")).rejects.toBeInstanceOf(
      ForbiddenException
    );
  });

  it("GET /sub-orders/order/:orderId strips every row for the owning customer", async () => {
    prisma.order.findUnique.mockResolvedValue({ userId: "cust-1" });
    prisma.subOrder.findMany.mockResolvedValue([rawSubOrder(), rawSubOrder()]);
    const rows = await service.getSubOrdersByOrder("order-1", "cust-1", "CUSTOMER");
    expect(rows).toHaveLength(2);
    const keys = collectKeys(rows);
    for (const k of FORBIDDEN_KEYS) expect(keys.has(k)).toBe(false);
  });

  it("GET /sub-orders/order/:orderId default-denies unlisted roles", async () => {
    await expect(
      service.getSubOrdersByOrder("order-1", "u-1", "SUPPORT")
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.subOrder.findMany).not.toHaveBeenCalled();
  });
});
