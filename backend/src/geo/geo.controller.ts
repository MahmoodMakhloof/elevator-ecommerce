import { Body, Controller, Get, Headers, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsNumber, IsObject, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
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

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  vatRate?: number;

  @IsOptional()
  @IsObject()
  proDocs?: Record<string, string[]>;

  @IsOptional()
  @IsNumber()
  sortOrder?: number;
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
  @ApiOperation({ summary: 'Enable a country, set VAT or required verification documents' })
  update(@Param('code') code: string, @Body() dto: UpdateCountryDto) {
    return this.geo.adminUpdateCountry(code, dto);
  }

  @Post('countries/:code/regions')
  @ApiOperation({ summary: 'Add a region to a country' })
  addRegion(@Param('code') code: string, @Body() dto: AddRegionDto) {
    return this.geo.adminAddRegion(code, dto.nameAr.trim(), dto.nameEn.trim());
  }
}
