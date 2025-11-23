import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { BomPatternsService } from './bom-patterns.service';
import { CreateBomPatternDto } from './dto/create-bom-pattern.dto';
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


