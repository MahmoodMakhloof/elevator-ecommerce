import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsNumber,
  IsOptional,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { ToBoolean } from '../../common/decorators/to-boolean.decorator';

export class CommissionBandDto {
  @IsOptional()
  @IsNumber()
  upTo?: number | null;

  @IsNumber()
  @Min(0)
  @Max(1)
  rate: number;
}

export class UpdatePricingSettingsDto {
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  commissionRate?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  commissionMaxCap?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  minimumMarginRate?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  platformCommissionRate?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  projectCommissionRate?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  cabinCommissionRate?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  creditLimitDefault?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  cabinDepositPercent?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  returnWindowDays?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  listingStaleDays?: number;

  @IsOptional()
  @IsNumber()
  reliabilityMinScore?: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CommissionBandDto)
  commissionBands?: CommissionBandDto[];

  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  loyaltyEnabled?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  loyaltyWindowDays?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  loyaltySilverThreshold?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  loyaltyGoldThreshold?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  loyaltySilverDiscount?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  loyaltyGoldDiscount?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  loyaltyMarginGuard?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  loyaltyMonthlyCap?: number;
}
