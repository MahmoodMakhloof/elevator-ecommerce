import {
  IsString,
  IsOptional,
  IsNumber,
  IsBoolean,
  MinLength,
  MaxLength,
  IsArray,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import { ToBoolean } from '../../common/decorators/to-boolean.decorator';

export class BrandFaqDto {
  @IsString()
  @MinLength(1)
  q: string;

  @IsString()
  @MinLength(1)
  a: string;
}

export class CreateBrandDto {
  @ApiProperty({ example: 'EGEC' })
  @IsString()
  @MinLength(1)
  name: string;

  @ApiProperty({ example: 'الغانم للمصاعد', required: false })
  @IsOptional()
  @IsString()
  nameAr?: string;

  @ApiProperty({ example: 'egec', required: false, description: 'Derived from the name when omitted' })
  @IsOptional()
  @IsString()
  slug?: string;

  @ApiProperty({ example: 'https://api.montralift.com/uploads/…/egec.webp', required: false })
  @IsOptional()
  @IsString()
  logo?: string;

  @ApiProperty({ example: 'Egyptian elevator components manufacturer', required: false })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ example: 'مصنع مكونات مصاعد مصري', required: false })
  @IsOptional()
  @IsString()
  descriptionAr?: string;

  @ApiProperty({ example: 0, required: false })
  @IsOptional()
  @IsNumber()
  order?: number;

  @ApiProperty({ example: true, required: false })
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  isActive?: boolean;

  @ApiProperty({ example: 'أسعار ماكينات مصاعد مونتناري 2026 | مونترا', required: false })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  seoTitle?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  seoDescription?: string;

  @ApiProperty({ example: ['مونتنارى'], required: false, description: 'Spellings buyers search for' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  aliases?: string[];

  @ApiProperty({ example: 'Italy', required: false })
  @IsOptional()
  @IsString()
  country?: string;

  @ApiProperty({ type: [BrandFaqDto], required: false })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BrandFaqDto)
  faq?: BrandFaqDto[];
}
