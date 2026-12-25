import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { MAX_WORKBOOK_BYTES } from '../excel/excel.service';
import {
  CreateFaultBrandDto,
  CreateFaultModelDto,
  ListFaultCodesQueryDto,
  UpdateFaultBrandDto,
  UpdateFaultCodeDto,
  UpdateFaultModelDto,
  UpsertFaultCodeDto,
} from './dto/fault-codes.dto';
import { FaultCodesService } from './fault-codes.service';

const SHEET_MIME = new Set([
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'text/csv',
  'application/csv',
]);

/** Multer filter: spreadsheet MIME type AND extension, or the upload is refused. */
export function sheetFileFilter(_req: unknown, file: Express.Multer.File, cb: (error: Error | null, accept: boolean) => void) {
  if (SHEET_MIME.has(file.mimetype) && /\.(xlsx|xls|csv)$/i.test(file.originalname ?? '')) return cb(null, true);
  cb(new BadRequestException('Only .xlsx, .xls or .csv files are accepted'), false);
}

/** Public fault-code library: reviewed codes only (docs/FAULT_CODES.md). */
@ApiTags('Fault codes (public)')
@Controller('public/fault-codes')
export class PublicFaultCodesController {
  constructor(private readonly svc: FaultCodesService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Brands and models that have reviewed codes' })
  brands() {
    return this.svc.publicBrands();
  }

  @Public()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Get('search')
  @ApiOperation({ summary: 'Search reviewed codes by code, model, brand or meaning' })
  search(@Query('q') q?: string) {
    return this.svc.publicSearch(q);
  }

  @Public()
  @Get('paths')
  @ApiOperation({ summary: 'Every public code path (sitemap)' })
  paths() {
    return this.svc.publicPaths();
  }

  @Public()
  @Get('by-guide/:slug')
  @ApiOperation({ summary: 'Codes that point to a maintenance guide, grouped by card' })
  byGuide(@Param('slug') slug: string) {
    return this.svc.publicByGuide(slug);
  }

  @Public()
  @Get(':brand')
  brand(@Param('brand') brand: string) {
    return this.svc.publicBrand(brand);
  }

  @Public()
  @Get(':brand/:model')
  model(@Param('brand') brand: string, @Param('model') model: string) {
    return this.svc.publicModel(brand, model);
  }

  @Public()
  @Get(':brand/:model/:code')
  code(@Param('brand') brand: string, @Param('model') model: string, @Param('code') code: string) {
    return this.svc.publicCode(brand, model, code);
  }
}

@ApiTags('admin/fault-codes')
@Controller('admin/fault-codes')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
export class AdminFaultCodesController {
  constructor(private readonly svc: FaultCodesService) {}

  @Get('options')
  @ApiOperation({ summary: 'Groups and maintenance guides a code can point to' })
  options() {
    return this.svc.options();
  }

  // brands & models
  @Get('brands')
  @ApiOperation({ summary: 'All brands with their models and code counts' })
  listBrands() {
    return this.svc.listBrands();
  }
  @Post('brands')
  createBrand(@Body() dto: CreateFaultBrandDto) {
    return this.svc.createBrand(dto);
  }
  @Patch('brands/:id')
  updateBrand(@Param('id') id: string, @Body() dto: UpdateFaultBrandDto) {
    return this.svc.updateBrand(id, dto);
  }
  @Delete('brands/:id')
  deleteBrand(@Param('id') id: string) {
    return this.svc.deleteBrand(id);
  }
  @Post('models')
  createModel(@Body() dto: CreateFaultModelDto) {
    return this.svc.createModel(dto);
  }
  @Patch('models/:id')
  updateModel(@Param('id') id: string, @Body() dto: UpdateFaultModelDto) {
    return this.svc.updateModel(id, dto);
  }
  @Delete('models/:id')
  deleteModel(@Param('id') id: string) {
    return this.svc.deleteModel(id);
  }

  // Excel (declared before :id routes)
  @Get('import/template')
  @ApiOperation({ summary: 'The import sheet (header + one fake example row + help)' })
  template(@Res() res: Response) {
    const file = this.svc.importTemplate();
    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="fault-codes-template.xlsx"',
      'Content-Length': file.length,
    });
    res.end(file);
  }

  @Post('import')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_WORKBOOK_BYTES, files: 1 }, fileFilter: sheetFileFilter }))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Import codes as drafts; dryRun=true returns the per-row report without writing' })
  import(@CurrentUser('id') adminId: string, @UploadedFile() file: Express.Multer.File, @Query('dryRun') dryRun?: string) {
    if (!file) throw new BadRequestException('No file uploaded');
    return this.svc.importExcel(adminId, file.buffer, dryRun === 'true');
  }

  // codes
  @Get('codes')
  @ApiOperation({ summary: 'Codes (drafts first) with filters; `drafts` = review queue size' })
  listCodes(@Query() q: ListFaultCodesQueryDto) {
    return this.svc.listCodes(q);
  }
  @Get('codes/:id')
  getCode(@Param('id') id: string) {
    return this.svc.getCode(id);
  }
  @Post('codes')
  createCode(@CurrentUser('id') adminId: string, @Body() dto: UpsertFaultCodeDto) {
    return this.svc.createCode(adminId, dto);
  }
  @Patch('codes/:id')
  @ApiOperation({ summary: 'Edit a code; editing a reviewed code’s content sends it back to draft' })
  updateCode(@CurrentUser('id') adminId: string, @Param('id') id: string, @Body() dto: UpdateFaultCodeDto) {
    return this.svc.updateCode(adminId, id, dto);
  }
  @Delete('codes/:id')
  deleteCode(@Param('id') id: string) {
    return this.svc.deleteCode(id);
  }
  @Post('codes/:id/review')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Mark reviewed (publishes it); records who and when' })
  review(@CurrentUser('id') adminId: string, @Param('id') id: string) {
    return this.svc.review(adminId, id);
  }
  @Post('codes/:id/unpublish')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Back to draft (hidden from the public pages)' })
  unpublish(@CurrentUser('id') adminId: string, @Param('id') id: string) {
    return this.svc.unpublish(adminId, id);
  }
}
