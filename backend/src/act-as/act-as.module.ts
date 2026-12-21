import { Body, Controller, Get, HttpCode, HttpStatus, Module, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { AuthModule } from '../auth/auth.module';
import { setActCookie } from '../common/auth/session-cookie';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { PrismaModule } from '../prisma/prisma.module';
import { ActAsGuard, ActAsInterceptor } from './act-as.guard';
import { ActAsLookupDto, ActAsService, ActAsStartDto } from './act-as.service';

/** «اشتغل باسم عميل»: rules in common/auth/act-session.ts, docs/ACT_AS.md. */
@ApiTags('admin')
@Controller('admin/act-as')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
export class ActAsController {
  constructor(private readonly service: ActAsService) {}

  @Get('lookup')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({ summary: 'Whose account a phone number is (Admin only)' })
  lookup(@Query() q: ActAsLookupDto) {
    return this.service.lookup(q);
  }

  @Get('recent')
  @ApiOperation({ summary: 'Latest act-as sessions and changes (Admin only)' })
  recent() {
    return this.service.recent();
  }

  @Post()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({ summary: "Start a 2-hour session as a customer or a trader; opens the number's account when it is new (Admin only)" })
  async start(@CurrentUser('id') adminId: string, @Body() dto: ActAsStartDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const s = await this.service.start(adminId, dto, { ip: req.ip, userAgent: String(req.headers['user-agent'] ?? '') || undefined });
    // httpOnly cookie only: the token never reaches page JavaScript.
    setActCookie(res, s.app, s.token);
    return s.result;
  }
}

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [ActAsController],
  providers: [ActAsService, { provide: APP_GUARD, useClass: ActAsGuard }, { provide: APP_INTERCEPTOR, useClass: ActAsInterceptor }],
})
export class ActAsModule {}
