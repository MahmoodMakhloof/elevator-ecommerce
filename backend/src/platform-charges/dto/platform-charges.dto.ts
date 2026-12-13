import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, MaxLength, Min, Max, MinLength } from 'class-validator';
import { CHARGE_KINDS, CHARGE_STATUSES } from '../platform-charge-policy';

export class ChargeListQueryDto {
  @ApiPropertyOptional({ enum: CHARGE_STATUSES }) @IsOptional() @IsIn(CHARGE_STATUSES as unknown as string[])
  status?: string;

  @ApiPropertyOptional({ enum: CHARGE_KINDS }) @IsOptional() @IsIn(CHARGE_KINDS as unknown as string[])
  kind?: string;

  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(1000)
  page?: number;

  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100)
  pageSize?: number;
}

export class ChargeReceiptDto {
  @ApiProperty({ description: 'URL returned by POST /upload/receipt' })
  @IsString() @MaxLength(500)
  proofImageUrl!: string;
}

export class UsedFeaturedChargeDto {
  @ApiProperty() @IsUUID()
  listingId!: string;
}

export class ChargeReasonDto {
  @ApiProperty({ minLength: 3, maxLength: 500 }) @IsString() @MinLength(3) @MaxLength(500)
  reason!: string;
}
