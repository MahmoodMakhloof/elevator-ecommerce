import { Injectable, InternalServerErrorException } from "@nestjs/common";
import Stripe from "stripe";

@Injectable()
export class PaymentsService {
  private stripe: Stripe | null = null;

  constructor() {
    const key = process.env.STRIPE_SECRET;
    if (key) {
      // Do not force apiVersion string to avoid type mismatches with installed stripe types
      this.stripe = new Stripe(key);
    }
  }

  async createPaymentIntent(amount: number, currency = "EGP") {
    if (!this.stripe) {
      // Return a mock client secret for local/dev when Stripe isn't configured
      return { clientSecret: `mock_${Date.now()}`, amount, currency };
    }

    try {
      const paymentIntent = await this.stripe.paymentIntents.create({
        amount: Math.round(amount),
        currency: currency.toLowerCase(),
      });

      return { clientSecret: paymentIntent.client_secret, amount, currency };
    } catch (err) {
      throw new InternalServerErrorException("Payment provider error");
    }
  }
}
