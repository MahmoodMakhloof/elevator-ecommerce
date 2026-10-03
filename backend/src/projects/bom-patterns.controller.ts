import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { BomPatternsService } from './bom-patterns.service';
import { CreateBomPatternDto } from './dto/create-bom-pattern.dto';
import { PreviewAlternativeDto, SetExclusionsDto } from './dto/coverage.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';

@ApiTags('bom-patterns')
@Controller('bom-patterns')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
export class BomPatternsController {
  constructor(private readonly bomPatternsService: BomPatternsService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new BOM pattern (Admin only)' })
  create(@Body() dto: CreateBomPatternDto) {
    return this.bomPatternsService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'List all BOM patterns (Admin only)' })
  findAll() {
    return this.bomPatternsService.findAll();
  }

  @Get('coverage')
  @ApiOperation({ summary: 'Catalogue coverage of a BOM pattern (Admin only)' })
  coverage(@Query('patternId') patternId?: string) {
    return this.bomPatternsService.coverage(patternId);
  }

  @Post('preview-alternative')
  @ApiOperation({ summary: 'Preview which items one alternative matches (Admin only)' })
  previewAlternative(@Body() body: PreviewAlternativeDto) {
    return this.bomPatternsService.previewAlternative(body.alternative);
  }

  @Put(':id/exclusions')
  @ApiOperation({ summary: 'Replace coverage exclusions of a BOM pattern (Admin only)' })
  setExclusions(@Param('id') id: string, @Body() body: SetExclusionsDto) {
    return this.bomPatternsService.setExclusions(id, body);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a BOM pattern by id (Admin only)' })
  findOne(@Param('id') id: string) {
    return this.bomPatternsService.findOne(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a BOM pattern (Admin only)' })
  update(@Param('id') id: string, @Body() dto: CreateBomPatternDto) {
    return this.bomPatternsService.update(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a BOM pattern (Admin only)' })
  remove(@Param('id') id: string) {
    return this.bomPatternsService.remove(id);
  }
}


