import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateQrDto {
  @ApiProperty({ enum: ['SHOP', 'CAMPAIGN'] }) @IsIn(['SHOP', 'CAMPAIGN']) kind!: 'SHOP' | 'CAMPAIGN';
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(120) label!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(64) traderId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) campaign?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2) countryCode?: string;
}

export class UpdateQrDto {
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(2) @MaxLength(120) label?: string;
}
