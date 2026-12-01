import { createHash } from "crypto";
import type { CreateOrderDto } from "./dto/create-order.dto";

/** JSON with object keys sorted, so field order never changes the hash. */
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value as Record<string, unknown>)
        .sort()
        .filter((k) => (value as Record<string, unknown>)[k] !== undefined)
        .map((k) => [k, canonical((value as Record<string, unknown>)[k])]),
    );
  }
  return value;
}

/**
 * What a checkout key is bound to: the cart (items and quantities, in any
 * order), the addresses, the destination, the notes and the payment choice.
 * The prices the client expected are left out — they guard the first attempt,
 * and a retry of the same cart is the same purchase.
 */
export function checkoutRequestFingerprint(dto: CreateOrderDto): string {
  const items = [...(dto.items ?? [])]
    .map((i) => [i.itemId, i.quantity] as const)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const body = canonical({
    items,
    bankTransferAmount: dto.bankTransferAmount ?? null,
    paymentMethod: dto.paymentMethod ?? null,
    shippingAddress: dto.shippingAddress ?? null,
    billingAddress: dto.billingAddress ?? null,
    destinationSectionId: dto.destinationSectionId ?? null,
    notes: dto.notes ?? null,
    // Only when used, so keys from before the wallet option hash the same.
    useWallet: dto.useWallet ? true : undefined,
    walletAmount: dto.useWallet && dto.walletAmount !== undefined ? dto.walletAmount : undefined,
  });
  return createHash("sha256").update(JSON.stringify(body)).digest("hex");
}
