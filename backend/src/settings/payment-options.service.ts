import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import {
  PlatformBankDetails,
  getOrderDepositPolicy,
  getPlatformBankDetails,
} from "../common/platform-settings.util";

/** How a customer can pay a marketplace order. There is no cash on delivery. */
export interface PaymentOptions {
  /** True when customers may pay a deposit instead of the full total. */
  depositEnabled: boolean;
  /** Fraction of the order total, e.g. 0.25. Clamped to (0, 0.99]; 0 when disabled. */
  depositPercent: number;
  /** Platform bank / InstaPay details, or null when no admin has filled them in. */
  bank: PlatformBankDetails | null;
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
    const [policy, bank] = await Promise.all([
      getOrderDepositPolicy(this.prisma),
      getPlatformBankDetails(this.prisma),
    ]);
    return { depositEnabled: policy.enabled, depositPercent: policy.percent, bank };
  }
}
