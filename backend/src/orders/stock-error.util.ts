import { BadRequestException } from "@nestjs/common";

/**
 * A single order line whose requested quantity exceeds what is actually
 * available (physical stock minus stock already reserved by pending orders).
 */
export interface StockShortfall {
  itemId: string;
  /** Display name, Arabic preferred — falls back to the English name. */
  name: string;
  available: number;
  requested: number;
}

export const INSUFFICIENT_STOCK_CODE = "INSUFFICIENT_STOCK";

/**
 * Customer-facing copy for an out-of-stock checkout attempt.
 *
 * Arabic-only by design: every customer-facing rejection thrown from this
 * service is Arabic (see the trust-block message in `OrdersService.create`),
 * and the storefront renders `response.data.message` verbatim in a toast. The
 * machine-readable `code` + `unavailableItems` payload is what the English
 * locale (and the cart UI) uses to build its own wording.
 *
 * `concurrent` marks the race-condition path: stock was there when the cart
 * was priced but got reserved by another order before the transaction closed.
 * The customer did nothing wrong, so the wording says so explicitly.
 */
export function buildInsufficientStockMessage(
  shortfalls: StockShortfall[],
  opts: { concurrent?: boolean } = {}
): string {
  if (shortfalls.length === 0) {
    return "عذراً، الكمية المطلوبة غير متاحة حالياً.";
  }

  if (shortfalls.length === 1) {
    const { name, available, requested } = shortfalls[0];

    if (opts.concurrent) {
      return available <= 0
        ? `عذراً، نفدت الكمية المتاحة من «${name}» أثناء إتمام طلبك لأن عميلاً آخر حجزها للتو. يُرجى إزالة المنتج من السلة أو اختيار بديل.`
        : `عذراً، تم حجز جزء من كمية «${name}» لطلب آخر أثناء إتمام طلبك. المتاح الآن ${available} فقط من أصل ${requested} مطلوبة. يُرجى تعديل الكمية والمحاولة مرة أخرى.`;
    }

    return available <= 0
      ? `عذراً، «${name}» غير متوفر في المخزون حالياً. يُرجى إزالته من السلة أو اختيار منتج بديل.`
      : `عذراً، الكمية المتاحة من «${name}» هي ${available} فقط، وقد طلبت ${requested}. يُرجى تعديل الكمية والمحاولة مرة أخرى.`;
  }

  const details = shortfalls
    .map(({ name, available, requested }) =>
      available <= 0
        ? `«${name}» (غير متوفر)`
        : `«${name}» (المتاح ${available} من أصل ${requested})`
    )
    .join("، ");

  return opts.concurrent
    ? `عذراً، تم حجز الكميات التالية لطلبات أخرى أثناء إتمام طلبك: ${details}. يُرجى تعديل السلة والمحاولة مرة أخرى.`
    : `عذراً، الكميات المطلوبة من المنتجات التالية غير متاحة: ${details}. يُرجى تعديل السلة والمحاولة مرة أخرى.`;
}

/**
 * 400 carrying both the Arabic sentence and the structured shortfall list, so
 * the cart can highlight the offending lines instead of only toasting a string.
 */
export function insufficientStockException(
  shortfalls: StockShortfall[],
  opts: { concurrent?: boolean } = {}
): BadRequestException {
  return new BadRequestException({
    statusCode: 400,
    error: "Bad Request",
    code: INSUFFICIENT_STOCK_CODE,
    message: buildInsufficientStockMessage(shortfalls, opts),
    unavailableItems: shortfalls.map((s) => ({
      itemId: s.itemId,
      name: s.name,
      available: s.available,
      requested: s.requested,
    })),
  });
}
