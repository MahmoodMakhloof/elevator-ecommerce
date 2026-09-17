import { Controller, Get } from "@nestjs/common";
import { ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { PrismaService } from "../prisma/prisma.service";
import { getPlatformBankDetails, PlatformBankDetails } from "../common/platform-settings.util";

/**
 * Where to transfer money to the platform, for everyone who has to do it:
 * customers paying a deposit or topping up a wallet, suppliers and cabin
 * factories settling a commission invoice.
 *
 * Authenticated but role-free on purpose — it is the same one public-facing
 * bank account for all of them, and every "pay us" screen was previously
 * getting it through a different, ad-hoc field.
 *
 * `null` means no admin has filled the account in yet; the caller must show
 * its empty state rather than a half-filled account.
 */
@ApiTags("platform")
@Controller("platform")
export class PlatformPaymentDetailsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get("payment-details")
  @ApiOperation({ summary: "Platform bank / InstaPay details for transfers to the platform" })
  @ApiResponse({ status: 200, description: "The account, or null when it has not been configured yet" })
  getPaymentDetails(): Promise<PlatformBankDetails | null> {
    return getPlatformBankDetails(this.prisma);
  }
}
