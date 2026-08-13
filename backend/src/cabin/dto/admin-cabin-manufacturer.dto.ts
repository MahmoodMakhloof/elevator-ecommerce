import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsString } from 'class-validator';

/**
 * The global pipe runs with implicit conversion, which turns the string
 * "false" into `true`. Parse the two boolean spellings explicitly instead.
 */
const booleanish = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.toLowerCase() === 'true' : value;

/** Admin-editable fields on a cabin factory. Catalog and pricing are excluded on purpose. */
export class UpdateCabinManufacturerDto {
  @ApiPropertyOptional({ example: 'مصنع الكبائن' })
  @IsOptional()
  @IsString()
  companyName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  descriptionAr?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  commercialRecord?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  taxId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  address?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  city?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  governorate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  logo?: string;

  @ApiPropertyOptional({ description: 'Deactivated factories disappear from the storefront' })
  @IsOptional()
  @Transform(booleanish)
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ description: 'Publish switch: unverified factories are never listed' })
  @IsOptional()
  @Transform(booleanish)
  @IsBoolean()
  isVerified?: boolean;
}
