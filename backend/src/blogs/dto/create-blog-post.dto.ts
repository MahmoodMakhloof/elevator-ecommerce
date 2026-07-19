import {
  IsString,
  IsOptional,
  IsBoolean,
  IsEnum,
  IsDateString,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BlogStatus } from '@prisma/client';
import { ToBoolean } from '../../common/decorators/to-boolean.decorator';

export class CreateBlogPostDto {
  @ApiProperty({ description: 'Post title (base / English)' })
  @IsString()
  title: string;

  @ApiPropertyOptional({ description: 'Post title in Arabic' })
  @IsOptional()
  @IsString()
  titleAr?: string;

  @ApiPropertyOptional({ description: 'URL slug (auto-generated from title if omitted)' })
  @IsOptional()
  @IsString()
  slug?: string;

  @ApiPropertyOptional({ description: 'Short summary (base / English)' })
  @IsOptional()
  @IsString()
  excerpt?: string;

  @ApiPropertyOptional({ description: 'Short summary in Arabic' })
  @IsOptional()
  @IsString()
  excerptAr?: string;

  @ApiProperty({ description: 'Body HTML (base / English)' })
  @IsString()
  content: string;

  @ApiPropertyOptional({ description: 'Body HTML in Arabic' })
  @IsOptional()
  @IsString()
  contentAr?: string;

  @ApiPropertyOptional({ description: 'Cover image URL' })
  @IsOptional()
  @IsString()
  coverImage?: string;

  @ApiPropertyOptional({ description: 'Author byline' })
  @IsOptional()
  @IsString()
  author?: string;

  @ApiPropertyOptional({ description: 'SEO meta title (base / English)' })
  @IsOptional()
  @IsString()
  metaTitle?: string;

  @ApiPropertyOptional({ description: 'SEO meta title in Arabic' })
  @IsOptional()
  @IsString()
  metaTitleAr?: string;

  @ApiPropertyOptional({ description: 'SEO meta description (base / English)' })
  @IsOptional()
  @IsString()
  metaDescription?: string;

  @ApiPropertyOptional({ description: 'SEO meta description in Arabic' })
  @IsOptional()
  @IsString()
  metaDescriptionAr?: string;

  @ApiPropertyOptional({ description: 'Blog category id' })
  @IsOptional()
  @IsString()
  categoryId?: string;

  @ApiPropertyOptional({ description: 'Show in the featured section', default: false })
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  isFeatured?: boolean;

  @ApiPropertyOptional({ enum: BlogStatus, default: BlogStatus.DRAFT })
  @IsOptional()
  @IsEnum(BlogStatus)
  status?: BlogStatus;

  @ApiPropertyOptional({ description: 'Publish date (ISO). Defaults to now on first publish.' })
  @IsOptional()
  @IsDateString()
  publishedAt?: string;
}
