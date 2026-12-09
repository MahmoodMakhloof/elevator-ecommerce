import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { SupplierTasksService } from './supplier-tasks.service';
import { CreateSupplierTaskDto, LinkSupplierTaskTraderDto, SupplierTaskListQueryDto, UnmetQueryDto, UpdateSupplierTaskDto } from './supplier-tasks.dto';

/** «الطلب اللي ما اتلبّاش» and its supplier-search tasks. Admins only. */
@ApiTags('admin')
@Controller('admin/market')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
export class SupplierTasksController {
  constructor(private readonly tasks: SupplierTasksService) {}

  @Get('unmet')
  @ApiOperation({ summary: 'Requests that closed with no offers or one offer nobody bought, grouped (Admin only)' })
  unmet(@Query() q: UnmetQueryDto) {
    return this.tasks.unmet(q.countryCode);
  }

  @Get('supplier-tasks')
  @ApiOperation({ summary: 'Find-a-supplier tasks (?status=ACTIVE|OPEN|IN_PROGRESS|TRADER_ADDED|NONE) (Admin only)' })
  list(@Query() q: SupplierTaskListQueryDto) {
    return this.tasks.list(q.status);
  }

  @Post('supplier-tasks')
  @ApiOperation({ summary: 'Open a find-a-supplier task for an unmet-demand group (Admin only)' })
  create(@CurrentUser('id') adminId: string, @Body() dto: CreateSupplierTaskDto) {
    return this.tasks.createTask(adminId, dto);
  }

  @Patch('supplier-tasks/:id')
  @ApiOperation({ summary: 'Change a task: status (OPEN / IN_PROGRESS / NONE), assignee, note (Admin only)' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateSupplierTaskDto) {
    return this.tasks.update(id, dto);
  }

  @Post('supplier-tasks/:id/trader')
  @ApiOperation({ summary: 'Link the trader added for this task; they receive the newest open matching requests (Admin only)' })
  link(@Param('id', ParseUUIDPipe) id: string, @Body() dto: LinkSupplierTaskTraderDto) {
    return this.tasks.linkTrader(id, dto.traderId);
  }
}
