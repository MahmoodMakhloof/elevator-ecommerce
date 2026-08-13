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
import { ItemsService } from './items.service';
import { ItemsAdminService } from './items-admin.service';
import { CreateItemDto } from './dto/create-item.dto';
import { UpdateItemDto } from './dto/update-item.dto';
import { SearchItemsDto } from './dto/search-items.dto';
import { BulkItemsDto } from './dto/bulk-items.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('Items (Admin Only)')
@Controller('items')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class ItemsController {
  constructor(
    private readonly itemsService: ItemsService,
    private readonly itemsAdminService: ItemsAdminService,
  ) {}

  @Post()
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Create a new item (Admin only)' })
  create(@CurrentUser('id') userId: string, @Body() createItemDto: CreateItemDto) {
    return this.itemsService.create(userId, createItemDto);
  }

  @Get()
  @Roles('ADMIN')
  @ApiOperation({
    summary:
      'Get all items, unpaged (Admin only). Kept for the pickers that need the whole catalog — use /items/search for the product table.',
  })
  findAll() {
    return this.itemsService.findAll();
  }

  // MUST stay above @Get(':id') — Nest matches in declaration order and would
  // otherwise route "search" into the id handler.
  @Get('search')
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Paged, sorted, filtered item list (Admin only)' })
  search(@Query() dto: SearchItemsDto) {
    return this.itemsAdminService.search(dto);
  }

  @Post('bulk')
  @Roles('ADMIN')
  @ApiOperation({
    summary:
      'Bulk enable/disable/delete/recategorize by ids or by filter (Admin only)',
  })
  bulk(@CurrentUser('id') adminUserId: string, @Body() dto: BulkItemsDto) {
    return this.itemsAdminService.bulk(adminUserId, dto);
  }

  @Get(':id')
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Get item by ID (Admin only)' })
  findOne(@Param('id') id: string) {
    return this.itemsService.findOne(id);
  }

  @Patch(':id')
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Update item (Admin only)' })
  update(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Body() updateItemDto: UpdateItemDto,
  ) {
    return this.itemsService.update(userId, id, updateItemDto);
  }

  @Delete(':id')
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Delete item (Admin only)' })
  remove(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.itemsService.remove(userId, id);
  }

  @Patch(':id/min-stock')
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Update minimum stock threshold for an item' })
  updateMinStock(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Body() body: { minStock: number },
  ) {
    return this.itemsService.update(userId, id, { minStock: body.minStock });
  }
}

