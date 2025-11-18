import { IsString, IsNumber, IsOptional, IsArray, Min, IsBoolean } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateProductDto {
  @ApiProperty({ example: 'Elevator Motor 5HP' })
  @IsString()
  name: string;

  @ApiProperty({ example: 'محرك مصعد 5 حصان', required: false })
  @IsOptional()
  @IsString()
  nameAr?: string;

  @ApiProperty({ example: 'High quality elevator motor...' })
  @IsString()
  description: string;

  @ApiProperty({ example: 'محرك مصعد عالي الجودة...', required: false })
  @IsOptional()
  @IsString()
  descriptionAr?: string;

  @ApiProperty({ example: 5000 })
  @IsNumber()
  @Min(0)
  price: number;

  @ApiProperty({ example: 10 })
  @IsNumber()
  @Min(0)
  stock: number;

  @ApiProperty({ example: 'MOT-5HP-001' })
  @IsString()
  sku: string;

  @ApiProperty({ example: 'Schindler', required: false })
  @IsOptional()
  @IsString()
  brand?: string;

  @ApiProperty({ example: 'EM-5000', required: false })
  @IsOptional()
  @IsString()
  model?: string;

  @ApiProperty({ example: 'category-id-here' })
  @IsString()
  categoryId: string;

  @ApiProperty({ example: ['https://example.com/image1.jpg'], required: false })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  images?: string[];

  @ApiProperty({ example: false, required: false })
  @IsOptional()
  @IsBoolean()
  isFeatured?: boolean;
}

