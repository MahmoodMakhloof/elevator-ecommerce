import { IsString, IsOptional, IsNumber, IsBoolean } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { ToBoolean } from '../../common/decorators/to-boolean.decorator';

export class CreateCategoryDto {
  @ApiProperty({ example: 'Motors' })
  @IsString()
  name: string;

  @ApiProperty({ example: 'محركات', required: false })
  @IsOptional()
  @IsString()
  nameAr?: string;

  @ApiProperty({ example: 'motors', required: false })
  @IsOptional()
  @IsString()
  slug?: string;

  @ApiProperty({ example: 'Elevator motors', required: false })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ example: 'محركات المصاعد', required: false })
  @IsOptional()
  @IsString()
  descriptionAr?: string;

  @ApiProperty({ example: 'https://example.com/image.jpg', required: false })
  @IsOptional()
  @IsString()
  image?: string;

  @ApiProperty({ example: 'parent-category-id', required: false })
  @IsOptional()
  @IsString()
  parentId?: string;

  @ApiProperty({ example: 0, required: false })
  @IsOptional()
  @IsNumber()
  order?: number;

  @ApiProperty({ example: true, required: false })
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  isActive?: boolean;
}

