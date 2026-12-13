import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Length, Max, Min } from 'class-validator';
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

  @Get('deal-signals')
  @ApiOperation({ summary: 'Deal confirmations split: self-reported, corroborated by the trader, inferred (trader only), Montra-fulfilled' })
  dealSignals(@Query() q: DealSignalsQueryDto) {
    return this.monetization.dealSignals(q);
  }
}
