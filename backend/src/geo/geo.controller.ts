import { Body, Controller, Delete, Get, Headers, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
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
}

class UpdateRegionDto {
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

class AddRegionDto {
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
  @ApiOperation({ summary: 'Regions (governorates, emirates…) of a country' })
  regions(@Param('code') code: string) {
    return this.geo.regions(code);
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
    return this.geo.adminAddRegion(code, dto.nameAr.trim(), dto.nameEn.trim());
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
