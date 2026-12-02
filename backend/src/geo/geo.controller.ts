import { Body, Controller, Delete, Get, Headers, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { Public } from '../common/decorators/public.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { GeoService } from './geo.service';
import { COUNTRY_LOCALES, COUNTRY_PAYMENT_METHODS } from './commerce';

const toBool = ({ obj, key }: { obj: any; key: string }) => obj[key] === true || String(obj[key]).toLowerCase() === 'true';

class RegionsQueryDto {
  /** Only regions the parts store ships to (checkout). */
  @IsOptional()
  @Transform(toBool)
  @IsBoolean()
  ordersEnabled?: boolean;
}

class ZonesQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(2)
  country?: string;

  @IsOptional()
  @Transform(toBool)
  @IsBoolean()
  ordersEnabled?: boolean;
}

class ValidatePhoneDto {
  @IsString()
  @MaxLength(2)
  country!: string;

  @IsString()
  @MaxLength(32)
  phone!: string;
}

class LinkSectionDto {
  /** Null unlinks. */
  @IsOptional()
  @IsString()
  regionId?: string | null;
}

class CountriesQueryDto {
  /** Include countries Montra does not serve yet (for phone pickers). */
  @IsOptional()
  @Transform(({ obj, key }) => obj[key] === true || String(obj[key]).toLowerCase() === 'true')
  @IsBoolean()
  all?: boolean;
}

class UpdateCountryDto {
  @IsOptional()
  @IsBoolean()
  isEnabled?: boolean;

  /** Open the parts store (checkout) in this country. */
  @IsOptional()
  @IsBoolean()
  storeEnabled?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  vatRate?: number;

  @IsOptional()
  @IsObject()
  proDocs?: Record<string, string[]>;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000)
  sortOrder?: number;

  /** Days off, 0 = Sunday … 6 = Saturday (e.g. [5, 6] = Friday and Saturday). */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(7)
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(6, { each: true })
  weekendDays?: number[];

  /** Minor units of the currency (KWD 3, IQD 0). Offers are rounded to it. */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(3)
  currencyDecimals?: number;

  /** ISO 4217 code, e.g. EGP. */
  @IsOptional()
  @IsString()
  @MaxLength(3)
  currency?: string;

  /** Mobile national-number regex, anchored (^…$); null = code default. */
  @IsOptional()
  @IsString()
  @MaxLength(120)
  mobilePattern?: string | null;

  @IsOptional()
  @IsInt()
  @Min(4)
  @Max(14)
  phoneMinLength?: number | null;

  @IsOptional()
  @IsInt()
  @Min(4)
  @Max(14)
  phoneMaxLength?: number | null;

  @IsOptional()
  @IsArray()
  @IsIn(COUNTRY_PAYMENT_METHODS as unknown as string[], { each: true })
  paymentMethods?: string[];

  @IsOptional()
  @IsIn(COUNTRY_LOCALES as unknown as string[])
  defaultLocale?: string;
}

class RegionGeoFields {
  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number | null;

  /** The parts store ships here. */
  @IsOptional()
  @IsBoolean()
  ordersEnabled?: boolean;
}

class UpdateRegionDto extends RegionGeoFields {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  nameAr?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  nameEn?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000)
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

class AddRegionDto extends RegionGeoFields {
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  nameAr!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(100)
  nameEn!: string;
}

@ApiTags('geo')
@Controller('geo')
@Public()
export class GeoController {
  constructor(private readonly geo: GeoService) {}

  @Get('countries')
  @ApiOperation({ summary: 'Countries Montra serves (all=true: every Arab country, e.g. for phone input)' })
  countries(@Query() q: CountriesQueryDto) {
    return this.geo.countries(!!q.all);
  }

  @Get('countries/:code/regions')
  @ApiOperation({ summary: 'Regions (governorates, emirates…) of a country; ordersEnabled=true: the ones the store ships to (with sectionId)' })
  regions(@Param('code') code: string, @Query() q: RegionsQueryDto) {
    return this.geo.regions(code, { ordersEnabled: !!q.ordersEnabled });
  }

