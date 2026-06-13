import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { Roles } from "../common/decorators/roles.decorator";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { WalletService } from "./wallet.service";
import { WalletTopupService } from "./wallet-topup.service";
import { CreateTopupDto, SubmitReceiptDto } from "./dto/wallet.dto";

@ApiTags("Wallet")
@Controller("wallet")
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class WalletController {
  constructor(
    private readonly wallet: WalletService,
    private readonly topups: WalletTopupService,
  ) {}

  @Get()
  @Roles("CUSTOMER")
  getMyWallet(@CurrentUser() user: any) {
    return this.wallet.getWalletSummary(user.id);
  }

  @Get("transactions")
  @Roles("CUSTOMER")
  getTransactions(@CurrentUser() user: any, @Query("page") page = "1") {
    return this.wallet.getTransactions(user.id, parseInt(page, 10) || 1, 20);
  }

  @Get("topups")
  @Roles("CUSTOMER")
  listMyTopups(@CurrentUser() user: any) {
    return this.topups.listMyTopups(user.id);
  }

  @Post("topups")
  @Roles("CUSTOMER")
  createTopup(@CurrentUser() user: any, @Body() dto: CreateTopupDto) {
    return this.topups.createTopup(user.id, dto);
  }

  @Post("topups/:id/receipt")
  @Roles("CUSTOMER")
  submitReceipt(
    @CurrentUser() user: any,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: SubmitReceiptDto,
  ) {
    return this.topups.submitReceipt(user.id, id, dto);
  }

  @Post("topups/:id/cancel")
  @Roles("CUSTOMER")
  cancelTopup(@CurrentUser() user: any, @Param("id", ParseUUIDPipe) id: string) {
    return this.topups.cancelTopup(user.id, id);
  }
}
