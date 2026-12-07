import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';
import { IsIn, IsInt, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';

export class CabinWalletPayDto {
  @ApiPropertyOptional({ description: 'Most to use from the wallet (default: as much as covers the deposit)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  amount?: number;

  @ApiPropertyOptional({ description: 'Client idempotency key (or the Idempotency-Key header): a retried tap replays, never debits twice' })
  @IsOptional()
  @IsString()
  @Matches(/^[A-Za-z0-9._:-]{8,80}$/)
  idempotencyKey?: string;
}

export class CabinCustomerCancelDto {
  @ApiPropertyOptional({ example: 'غيّرت المقاسات', maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class CabinDisputeDto {
  @ApiProperty({ example: 'لون الكسوة مختلف عن التصميم' })
  @IsString()
  @MinLength(5)
  @MaxLength(2000)
  reason!: string;
}

export class CabinFactoryOffersDto {
  @ApiPropertyOptional({ example: 'EG' })
  @IsOptional()
  @Matches(/^[A-Za-z]{2}$/)
  countryCode?: string;

  @ApiPropertyOptional({ example: 7 })
  @IsOptional()
  @IsInt()
  @Min(2)
  @Max(30)
  deadlineDays?: number;
}

export class ResolveCabinDisputeDto {
  @ApiProperty({ enum: ['RELEASE', 'KEEP'] })
  @IsIn(['RELEASE', 'KEEP'])
  action!: 'RELEASE' | 'KEEP';
}
