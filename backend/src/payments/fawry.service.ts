import { Injectable, InternalServerErrorException } from "@nestjs/common";
import axios from "axios";
import crypto from "crypto";

@Injectable()
export class FawryService {
  private readonly baseUrl =
    process.env.FAWRY_API_BASE_URL ||
    "https://www.atfawry.com/ECommerceWeb/Fawry/payments";
  private readonly merchantCode = process.env.FAWRY_MERCHANT_CODE;
  private readonly secretKey = process.env.FAWRY_SECRET_KEY;

  async createPayment(
    orderId: string,
    amount: number,
    customerEmail: string,
    customerMobile: string
  ) {
    if (!this.merchantCode || !this.secretKey) {
      // In development, return a mocked payment response so flows can be tested without real keys
      if (process.env.NODE_ENV !== "production") {
        const amountStr = Number(amount).toFixed(2);
        return {
          status: "MOCKED",
          redirectUrl: `https://sandbox.fawry.mock/pay/${orderId}`,
          paymentReference: `MOCK-${orderId}`,
          orderId,
          amount: amountStr,
          currencyCode: "EGP",
        } as const;
      }
      throw new InternalServerErrorException(
        "Fawry configuration missing: FAWRY_MERCHANT_CODE/FAWRY_SECRET_KEY"
      );
    }

    const amountStr = Number(amount).toFixed(2);
    const paymentData = {
      merchantCode: this.merchantCode,
      merchantRefNum: orderId,
      customerProfileId: customerEmail,
      customerMobile: customerMobile,
      amount: amountStr,
      currencyCode: "EGP",
      paymentMethod: "PAYATFAWRY",
      description: `Payment for order ${orderId}`,
      signature: this.generateSignature(orderId, amountStr, customerEmail),
    };

    try {
      const response = await axios.post(`${this.baseUrl}/init`, paymentData, {
        timeout: 10_000,
        headers: { "Content-Type": "application/json" },
      });
      return response.data;
    } catch (error) {
      const err: any = error;
      const details = err?.response?.data || err?.message;
      console.error("Fawry payment creation failed:", details);
      throw new InternalServerErrorException("Failed to create Fawry payment");
    }
  }

  private generateSignature(
    orderId: string,
    amount: string,
    customerEmail: string
  ): string {
    const stringToSign = `${this.merchantCode}${orderId}${customerEmail}${amount}${this.secretKey}`;
    return crypto.createHash("sha256").update(stringToSign).digest("hex");
  }
}
