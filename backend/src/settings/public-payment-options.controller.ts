import { Controller, Get } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Public } from "../common/decorators/public.decorator";
import { PaymentOptions, PaymentOptionsService } from "./payment-options.service";

/**
 * Anonymous by design: checkout shows the FULL/DEPOSIT choice before login is
 * re-checked, and the bots answer "how do I pay?" for guests. It exposes the
 * same bank account the "pay us" screens already show.
 */
@ApiTags("public")
@Controller("public/payment-options")
export class PublicPaymentOptionsController {
  constructor(private readonly paymentOptions: PaymentOptionsService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: "How customers pay: full transfer, optional deposit percent, platform bank/InstaPay details" })
  getPaymentOptions(): Promise<PaymentOptions> {
    return this.paymentOptions.getPaymentOptions();
  }
}
