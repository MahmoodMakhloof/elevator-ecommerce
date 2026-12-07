import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { WalletTopupStatus } from "@prisma/client";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { Roles } from "../common/decorators/roles.decorator";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { WalletService } from "./wallet.service";
import { WalletTopupService } from "./wallet-topup.service";
import { ManualEntryDto, RejectTopupDto } from "./dto/wallet.dto";

@ApiTags("Wallet Admin")
@Controller("admin/wallet")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles("FINANCE", "ADMIN")
@ApiBearerAuth()
export class WalletAdminController {
  constructor(
    private readonly wallet: WalletService,
    private readonly topups: WalletTopupService,
  ) {}

  @Get("topups")
  queue(@Query("status") status?: WalletTopupStatus) {
    return this.topups.listQueue(status);
  }

  @Post("topups/:id/confirm")
  confirm(@CurrentUser() user: any, @Param("id", ParseUUIDPipe) id: string) {
    return this.topups.confirmTopup(id, user.id);
  }

  @Post("topups/:id/reject")
  reject(
    @CurrentUser() user: any,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: RejectTopupDto,
  ) {
    return this.topups.rejectTopup(id, user.id, dto.reason);
  }

  /** Manual entries above the approval threshold waiting for a second staff approver (security audit 2026-12-07). */
  @Get("adjustments")
  adjustments(@Query("status") status?: string) {
    const s = status && ["PENDING", "APPROVED", "REJECTED"].includes(status) ? status : "PENDING";
    return this.wallet.listAdjustmentRequests(s);
  }

  /** Second approver: an admin or superadmin other than the requester (FINANCE cannot approve). */
  @Post("adjustments/:id/approve")
  @Roles("ADMIN")
  approveAdjustment(@CurrentUser() user: any, @Param("id", ParseUUIDPipe) id: string) {
    return this.wallet.approveAdjustment(id, { id: user.id, role: user.role, isSuperAdmin: !!user.isSuperAdmin });
  }

  @Post("adjustments/:id/reject")
  @Roles("ADMIN")
  rejectAdjustment(@CurrentUser() user: any, @Param("id", ParseUUIDPipe) id: string, @Body() dto: RejectTopupDto) {
    return this.wallet.rejectAdjustment(id, { id: user.id, role: user.role, isSuperAdmin: !!user.isSuperAdmin }, dto.reason);
  }

  @Get(":userId")
  async view(@Param("userId", ParseUUIDPipe) userId: string) {
    const summary = await this.wallet.getWalletSummary(userId);
    const reconcile = await this.wallet.reconcile(userId);
    const transactions = (await this.wallet.getTransactions(userId, 1, 50)).data;
    return { summary, reconcile, transactions };
  }

  @Post(":userId/credit")
  credit(
    @CurrentUser() user: any,
    @Param("userId", ParseUUIDPipe) userId: string,
    @Body() dto: ManualEntryDto,
  ) {
    return this.wallet.manualCredit(userId, dto, user.id);
  }

  @Post(":userId/debit")
  debit(
    @CurrentUser() user: any,
    @Param("userId", ParseUUIDPipe) userId: string,
    @Body() dto: ManualEntryDto,
  ) {
    return this.wallet.manualDebit(userId, dto, user.id);
  }
}
