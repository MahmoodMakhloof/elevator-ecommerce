import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsIn, IsNumber, IsOptional, IsString, MaxLength, Min, MinLength } from 'class-validator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { WalletWithdrawalService } from './wallet-withdrawal.service';
import { WITHDRAWAL_DETAILS_MAX, WITHDRAWAL_METHODS } from './wallet-withdrawal';

export class RequestWithdrawalDto {
  @ApiProperty({ enum: WITHDRAWAL_METHODS })
  @IsIn(WITHDRAWAL_METHODS as unknown as string[])
  method!: string;

  @ApiProperty({ example: 'بنك مصر — أحمد محمد — IBAN EG38…', maxLength: WITHDRAWAL_DETAILS_MAX })
  @IsString()
  @MinLength(4)
  @MaxLength(WITHDRAWAL_DETAILS_MAX)
  accountDetails!: string;

  @ApiPropertyOptional({ description: 'Default: the whole balance' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  amount?: number;
}

export class ApproveWithdrawalDto {
  @ApiProperty({ example: 'FT26120712345' })
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  reference!: string;
}

export class RejectWithdrawalDto {
  @ApiProperty({ example: 'بيانات الحساب غير مكتملة' })
  @IsString()
  @MinLength(2)
  @MaxLength(500)
  reason!: string;
}

/** The customer's «سحب الرصيد». */
@ApiTags('Wallet')
@Controller('wallet/withdrawals')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('CUSTOMER')
@ApiBearerAuth()
export class WalletWithdrawalController {
  constructor(private readonly withdrawals: WalletWithdrawalService) {}

  @Post()
  @ApiOperation({ summary: 'Ask to withdraw the wallet balance (reserved at once); one pending request at a time' })
  request(@CurrentUser() user: any, @Body() dto: RequestWithdrawalDto) {
    return this.withdrawals.request(user.id, dto);
  }

  @Get()
  @ApiOperation({ summary: 'My withdrawal requests' })
  mine(@CurrentUser() user: any) {
    return this.withdrawals.mine(user.id);
  }
}

/** Finance queue (separate path: /admin/wallet/:userId would swallow "withdrawals"). */
@ApiTags('Wallet Admin')
@Controller('admin/wallet-withdrawals')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('FINANCE', 'ADMIN')
@ApiBearerAuth()
export class WalletWithdrawalAdminController {
  constructor(private readonly withdrawals: WalletWithdrawalService) {}

  @Get()
  @ApiOperation({ summary: 'Withdrawal requests (PENDING first by default ordering)' })
  list(@Query('status') status?: string) {
    return this.withdrawals.list(status && ['PENDING', 'PAID', 'REJECTED'].includes(status) ? status : undefined);
  }

  @Post(':id/approve')
  @ApiOperation({ summary: 'Mark paid with the transfer reference' })
  approve(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ApproveWithdrawalDto) {
    return this.withdrawals.approve(id, user.id, dto.reference);
  }

  @Post(':id/reject')
  @ApiOperation({ summary: 'Reject: the reserved amount returns to the wallet' })
  reject(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RejectWithdrawalDto) {
    return this.withdrawals.reject(id, user.id, dto.reason);
  }
}
