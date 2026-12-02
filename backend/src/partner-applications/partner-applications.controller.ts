import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { PartnerApplicationsService } from './partner-applications.service';
import {
  ApprovePartnerApplicationDto,
  CreatePartnerApplicationDto,
  PartnerApplicationListQueryDto,
  PartnerApplicationStatusQueryDto,
  UpdatePartnerApplicationDto,
} from './dto/partner-application.dto';

/** The storefront's "join as a supplier / cabin factory" form. */
@ApiTags('Partner applications')
@Controller('partner-applications')
export class PartnerApplicationsController {
  constructor(private readonly service: PartnerApplicationsService) {}

  @Post()
  @Public()
  @HttpCode(201)
  @Throttle({
    default: {
      limit: parseInt(process.env.PARTNER_APPLICATION_RATE_LIMIT || '5', 10),
      ttl: parseInt(process.env.PARTNER_APPLICATION_RATE_LIMIT_TTL_MS || '3600000', 10),
    },
  })
  @ApiOperation({ summary: 'Apply to sell on Montra (no account is created)' })
  submit(@Body() dto: CreatePartnerApplicationDto) {
    return this.service.submit(dto);
  }

  @Get('status')
  @Public()
  @Throttle({ default: { limit: 30, ttl: 3_600_000 } })
  @ApiOperation({ summary: 'Where my application stands (reference + the phone it was sent with)' })
  status(@Query() query: PartnerApplicationStatusQueryDto) {
    return this.service.status(query);
  }
}

@ApiTags('Partner applications (admin)')
@ApiBearerAuth()
@Controller('admin/partner-applications')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class AdminPartnerApplicationsController {
  constructor(private readonly service: PartnerApplicationsService) {}

  @Get()
  @ApiOperation({ summary: 'Review queue of join applications' })
  list(@Query() query: PartnerApplicationListQueryDto) {
    return this.service.list(query);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Change the status / notes of an application' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePartnerApplicationDto,
    @CurrentUser('id') adminId: string,
  ) {
    return this.service.update(id, dto, adminId);
  }

  @Post(':id/approve')
  @HttpCode(200)
  @ApiOperation({ summary: 'Approve a supplier application: creates its trader account (phone sign-in, country, categories)' })
  approve(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ApprovePartnerApplicationDto,
    @CurrentUser('id') adminId: string,
  ) {
    return this.service.approve(id, dto, adminId);
  }
}
