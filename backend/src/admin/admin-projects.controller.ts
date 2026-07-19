import { Controller, Get, Query, UseGuards, Param } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { AdminProjectsService } from './admin-projects.service';

@ApiTags('admin/projects')
@Controller('admin/projects')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
export class AdminProjectsController {
  constructor(private readonly adminProjectsService: AdminProjectsService) {}

  @Get()
  @ApiOperation({ summary: 'Get all projects (admin)' })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'customerId', required: false })
  @ApiQuery({ name: 'traderId', required: false })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  getAllProjects(
    @Query('status') status?: string,
    @Query('customerId') customerId?: string,
    @Query('traderId') traderId?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.adminProjectsService.getAllProjects({
      status,
      customerId,
      traderId,
      search,
      page: Math.max(1, parseInt(page || '1') || 1),
      // The include block per project is heavy — cap the page size so a
      // crafted limit cannot load the whole table.
      limit: Math.min(100, Math.max(1, parseInt(limit || '20') || 20)),
    });
  }

  @Get('stats')
  @ApiOperation({ summary: 'Get project statistics (admin)' })
  getProjectStats() {
    return this.adminProjectsService.getProjectStats();
  }

  @Get('disintermediation-signals')
  @ApiOperation({
    summary:
      'Circumvention signals: clients abandoning after offers, suppliers with high post-award cancellation rates (admin)',
  })
  @ApiQuery({ name: 'staleDays', required: false, type: Number })
  @ApiQuery({ name: 'minOrders', required: false, type: Number })
  getDisintermediationSignals(
    @Query('staleDays') staleDays?: string,
    @Query('minOrders') minOrders?: string,
  ) {
    return this.adminProjectsService.getDisintermediationSignals({
      staleDays: staleDays !== undefined ? parseInt(staleDays) : undefined,
      minOrders: minOrders !== undefined ? parseInt(minOrders) : undefined,
    });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get project details (admin)' })
  getProjectDetails(@Param('id') id: string) {
    return this.adminProjectsService.getProjectDetails(id);
  }
}
