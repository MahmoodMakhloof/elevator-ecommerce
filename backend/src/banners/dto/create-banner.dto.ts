import {
  IsString,
  IsOptional,
  IsUrl,
  IsInt,
  IsBoolean,
  IsArray,
  IsIn,
  ArrayUnique,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ToBoolean } from '../../common/decorators/to-boolean.decorator';
import { BANNER_SERVICES, BannerService } from '../banner-services';

export class CreateBannerDto {
  @ApiProperty({ description: 'Banner title' })
  @IsString()
  title: string;

  @ApiPropertyOptional({ description: 'Banner title in Arabic' })
  @IsOptional()
  @IsString()
  titleAr?: string;

  @ApiPropertyOptional({ description: 'Banner description' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ description: 'Banner description in Arabic' })
  @IsOptional()
  @IsString()
  descriptionAr?: string;

  @ApiPropertyOptional({ description: 'Small line above the title' })
  @IsOptional()
  @IsString()
  eyebrow?: string;

  @ApiPropertyOptional({ description: 'Small line above the title in Arabic' })
  @IsOptional()
  @IsString()
  eyebrowAr?: string;

  @ApiPropertyOptional({
    description: 'Ordered service entry cards shown under the hero search',
    enum: BANNER_SERVICES,
    isArray: true,
  })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsIn(BANNER_SERVICES, { each: true })
  services?: BannerService[];

  @ApiProperty({ description: 'Banner image URL' })
  @IsString()
  image: string;

  @ApiPropertyOptional({ description: 'Link URL when banner is clicked' })
  @IsOptional()
  @IsUrl()
  link?: string;

  @ApiPropertyOptional({ description: 'Display order', default: 0 })
  @IsOptional()
  @IsInt()
  order?: number;

  @ApiPropertyOptional({ description: 'Is banner active', default: true })
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  isActive?: boolean;
}

