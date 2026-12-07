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
    priceChanges: {},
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

describe("unpriced lines (quote requests)", () => {
  beforeEach(() => {
    checkCartAvailability.mockReset();
  });

  it("never flags or drops a line the Montra team will price", async () => {
    seed([
      { id: "i1", quantity: 2 },
      { id: "q1", quantity: 3 },
    ]);
    useCartStore.setState({
      items: useCartStore.getState().items.map((ci) =>
        ci.item.id === "q1" ? { ...ci, price: 0, item: { ...ci.item, finalPrice: 0 } } : ci
      ),
    });
    checkCartAvailability.mockResolvedValue({
      items: [
        { itemId: "i1", available: 0, exists: true },
        { itemId: "q1", available: 0, exists: true },
      ],
    });

    const issues = await useCartStore.getState().checkAvailability();
    expect(issues.map((i) => i.itemId)).toEqual(["i1"]);

    useCartStore.getState().resolveStockIssues();
    expect(useCartStore.getState().items.map((ci) => ci.item.id)).toEqual(["q1"]);
  });

  it("still drops an unpriced line whose product left the catalogue", async () => {
    seed([{ id: "q1", quantity: 1 }]);
    useCartStore.setState({ items: useCartStore.getState().items.map((ci) => ({ ...ci, price: 0 })) });
    checkCartAvailability.mockResolvedValue({ items: [{ itemId: "q1", available: 0, exists: false }] });
    const issues = await useCartStore.getState().checkAvailability();
    expect(issues).toEqual([{ itemId: "q1", requested: 1, available: 0, exists: false }]);
    useCartStore.getState().resolveStockIssues();
    expect(useCartStore.getState().items).toEqual([]);
  });
});

describe("cart price revalidation", () => {
  beforeEach(() => {
    checkCartAvailability.mockReset();
    useCartStore.setState({ items: [], stock: {}, priceChanges: {} });
  });

  const live = (id: string, price: number | null) => ({
    itemId: id,
    available: 10,
    exists: true,
    price,
  });

  it("reprices a line a supplier changed after it was added", async () => {
    seed([
      { id: "i1", quantity: 2 },
      { id: "i2", quantity: 1 },
    ]);
    checkCartAvailability.mockResolvedValue({
      items: [live("i1", 1000), live("i2", 100)],
    });

    await useCartStore.getState().checkAvailability();
    const s = useCartStore.getState();

    expect(s.items.find((ci) => ci.item.id === "i1")?.price).toBe(1000);
    expect(s.items.find((ci) => ci.item.id === "i1")?.item.finalPrice).toBe(1000);
    expect(s.getTotal()).toBe(2100);
    expect(s.priceChanges).toEqual({ i1: { from: 100, to: 1000 } });
  });

  it("keeps the originally seen price across repeated changes, and clears when it returns", async () => {
    seed([{ id: "i1", quantity: 1 }]);
    checkCartAvailability.mockResolvedValueOnce({ items: [live("i1", 500)] });
    await useCartStore.getState().checkAvailability();
    checkCartAvailability.mockResolvedValueOnce({ items: [live("i1", 900)] });
    await useCartStore.getState().checkAvailability();
    expect(useCartStore.getState().priceChanges).toEqual({
      i1: { from: 100, to: 900 },
    });

    checkCartAvailability.mockResolvedValueOnce({ items: [live("i1", 100)] });
    await useCartStore.getState().checkAvailability();
    expect(useCartStore.getState().priceChanges).toEqual({});
    expect(useCartStore.getState().getTotal()).toBe(100);
  });

  it("leaves the price alone when the server cannot price the line", async () => {
    seed([{ id: "i1", quantity: 1 }]);
    checkCartAvailability.mockResolvedValue({ items: [live("i1", null)] });

    await useCartStore.getState().checkAvailability();

    expect(useCartStore.getState().items[0].price).toBe(100);
    expect(useCartStore.getState().priceChanges).toEqual({});
  });

  it("forgets a change once the customer dismisses it or removes the line", async () => {
    seed([
      { id: "i1", quantity: 1 },
      { id: "i2", quantity: 1 },
    ]);
    checkCartAvailability.mockResolvedValue({
      items: [live("i1", 200), live("i2", 300)],
    });
    await useCartStore.getState().checkAvailability();

    useCartStore.getState().removeItem("i1");
    expect(Object.keys(useCartStore.getState().priceChanges)).toEqual(["i2"]);

    useCartStore.getState().dismissPriceChanges();
    expect(useCartStore.getState().priceChanges).toEqual({});
    expect(useCartStore.getState().items[0].price).toBe(300);
  });
});

describe("quote cart modes (v11)", () => {
  const line = (id: string, price: number, mode?: "BUY" | "QUOTE") => ({
    item: { ...item(id), finalPrice: price },
    quantity: 2,
    price,
    ...(mode ? { mode } : {}),
  });

  beforeEach(() => {
    useCartStore.setState({ items: [], stock: {}, stockChecked: false, priceChanges: {}, error: null });
  });

  it("reads an old saved line (no mode) as BUY and totals section A only", () => {
    useCartStore.setState({ items: [line("a", 100), line("b", 0), line("c", 50, "QUOTE")] });
    expect(useCartStore.getState().getTotal()).toBe(200);
    expect(useCartStore.getState().getItemCount()).toBe(6);
  });

  it("moves a priced line to B and back; a quote-only line stays in B", () => {
    useCartStore.setState({ items: [line("a", 100), line("b", 0)] });
    useCartStore.getState().setLineMode("a", "QUOTE");
    expect(useCartStore.getState().items[0].mode).toBe("QUOTE");
    expect(useCartStore.getState().getTotal()).toBe(0);
    useCartStore.getState().setLineMode("a", "BUY");
    expect(useCartStore.getState().items[0].mode).toBe("BUY");
    useCartStore.getState().setLineMode("b", "BUY");
    expect(useCartStore.getState().items[1].mode).toBe("QUOTE");
  });

  it("keeps the quote lines when an order clears section A", () => {
    useCartStore.setState({ items: [line("a", 100), line("b", 0), line("c", 50, "QUOTE")] });
    useCartStore.getState().clearBuyLines();
    expect(useCartStore.getState().items.map((l) => l.item.id)).toEqual(["b", "c"]);
    useCartStore.getState().removeLines(["b", "c"]);
    expect(useCartStore.getState().items).toEqual([]);
  });

  it("stores the customer's condition, note and photos on a quote line", () => {
    useCartStore.setState({ items: [line("b", 0)] });
    useCartStore.getState().updateQuoteDetails("b", { condition: "ANY", note: "8 mm" });
    useCartStore.getState().updateQuoteDetails("b", { images: ["/m/1.jpg"] });
    expect(useCartStore.getState().items[0].quote).toEqual({ condition: "ANY", note: "8 mm", images: ["/m/1.jpg"] });
  });

  it("never reports stock issues for a line moved to B", () => {
    useCartStore.setState({
      items: [line("a", 100, "QUOTE")],
      stock: { a: { available: 0, exists: true } },
    });
    expect(useCartStore.getState().getStockIssues()).toEqual([]);
  });
});
