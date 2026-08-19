import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Item } from "@/lib/types";

const checkCartAvailability = vi.fn();

vi.mock("@/lib/api/client", () => ({
  apiClient: {
    checkCartAvailability: (...args: unknown[]) =>
      checkCartAvailability(...args),
  },
}));

const { useCartStore } = await import("./cart.store");

const item = (id: string): Item => ({
  id,
  name: `Item ${id}`,
  nameAr: `منتج ${id}`,
  category: { id: "c1", name: "Cat" },
  finalPrice: 100,
  stockAvailability: { totalStock: 10, lowestLeadTime: 1, isAvailable: true },
});

const seed = (lines: Array<{ id: string; quantity: number }>) => {
  useCartStore.setState({
    items: lines.map((l) => ({
      item: item(l.id),
      quantity: l.quantity,
      price: 100,
    })),
    stock: {},
    stockChecked: false,
    checkingStock: false,
    error: null,
  });
};

describe("cart stock revalidation", () => {
  beforeEach(() => {
    checkCartAvailability.mockReset();
    useCartStore.setState({ items: [], stock: {}, stockChecked: false });
  });

  it("reports the lines a stale cart can no longer fulfil", async () => {
    seed([
      { id: "i1", quantity: 1 },
      { id: "i2", quantity: 5 },
      { id: "i3", quantity: 2 },
    ]);
    checkCartAvailability.mockResolvedValue({
      items: [
        { itemId: "i1", available: 0, exists: true },
        { itemId: "i2", available: 2, exists: true },
        { itemId: "i3", available: 9, exists: true },
      ],
    });

    const issues = await useCartStore.getState().checkAvailability();

    expect(issues).toEqual([
      { itemId: "i1", requested: 1, available: 0, exists: true },
      { itemId: "i2", requested: 5, available: 2, exists: true },
    ]);
  });

  it("treats a product that vanished from the catalogue as unavailable", async () => {
    seed([{ id: "ghost", quantity: 1 }]);
    checkCartAvailability.mockResolvedValue({
      items: [{ itemId: "ghost", available: 0, exists: false }],
    });

    const issues = await useCartStore.getState().checkAvailability();

    expect(issues).toEqual([
      { itemId: "ghost", requested: 1, available: 0, exists: false },
    ]);
  });

  it("does not block checkout when the stock service is unreachable", async () => {
    // A failed lookup is our problem, not the customer's: the order endpoint
    // stays the authority and still rejects genuinely oversold carts.
    seed([{ id: "i1", quantity: 1 }]);
    checkCartAvailability.mockRejectedValue(new Error("network"));

    const issues = await useCartStore.getState().checkAvailability();

    expect(issues).toEqual([]);
    expect(useCartStore.getState().checkingStock).toBe(false);
  });

  it("re-derives issues from a quantity edit without another round trip", async () => {
    seed([{ id: "i1", quantity: 1 }]);
    checkCartAvailability.mockResolvedValue({
      items: [{ itemId: "i1", available: 3, exists: true }],
    });

    expect(await useCartStore.getState().checkAvailability()).toEqual([]);

    useCartStore.getState().updateQuantity("i1", 4);

    expect(useCartStore.getState().getStockIssues()).toEqual([
      { itemId: "i1", requested: 4, available: 3, exists: true },
    ]);
    expect(checkCartAvailability).toHaveBeenCalledTimes(1);
  });

  it("makes no claim about lines it has never checked", () => {
    seed([{ id: "i1", quantity: 99 }]);

    expect(useCartStore.getState().getStockIssues()).toEqual([]);
  });

  it("fixing the cart drops what is gone and caps what is short", async () => {
    seed([
      { id: "i1", quantity: 1 },
      { id: "i2", quantity: 5 },
      { id: "i3", quantity: 2 },
    ]);
    checkCartAvailability.mockResolvedValue({
      items: [
        { itemId: "i1", available: 0, exists: true },
        { itemId: "i2", available: 2, exists: true },
        { itemId: "i3", available: 9, exists: true },
      ],
    });

    await useCartStore.getState().checkAvailability();
    useCartStore.getState().resolveStockIssues();

    expect(
      useCartStore
        .getState()
        .items.map((ci) => [ci.item.id, ci.quantity])
    ).toEqual([
      ["i2", 2],
      ["i3", 2],
    ]);
    expect(useCartStore.getState().getStockIssues()).toEqual([]);
  });

  it("records the shortfall reported when an order loses the stock race", () => {
    seed([{ id: "i1", quantity: 6 }]);

    useCartStore
      .getState()
      .applyServerShortfalls([{ itemId: "i1", available: 4 }]);

    expect(useCartStore.getState().getStockIssues()).toEqual([
      { itemId: "i1", requested: 6, available: 4, exists: true },
    ]);
  });

  it("clearing the cart forgets the stock it had checked", async () => {
    seed([{ id: "i1", quantity: 1 }]);
    checkCartAvailability.mockResolvedValue({
      items: [{ itemId: "i1", available: 0, exists: true }],
    });
    await useCartStore.getState().checkAvailability();

    useCartStore.getState().clearCart();

    expect(useCartStore.getState().stock).toEqual({});
    expect(useCartStore.getState().stockChecked).toBe(false);
  });
});
