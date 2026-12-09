import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { CreateQrDto, UpdateQrDto } from './dto/qr.dto';
import { GrowthQrService } from './growth-qr.service';

@ApiTags('admin/growth')
@Controller('admin/growth/qr')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
export class AdminGrowthQrController {
  constructor(private readonly qr: GrowthQrService) {}

  @Get()
  @ApiOperation({ summary: 'QR stickers with scan / request / signup counts' })
  list() {
    return this.qr.list();
  }

  @Post()
  @ApiOperation({ summary: 'Create a shop or campaign QR sticker' })
  create(@CurrentUser('id') adminId: string, @Body() dto: CreateQrDto) {
    return this.qr.create(adminId, dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Disable / enable or rename a QR sticker' })
  update(@Param('id') id: string, @Body() dto: UpdateQrDto) {
    return this.qr.update(id, dto);
  }
}

@ApiTags('Growth (public)')
@Controller('public/growth')
export class PublicGrowthController {
  constructor(private readonly qr: GrowthQrService) {}

  @Public()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Get('qr/:code')
  @ApiOperation({ summary: 'Record a QR scan; returns what the sticker is' })
  scan(@Param('code') code: string) {
    return this.qr.scan(code);
  }
}
