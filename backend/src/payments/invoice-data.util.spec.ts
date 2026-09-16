import { buildClientInvoiceData, OrderForInvoice } from "./invoice-data.util";

function makeOrder(overrides: Partial<OrderForInvoice> = {}): OrderForInvoice {
  return {
    id: "order-1",
    orderNumber: "ORD-123",
    userId: "user-1",
    total: 1140,
    paymentStatus: "PENDING",
    paymentMethod: "CASH_ON_DELIVERY",
    shippingAddress: {
      street: "12 El Tahrir St",
      city: "Giza",
      governorate: "Giza",
    },
    user: { id: "user-1", name: "Sara Ali", email: "sara@example.com", phone: "0100" },
    orderItems: [
      {
        quantity: 2,
        price: 400,
        subtotal: 800,
        item: { name: "Door Operator", nameAr: "مشغّل باب", sku: "EL-1" },
      },
      {
        quantity: 1,
        price: 340,
        subtotal: 340,
        item: { name: "Push Button", nameAr: null, sku: null },
      },
    ],
    ...overrides,
  };
}

describe("buildClientInvoiceData", () => {
  it("sets the gross total to exactly order.total and breaks VAT out of it", () => {
    const data = buildClientInvoiceData(makeOrder(), "INV-2026-000001");
    expect(data.total).toBe(1140);
    expect(data.vatAmount).toBe(140);
    expect(data.subtotal).toBe(1000);
    expect(data.vatPercentage).toBe(14);
    expect(data.subtotal + data.vatAmount).toBe(data.total);
  });

  it("includes shipping once as a separate line without increasing the stored total", () => {
    const data = buildClientInvoiceData(makeOrder({ total: 1290, shippingCost: 150 }), "INV-SHIPPING");
    expect(data.total).toBe(1290);
    expect(data.items.filter((item) => item.name === 'الشحن')).toEqual([{ name: 'الشحن', quantity: 1, unitPrice: 150, lineTotal: 150 }]);
    expect(data.items.reduce((sum, item) => sum + item.lineTotal, 0)).toBe(data.total);
  });

  it("carries identity + linkage fields", () => {
    const data = buildClientInvoiceData(makeOrder(), "INV-2026-000001");
    expect(data.invoiceNumber).toBe("INV-2026-000001");
    expect(data.invoiceType).toBe("CLIENT");
    expect(data.orderId).toBe("order-1");
    expect(data.userId).toBe("user-1");
    expect(data.platformFee).toBe(0);
  });

  it("snapshots line items, preferring Arabic name, with per-line totals", () => {
    const data = buildClientInvoiceData(makeOrder(), "INV-2026-000001");
    expect(data.items).toEqual([
      { name: "مشغّل باب", quantity: 2, unitPrice: 400, lineTotal: 800 },
      { name: "Push Button", quantity: 1, unitPrice: 340, lineTotal: 340 },
    ]);
  });

  it("captures customer details and a formatted address", () => {
    const data = buildClientInvoiceData(makeOrder(), "INV-2026-000001");
    expect(data.clientName).toBe("Sara Ali");
    expect(data.clientPhone).toBe("0100");
    expect(data.clientAddress).toBe("12 El Tahrir St, Giza, Giza");
  });

  it("issues as ISSUED (unpaid) with no paidAt", () => {
    const data = buildClientInvoiceData(makeOrder(), "INV-2026-000001");
    expect(data.status).toBe("ISSUED");
    expect(data.issuedAt).toBeInstanceOf(Date);
    expect(data.paidAt).toBeNull();
  });

  it("issues as PAID with a paidAt when the order is already paid", () => {
    const data = buildClientInvoiceData(
      makeOrder({ paymentStatus: "PAID" }),
      "INV-2026-000001"
    );
    expect(data.status).toBe("PAID");
    expect(data.paidAt).toBeInstanceOf(Date);
  });
});
