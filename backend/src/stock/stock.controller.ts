import {
  Controller,
  Get,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { StockService } from './stock.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';

@ApiTags('Stock Management (Admin Only)')
@Controller('admin/stock')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
export class StockController {
  constructor(private readonly stockService: StockService) {}

  @Get()
  @ApiOperation({ summary: 'Get stock summary for all items' })
  @ApiQuery({ name: 'search', required: false, description: 'Search by item name, brand' })
  @ApiQuery({ name: 'categoryId', required: false, description: 'Filter by category' })
  @ApiQuery({ name: 'status', required: false, enum: ['EMPTY', 'LOW', 'OK'], description: 'Filter by stock status' })
  async getStockSummary(
    @Query('search') search?: string,
    @Query('categoryId') categoryId?: string,
    @Query('status') status?: 'EMPTY' | 'LOW' | 'OK',
  ) {
    const summaries = await this.stockService.getStockSummary({
      search,
      categoryId,
      status,
    });
    return { items: summaries, count: summaries.length };
  }
}

