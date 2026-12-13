import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { booleanish } from '../../common/boolean.util';
import {
  IsString,
  IsOptional,
  IsObject,
  IsArray,
  IsBoolean,
  IsInt,
  IsNumber,
  Min,
  MinLength,
  MaxLength,
  ArrayMinSize,
  ArrayMaxSize,
  ValidateNested,
  ValidateIf,
} from 'class-validator';

export class CreateItemDto {
  @ApiProperty({ example: 'Elevator Door - Semi Automatic' })
  @IsString()
  @MinLength(1)
  name: string;

  @ApiPropertyOptional({ example: 'باب مصعد - نصف أوتوماتيك' })
  @IsOptional()
  @IsString()
  nameAr?: string;

  @ApiPropertyOptional({ example: 'High quality semi-automatic elevator door' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ example: 'باب مصعد عالي الجودة' })
  @IsOptional()
  @IsString()
  descriptionAr?: string;

  @ApiPropertyOptional({
    example: 'سعر ماكينة مصعد مونتناري 10 حصان سرعتين | مونترا',
    description: 'Search-result title. Empty = derived from the name.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  seoTitle?: string;

  @ApiPropertyOptional({ description: 'Search-result description. Empty = derived from the name.' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  seoDescription?: string;

  @ApiPropertyOptional({
    example: 'KM-51 0042',
    description: 'Manufacturer part number as printed on the part. Empty clears it.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  mpn?: string;

  @ApiPropertyOptional({
    example: ['OEM-77', 'AB-1000'],
    description: 'Other manufacturers / OEM numbers for the same part (max 30).',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  oemPartNumbers?: string[];

  @ApiProperty({ example: 'category-uuid-here' })
  @IsString()
  categoryId: string;

  @ApiPropertyOptional({ example: 'Otis', description: 'Denormalised brand name (legacy)' })
  @IsOptional()
  @IsString()
  brand?: string;

  @ApiPropertyOptional({
    example: 'brand-uuid-here',
    description: 'Linked Brand. Send null to unlink.',
    nullable: true,
  })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  brandId?: string | null;

  @ApiPropertyOptional({
    example: {
      origin: 'TURKEY',
      capacity: 1000,
      speed: 1.0,
      doorType: 'SEMI_AUTOMATIC',
    },
    description: 'Flexible JSON specifications',
  })
  @IsOptional()
  @IsObject()
  specifications?: Record<string, any>;

  @ApiPropertyOptional({
    example: ['https://example.com/image1.jpg', 'https://example.com/image2.jpg'],
    description: 'Array of image URLs',
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  images?: string[];

  @ApiPropertyOptional({ example: 10, description: 'Minimum stock threshold for low stock warnings', default: 10 })
  @IsOptional()
  @IsInt()
  @Min(0)
  minStock?: number;

  @ApiPropertyOptional({
    example: true,
    default: true,
    description:
      'Hidden from the storefront when false. Existing orders and supplier listings are unaffected.',
  })
  @IsOptional()
  // Without this the global pipe's implicit conversion turns the STRING "false"
  // into `true`, so a spreadsheet import would enable what it meant to disable.
  @Transform(booleanish)
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ example: 30.5, description: 'Length in cm (for shipping cost calculation)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  length?: number;

  @ApiPropertyOptional({ example: 20.0, description: 'Width in cm (for shipping cost calculation)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  width?: number;

  @ApiPropertyOptional({ example: 15.5, description: 'Height in cm (for shipping cost calculation)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  height?: number;

  @ApiPropertyOptional({ example: 2.5, description: 'Weight in kg (for shipping cost calculation)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  weight?: number;
}

