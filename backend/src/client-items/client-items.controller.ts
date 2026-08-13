import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { ClientItemsService } from './client-items.service';
import { CheckAvailabilityDto } from './dto/check-availability.dto';
import { Public } from '../common/decorators/public.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('Client Items (Public)')
@Controller('client/items')
export class ClientItemsController {
  constructor(private readonly clientItemsService: ClientItemsService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Get all items with pricing (public)' })
  async findAll(
    @Query('categoryId') categoryId?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('featured') featured?: string,
  ) {
    return this.clientItemsService.findAll({
      categoryId,
      search,
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 20,
      featured: featured === 'true',
    });
  }

  @Public()
  @Post('availability')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Check live stock availability for a set of cart lines (public)',
  })
  async checkAvailability(@Body() dto: CheckAvailabilityDto) {
    return {
      items: await this.clientItemsService.checkAvailability(dto.items),
    };
  }

  @Public()
  @Get('slug/:slug')
  @ApiOperation({ summary: 'Get item by SEO slug with pricing (public)' })
  async findBySlug(
    @Param('slug') slug: string,
  ) {
    return this.clientItemsService.findBySlug(decodeURIComponent(slug), undefined);
  }

  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'Get item by ID with pricing (public)' })
  async findOne(
    @Param('id') id: string,
  ) {
    // Note: For personalized pricing, client can pass token in header
    // but endpoint remains public for unauthenticated users
    return this.clientItemsService.findOne(id, undefined);
  }
}

