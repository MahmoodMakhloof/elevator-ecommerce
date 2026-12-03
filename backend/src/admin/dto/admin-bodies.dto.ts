import { ArgumentMetadata, BadRequestException, Injectable, ParseArrayPipe } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { ListingReviewAction } from '../admin-listings.service';

/** PATCH /admin/listings/:id/review */
export class ListingReviewDto {
  @ApiProperty({ enum: ['APPROVE', 'REJECT'] })
  @IsIn(['APPROVE', 'REJECT'])
  action!: ListingReviewAction;
}

/** POST /admin/settlements/traders/:traderId — deprecated stub; old body still accepted. */
export class AdminSettlementDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  attachmentUrl?: string;
}

/** One entry of PATCH /admin/settings (the body is a bare JSON array of these). */
export class SystemSettingEntryDto {
  @ApiProperty({ example: 'supplier_accept_timeout_minutes' })
  @IsString()
  @MaxLength(100)
  @Matches(/^[A-Za-z0-9_.:-]+$/, { message: 'key may only contain letters, digits, _ . : -' })
  key!: string;

  /** Plain value or a JSON string (bank details, shipping rates). Stored in a TEXT column. */
  @ApiProperty()
  @IsString()
  @MaxLength(65_000)
  value!: string;

  /**
   * `updatedAt` this editor last read for the key (null = it had no row).
   * A newer stored row is refused with 409 SETTINGS_STALE. Omitted = unchecked.
   */
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  expectedUpdatedAt?: string | null;
}

export const MAX_SETTINGS_PER_UPDATE = 200;

/**
 * Validates the bare-array body of PATCH /admin/settings. A class DTO cannot
 * describe a top-level array, and the global ValidationPipe skips Array
 * metatypes, so without this each entry reached Prisma unchecked.
 */
@Injectable()
export class SystemSettingsArrayPipe extends ParseArrayPipe {
  constructor() {
    super({
      items: SystemSettingEntryDto,
      whitelist: true,
      forbidNonWhitelisted: true,
      // No implicit conversion: it would stringify an object value to
      // "[object Object]" and let it through. The admin UI sends strings.
    });
  }

  async transform(value: any, metadata: ArgumentMetadata): Promise<any> {
    if (!Array.isArray(value)) {
      throw new BadRequestException('settings must be an array of { key, value }');
    }
    if (value.length === 0 || value.length > MAX_SETTINGS_PER_UPDATE) {
      throw new BadRequestException(`settings must contain between 1 and ${MAX_SETTINGS_PER_UPDATE} entries`);
    }
    return super.transform(value, metadata);
  }
}
