import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import {
  PlatformBankDetails,
  getOrderDepositPolicy,
  getPlatformBankDetails,
} from "../common/platform-settings.util";
import { readFlag } from "../orders/priced-supplier";
import { WALLET_CHECKOUT_KEY } from "../orders/order-wallet";
import { PAYMENT_PROVIDERS } from "../payments/payment-provider";

/** How a customer can pay a marketplace order. There is no cash on delivery. */
export interface PaymentOptions {
  /** True when customers may pay a deposit instead of the full total. */
  depositEnabled: boolean;
  /** Fraction of the order total, e.g. 0.25. Clamped to (0, 0.99]; 0 when disabled. */
  depositPercent: number;
  /** Platform bank / InstaPay details, or null when no admin has filled them in. */
  bank: PlatformBankDetails | null;
  /** Customers may pay holds (orders, cabin deposits) from the wallet (wallet_checkout_enabled). */
  walletEnabled?: boolean;
  /** Methods checkout accepts (payments/payment-provider.ts); BANK_TRANSFER only today. */
  methods?: string[];
}

/**
 * One read of the payment rules for everyone who explains them: the checkout
 * page (via GET /public/payment-options) and the chat/WhatsApp bots. Keeping
 * it in one place means a bot can never promise a deposit checkout refuses.
 */
@Injectable()
export class PaymentOptionsService {
  constructor(private readonly prisma: PrismaService) {}

  async getPaymentOptions(): Promise<PaymentOptions> {
    const [policy, bank, wallet] = await Promise.all([
      getOrderDepositPolicy(this.prisma),
      getPlatformBankDetails(this.prisma),
      readFlag(this.prisma as any, WALLET_CHECKOUT_KEY, true),
    ]);
    return {
      depositEnabled: policy.enabled,
      depositPercent: policy.percent,
      bank,
      walletEnabled: wallet,
      methods: Object.keys(PAYMENT_PROVIDERS),
    };
  }
}
