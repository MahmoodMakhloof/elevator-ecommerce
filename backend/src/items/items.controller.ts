import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { ItemsService } from './items.service';
import { CreateItemDto } from './dto/create-item.dto';
import { UpdateItemDto } from './dto/update-item.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('Items (Admin Only)')
@Controller('items')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class ItemsController {
  constructor(private readonly itemsService: ItemsService) {}

  @Post()
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Create a new item (Admin only)' })
  create(@CurrentUser('id') userId: string, @Body() createItemDto: CreateItemDto) {
    return this.itemsService.create(userId, createItemDto);
  }

  @Get()
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Get all items (Admin only)' })
  findAll() {
    return this.itemsService.findAll();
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

