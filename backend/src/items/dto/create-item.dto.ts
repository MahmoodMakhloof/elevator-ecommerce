import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsObject,
  IsArray,
  IsInt,
  Min,
  MinLength,
  ArrayMinSize,
  ValidateNested,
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

  @ApiProperty({ example: 'category-uuid-here' })
  @IsString()
  categoryId: string;

  @ApiPropertyOptional({ example: 'Otis' })
  @IsOptional()
  @IsString()
  brand?: string;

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
}

