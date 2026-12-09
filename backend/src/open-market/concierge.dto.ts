import { ApiProperty, ApiPropertyOptional, OmitType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { ATTRIBUTION_CHANNELS } from '../growth/attribution';
import { MAX_LINES } from './market-lines';
import { MAX_IMAGES } from './open-market.util';
import { PartRequestLineDto } from './dto/open-market.dto';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** A line an admin types for the customer: no photos on the line itself (photos belong to the request). */
export class ConciergeLineDto extends OmitType(PartRequestLineDto, ['images'] as const) {}

/** POST /admin/concierge/requests — open a request on behalf of a customer who wrote or called. */
export class ConciergeRequestDto {
  @ApiProperty({ enum: ['WHATSAPP', 'PHONE'], description: 'Where the customer came from; PHONE = a logged call.' })
  @IsIn(['WHATSAPP', 'PHONE'])
  source!: 'WHATSAPP' | 'PHONE';

  @ApiProperty({ example: '+201012345678', description: 'The customer\'s phone (E.164, or local with the delivery country).' })
  @Transform(trim)
  @IsString()
  @MinLength(7)
  @MaxLength(32)
  phone!: string;

  @ApiPropertyOptional({ description: 'Only used when a new (shadow) customer has to be created.' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional({ enum: ['ar', 'en'], description: 'Language of the customer (messages and a new account). Default ar.' })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  locale?: string;

  @ApiProperty({ example: 'EG', description: 'Delivery country; also reads a local phone number.' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @Matches(/^[A-Z]{2}$/)
  countryCode!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  regionId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  city?: string;

  @ApiProperty({ type: [ConciergeLineDto], description: `1..${MAX_LINES} items the customer asked for` })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_LINES)
  @ValidateNested({ each: true })
  @Type(() => ConciergeLineDto)
  lines!: ConciergeLineDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(4000)
  description?: string;

  @ApiPropertyOptional({ description: 'The WhatsApp conversation the request comes from (its photos / voice notes can be attached).' })
  @IsOptional()
  @IsUUID()
  conversationId?: string;

  @ApiPropertyOptional({ type: [String], description: 'Messages of that conversation whose photo / voice note go on the request.' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_IMAGES + 1)
  @IsUUID('all', { each: true })
  mediaMessageIds?: string[];

  @ApiPropertyOptional({ enum: ATTRIBUTION_CHANNELS, description: 'Overrides the channel (default: WHATSAPP / PHONE).' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @IsIn([...ATTRIBUTION_CHANNELS])
  channel?: string;

  @ApiPropertyOptional({ example: 'spring_sale' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  campaign?: string;

  @ApiPropertyOptional({ example: '/elevator-parts/monarch', description: 'The page that first brought the customer, if known (path only).' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(300)
  landingPath?: string;

  @ApiPropertyOptional({ default: true, description: 'Send the customer the tracking link (WhatsApp).' })
  @IsOptional()
  @IsBoolean()
  notify?: boolean;
}

export class ConciergeLookupQueryDto {
  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(7)
  @MaxLength(32)
  phone!: string;

  @ApiPropertyOptional({ example: 'EG' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @Matches(/^[A-Z]{2}$/)
  countryCode?: string;
}
