import { Controller, Get, Query, UseGuards, Param } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { TradersProjectsService } from './traders-projects.service';

@ApiTags('traders/projects')
@Controller('traders/projects')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class TradersProjectsController {
  constructor(private readonly tradersProjectsService: TradersProjectsService) {}

  @Get('my-projects')
  @Roles('TRADER')
  @ApiOperation({ summary: 'Get projects assigned to current trader' })
  @ApiQuery({ name: 'status', required: false, enum: ['DRAFT', 'PENDING_QUOTES', 'QUOTED', 'ORDERED', 'CANCELLED'] })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  getMyProjects(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.tradersProjectsService.getTraderProjects(
      user.traderProfile?.id,
      status,
      parseInt(page || '1'),
      parseInt(limit || '20'),
    );
  }

  @Get('my-projects/:id')
  @Roles('TRADER')
  @ApiOperation({ summary: 'Get project details for trader' })
  getMyProjectDetails(@CurrentUser() user: any, @Param('id') id: string) {
    return this.tradersProjectsService.getTraderProjectDetails(user.traderProfile?.id, id);
  }
}
