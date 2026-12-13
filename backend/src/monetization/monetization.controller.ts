import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsInt, IsOptional, IsString, Length, Max, Min } from 'class-validator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { MonetizationService } from './monetization.service';

class DealSignalsQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(365)
  days?: number;

  @IsOptional() @IsString() @Length(2, 2)
  countryCode?: string;
}

class ChannelActionDto {
  @IsOptional() @IsBoolean()
  dryRun?: boolean;

  @IsOptional() @IsArray() @ArrayMaxSize(10) @IsString({ each: true })
  confirmOpen?: string[];
}

@ApiTags('admin/monetization')
@Controller('admin/monetization')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
export class MonetizationController {
  constructor(private readonly monetization: MonetizationService) {}

  @Get('readiness')
  @ApiOperation({ summary: 'Per profit switch: payable?, earliest date, KPI gates (first-offer time, response rate, deal coverage, ops SLA), recommended opening order' })
  readiness() {
    return this.monetization.readiness();
  }

  @Get('channels')
  @ApiOperation({ summary: '«لوحة القنوات»: each channel with its state (OPEN | CLOSED | PARTIAL), switches, config and close problems' })
  channels() {
    return this.monetization.channels();
  }

  @Post('channels/:channel/close')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Close a channel (one batch; 409 CHANNEL_NOT_READY lists the blockers; dryRun previews). Applies to new jobs/orders only.' })
  closeChannel(@Param('channel') channel: string, @Body() dto: ChannelActionDto, @CurrentUser('id') adminId: string) {
    return this.monetization.setChannel(channel, 'close', dto ?? {}, adminId);
  }

  @Post('channels/:channel/open')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reopen a channel to its simple, direct state (never blocked)' })
  openChannel(@Param('channel') channel: string, @Body() dto: ChannelActionDto, @CurrentUser('id') adminId: string) {
    return this.monetization.setChannel(channel, 'open', dto ?? {}, adminId);
  }

  @Get('deal-signals')
  @ApiOperation({ summary: 'Deal confirmations split: self-reported, corroborated by the trader, inferred (trader only), Montra-fulfilled' })
  dealSignals(@Query() q: DealSignalsQueryDto) {
    return this.monetization.dealSignals(q);
  }
}
