import {
  BadRequestException,
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Response } from 'express';
import {
  ApiTags,
  ApiOperation,
  ApiBearerAuth,
  ApiConsumes,
} from '@nestjs/swagger';
import { ItemsService } from './items.service';
import { ItemsAdminService } from './items-admin.service';
import { CreateItemDto } from './dto/create-item.dto';
import { UpdateItemDto } from './dto/update-item.dto';
import { ImportItemsBodyDto, UpdateMinStockDto } from './dto/items-bodies.dto';
import { SearchItemsDto } from './dto/search-items.dto';
import { BulkItemsDto } from './dto/bulk-items.dto';
import { ExportItemsDto } from './dto/export-items.dto';
import { CatalogIoService } from './catalog-io.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';

/** Matches the 5 MB cap documented for catalog imports. */
const MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024;

@ApiTags('Items (Admin Only)')
@Controller('items')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class ItemsController {
  constructor(
    private readonly itemsService: ItemsService,
    private readonly itemsAdminService: ItemsAdminService,
    private readonly catalogIo: CatalogIoService,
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

  // Also above @Get(':id') — same declaration-order rule as /items/search.
  @Get('export')
  @Roles('ADMIN')
  @ApiOperation({
    summary:
      'Export products to Excel: the current filter, or `ids` for an explicit selection (Admin only)',
  })
  async export(@Query() dto: ExportItemsDto, @Res() res: Response) {
    const { ids, ...filter } = dto;
    const buffer = await this.catalogIo.export(
      filter,
      ids ? ids.split(',').filter(Boolean) : undefined,
    );
    res.set({
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="items.xlsx"',
      'Content-Length': String(buffer.length),
    });
    res.end(buffer);
  }

  @Post('import')
  @Roles('ADMIN')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_IMPORT_FILE_BYTES, files: 1 },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary:
      'Import products from Excel. Send dryRun=true to preview without writing (Admin only)',
  })
  import(
    @CurrentUser('id') adminUserId: string,
    @UploadedFile() file: Express.Multer.File,
    @Body() body: ImportItemsBodyDto,
  ) {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }
    return this.catalogIo.import(adminUserId, file.buffer, body?.dryRun === 'true');
  }

  @Get(':id')
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Get item by ID, with its category path and supplier offers (Admin only)' })
  findOne(@Param('id') id: string) {
    return this.itemsAdminService.details(id);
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
    @Body() body: UpdateMinStockDto,
  ) {
    return this.itemsService.update(userId, id, { minStock: body.minStock });
  }
}