  @Get('countries/:code/commerce')
  @ApiOperation({ summary: 'Currency, VAT, payment methods, store open/closed and default language of a country' })
  commerce(@Param('code') code: string) {
    return this.geo.commerce(code);
  }

  @Get('delivery-zones')
  @ApiOperation({ summary: 'Delivery zones (one per region; id = legacy section id) for checkout, shipping estimates and trader coverage' })
  zones(@Query() q: ZonesQueryDto) {
    return this.geo.deliveryZones({ countryCode: q.country, ordersEnabled: !!q.ordersEnabled });
  }

  @Post('validate-phone')
  @ApiOperation({ summary: "Checks a phone against a country's format; returns the E.164 form or 400 INVALID_PHONE" })
  async validatePhone(@Body() dto: ValidatePhoneDto) {
    const p = await this.geo.validatePhone(dto.country, dto.phone);
    return { e164: p.e164, countryCode: p.countryCode, national: p.national };
  }

  @Get('detect')
  @ApiOperation({ summary: "Pre-selection for the request country, from the visitor's location (a hint only)" })
  detect(@Headers() headers: Record<string, string | string[] | undefined>) {
    return this.geo.detect(headers);
  }
}

@ApiTags('admin')
@Controller('admin/geo')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
export class GeoAdminController {
  constructor(private readonly geo: GeoService) {}

  @Get('countries')
  @ApiOperation({ summary: 'All countries, enabled or not' })
  list() {
    return this.geo.countries(true);
  }

  @Patch('countries/:code')
  @ApiOperation({ summary: 'Enable a country; set VAT, weekend days, currency decimals, sort order or verification documents' })
  update(@Param('code') code: string, @Body() dto: UpdateCountryDto) {
    return this.geo.adminUpdateCountry(code, dto);
  }

  @Get('countries/:code/regions')
  @ApiOperation({ summary: "A country's regions, inactive ones included, with how many requests use each" })
  regions(@Param('code') code: string) {
    return this.geo.adminRegions(code);
  }

  @Post('countries/:code/regions')
  @ApiOperation({ summary: 'Add a region to a country' })
  addRegion(@Param('code') code: string, @Body() dto: AddRegionDto) {
    return this.geo.adminAddRegion(code, dto.nameAr.trim(), dto.nameEn.trim(), {
      latitude: dto.latitude,
      longitude: dto.longitude,
      ordersEnabled: dto.ordersEnabled,
    });
  }

  @Post('regions/:id/zone')
  @ApiOperation({ summary: "Create or refresh the region's delivery zone (store countries; needs coordinates)" })
  ensureZone(@Param('id', ParseUUIDPipe) id: string) {
    return this.geo.adminEnsureZone(id);
  }

  @Get('delivery-zones')
  @ApiOperation({ summary: 'All delivery zones, inactive ones included' })
  zones(@Query() q: ZonesQueryDto) {
    return this.geo.deliveryZones({ countryCode: q.country, includeInactive: true });
  }

  @Get('legacy-sections')
  @ApiOperation({ summary: 'Legacy sections not linked to a region yet, with a suggested region' })
  legacySections() {
    return this.geo.adminLegacySections();
  }

  @Patch('legacy-sections/:id')
  @ApiOperation({ summary: 'Link a legacy section to a region (null unlinks)' })
  linkSection(@Param('id', ParseUUIDPipe) id: string, @Body() dto: LinkSectionDto) {
    return this.geo.adminLinkSection(id, dto.regionId ?? null);
  }

  @Post('backfill-regions')
  @ApiOperation({ summary: 'Map legacy governorate texts to regions where regionId is still empty (idempotent)' })
  backfill() {
    return this.geo.backfillRegions();
  }

  @Patch('regions/:id')
  @ApiOperation({ summary: 'Rename, reorder, activate or deactivate a region' })
  updateRegion(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateRegionDto) {
    return this.geo.adminUpdateRegion(id, dto);
  }

  @Delete('regions/:id')
  @ApiOperation({ summary: 'Delete a region no request uses (deactivate it otherwise)' })
  deleteRegion(@Param('id', ParseUUIDPipe) id: string) {
    return this.geo.adminDeleteRegion(id);
  }
}
