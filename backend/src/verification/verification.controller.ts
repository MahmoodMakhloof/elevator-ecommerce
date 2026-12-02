import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { VerificationService } from './verification.service';
import { AdminVerificationQueryDto, RejectVerificationDto, SubmitVerificationDto } from './dto/verification.dto';

/** Customers: apply to be shown to traders as a verified technician or company. */
@ApiTags('verification')
@Controller('verification')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('CUSTOMER')
@ApiBearerAuth()
export class VerificationController {
  constructor(private readonly verification: VerificationService) {}

  @Get('me')
  @ApiOperation({ summary: 'My verification status and the documents my country requires' })
  mine(@CurrentUser('id') userId: string) {
    return this.verification.mine(userId);
  }

  @Post()
  @Throttle({ default: { limit: 5, ttl: 3_600_000 } })
  @ApiOperation({ summary: 'Apply as a technician or company with document photos' })
  submit(@CurrentUser('id') userId: string, @Body() dto: SubmitVerificationDto) {
    return this.verification.submit(userId, dto);
  }
}

@ApiTags('admin')
@Controller('admin/verifications')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
export class VerificationAdminController {
  constructor(private readonly verification: VerificationService) {}

  @Get()
  @ApiOperation({ summary: 'Verification requests (pending first-in, first-out)' })
  list(@Query() q: AdminVerificationQueryDto) {
    return this.verification.adminList(q);
  }

  @Get(':id')
  @ApiOperation({ summary: 'One request with its documents' })
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.verification.adminGet(id);
  }

  @Post(':id/approve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Approve: traders see the customer as verified' })
  approve(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') adminId: string) {
    return this.verification.approve(id, adminId);
  }

  @Post(':id/reject')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reject with a reason the customer will read' })
  reject(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') adminId: string, @Body() dto: RejectVerificationDto) {
    return this.verification.reject(id, adminId, dto.reason);
  }

  @Post('users/:userId/revoke')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Remove a customer's verified badge" })
  revoke(@Param('userId', ParseUUIDPipe) userId: string) {
    return this.verification.revoke(userId);
  }
}
