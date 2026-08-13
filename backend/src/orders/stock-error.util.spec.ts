import {
  buildInsufficientStockMessage,
  insufficientStockException,
} from "./stock-error.util";

describe("insufficient-stock messaging", () => {
  const shoe = {
    itemId: "item-1",
    name: "حذاء دليل",
    available: 0,
    requested: 1,
  };
  const rope = {
    itemId: "item-2",
    name: "حبل جر",
    available: 2,
    requested: 5,
  };

  it("tells a customer a sold-out product is sold out, by name", () => {
    const msg = buildInsufficientStockMessage([shoe]);

    expect(msg).toContain("«حذاء دليل»");
    expect(msg).toContain("غير متوفر في المخزون");
    // Never leaks an id or English fragment into customer-facing copy.
    expect(msg).not.toContain("item-1");
    expect(msg).not.toMatch(/[a-zA-Z]/);
  });

  it("states the available quantity when only part of the order can be filled", () => {
    const msg = buildInsufficientStockMessage([rope]);

    expect(msg).toContain("«حبل جر»");
    expect(msg).toContain("2");
    expect(msg).toContain("5");
  });

  it("lists every short line in one message", () => {
    const msg = buildInsufficientStockMessage([shoe, rope]);

    expect(msg).toContain("«حذاء دليل»");
    expect(msg).toContain("«حبل جر»");
  });

  it("blames the race, not the customer, on the concurrent path", () => {
    expect(buildInsufficientStockMessage([rope], { concurrent: true })).toContain(
      "لطلب آخر"
    );
    expect(buildInsufficientStockMessage([shoe], { concurrent: true })).toContain(
      "عميلاً آخر"
    );
  });

  it("stays sane if it is ever called with nothing", () => {
    expect(buildInsufficientStockMessage([])).toContain("غير متاحة");
  });

  it("ships a 400 carrying the code and the per-line shortfall", () => {
    const error = insufficientStockException([shoe, rope]);

    expect(error.getStatus()).toBe(400);
    expect(error.getResponse()).toMatchObject({
      statusCode: 400,
      code: "INSUFFICIENT_STOCK",
      unavailableItems: [
        { itemId: "item-1", name: "حذاء دليل", available: 0, requested: 1 },
        { itemId: "item-2", name: "حبل جر", available: 2, requested: 5 },
      ],
    });
  });
});
