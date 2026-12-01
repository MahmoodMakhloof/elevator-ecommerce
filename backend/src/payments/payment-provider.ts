import { BadRequestException } from '@nestjs/common';

/**
 * Checkout payment methods behind one interface (docs/STORE.md "Payment methods").
 *
 * BANK_TRANSFER is the only implementation: the order is held, the customer
 * transfers to the platform account (bank or InstaPay) and uploads a receipt,
 * finance confirms. The wallet is NOT a method here — it pays part or all of
 * the hold before the method (orders/order-wallet.ts).
 *
 * A gateway (provider not chosen yet — owner decision pending) plugs in by:
 *  1. implementing PaymentProvider (startPayment returns a redirect/intent,
 *     a webhook marks the hold paid through OrdersService.settleDeposit-like
 *     logic with its own idempotency key);
 *  2. registering it in PAYMENT_PROVIDERS under its PaymentMethod value
 *     (CARD exists in the enum for historical orders);
 *  3. listing it in /payment-options so clients offer it.
 * Nothing else in checkout changes: OrdersService.create resolves the method
 * through resolvePaymentProvider and asks it for the customer instructions.
 */

export type CheckoutPaymentMethod = 'BANK_TRANSFER' | 'CARD' | 'MOBILE_WALLET' | 'CASH_ON_DELIVERY' | 'MANUAL';

export interface PaymentStart {
  /** HOLD = wait for proof/confirmation (bank transfer); REDIRECT = gateway page. */
  kind: 'HOLD' | 'REDIRECT';
  redirectUrl?: string;
}

export interface PaymentProvider {
  readonly method: CheckoutPaymentMethod;
  /** Called after the order row exists, for the amount still due after the wallet part. */
  startPayment(input: { orderId: string; orderNumber: string; amount: number; currency: string }): Promise<PaymentStart>;
}

export class BankTransferProvider implements PaymentProvider {
  readonly method = 'BANK_TRANSFER' as const;
  async startPayment(): Promise<PaymentStart> {
    // The receipt upload and finance confirmation happen on the order screen.
    return { kind: 'HOLD' };
  }
}

export const PAYMENT_PROVIDERS: Partial<Record<CheckoutPaymentMethod, PaymentProvider>> = {
  BANK_TRANSFER: new BankTransferProvider(),
};

/** Same wording checkout always used when anything but a transfer was asked for. */
export const PAYMENT_METHOD_CLOSED_MESSAGE =
  'الدفع عند الاستلام غير متاح حالياً. ادفع بالتحويل البنكي (المبلغ كامل أو عربون).';

/** The provider for a requested method; omitted = BANK_TRANSFER. Unknown/closed → 400. */
export function resolvePaymentProvider(method: string | null | undefined, closedMessage = PAYMENT_METHOD_CLOSED_MESSAGE): PaymentProvider {
  const key = (method ?? 'BANK_TRANSFER') as CheckoutPaymentMethod;
  const provider = PAYMENT_PROVIDERS[key];
  if (!provider) throw new BadRequestException(closedMessage);
  return provider;
}
