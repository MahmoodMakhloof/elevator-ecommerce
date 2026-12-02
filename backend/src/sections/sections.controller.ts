import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { SectionsService } from './sections.service';
import { CreateSectionDto } from './dto/create-section.dto';
import { UpdateSectionDto } from './dto/update-section.dto';
import { CreateCountryDto } from './dto/create-country.dto';
import { CalculateDistanceDto } from './dto/calculate-distance.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Public } from '../common/decorators/public.decorator';

/**
 * DEPRECATED (geo unification, docs/GEOGRAPHY.md): clients read regions and
 * delivery zones from /geo (GET /geo/countries/:code/regions, GET
 * /geo/delivery-zones); admins manage them at /admin/geo. Kept for one phase
 * for older app builds.
 */
@ApiTags('sections')
@Controller('sections')
export class SectionsController {
  constructor(private readonly sectionsService: SectionsService) {}

  // ========== Admin Endpoints ==========

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a new section' })
  create(@Body() createSectionDto: CreateSectionDto) {
    return this.sectionsService.create(createSectionDto);
  }

  @Public()
  @Get()
  @ApiOperation({ summary: 'Get all sections (filterable by countryId, isActive and ordersEnabled)' })
  findAll(
    @Query('countryId') countryId?: string,
    @Query('isActive') isActive?: string,
    @Query('ordersEnabled') ordersEnabled?: string,
  ) {
    return this.sectionsService.findAll(
      countryId,
      isActive ? isActive === 'true' : undefined,
      ordersEnabled !== undefined ? ordersEnabled === 'true' : undefined,
    );
  }

  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'Get a section by ID' })
  findOne(@Param('id') id: string) {
    return this.sectionsService.findOne(id);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update a section' })
  update(@Param('id') id: string, @Body() updateSectionDto: UpdateSectionDto) {
    return this.sectionsService.update(id, updateSectionDto);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete a section' })
  remove(@Param('id') id: string) {
    return this.sectionsService.remove(id);
  }

  @Public()
  @Get('by-country/:countryId')
  @ApiOperation({ summary: 'Get all sections for a country' })
  findByCountry(@Param('countryId') countryId: string) {
    return this.sectionsService.findByCountry(countryId);
  }

  @Post('calculate-distance')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Calculate and cache distance between two sections' })
  calculateDistance(@Body() dto: CalculateDistanceDto) {
    return this.sectionsService.calculateDistance(dto);
  }

  @Public()
  @Get(':id/distances')
  @ApiOperation({ summary: 'Get all distances from a section' })
  getDistances(@Param('id') id: string) {
    return this.sectionsService.getDistancesFromSection(id);
  }

  // ========== Countries ==========

  @Post('countries')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a new country' })
  createCountry(@Body() createCountryDto: CreateCountryDto) {
    return this.sectionsService.createCountry(createCountryDto);
  }

  @Public()
  @Get('countries/all')
  @ApiOperation({ summary: 'Get all countries with their sections' })
  findAllCountries() {
    return this.sectionsService.findAllCountries();
  }

  @Public()
  @Get('countries/:id')
  @ApiOperation({ summary: 'Get a country by ID' })
  findOneCountry(@Param('id') id: string) {
    return this.sectionsService.findOneCountry(id);
  }
}
