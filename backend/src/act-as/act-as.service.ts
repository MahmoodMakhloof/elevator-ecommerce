import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, IsUUID, Matches, MaxLength } from 'class-validator';
import { AuthService } from '../auth/auth.service';
import { ActAudience, isActable } from '../common/auth/act-session';
import { SAFE_PATH } from '../common/safe-path';
import { parsePhone } from '../common/phone/international-phone';
import { clientBaseUrl } from '../open-market/trader-link-url';
import { PrismaService } from '../prisma/prisma.service';
import { findOrCreateByPhone, PLACEHOLDER_NAMES } from '../users/phone-account';

export class ActAsLookupDto {
  @IsString() @MaxLength(32) phone!: string;
  @IsOptional() @Matches(/^[A-Z]{2}$/) countryCode?: string;
}

export class ActAsStartDto {
  @ApiPropertyOptional({ description: 'Phone of the person; the account is opened when the number is new' })
  @IsOptional() @IsString() @MaxLength(32) phone?: string;
  @IsOptional() @Matches(/^[A-Z]{2}$/) countryCode?: string;
  @ApiPropertyOptional({ description: 'Name for a new account (or one still without a name)' })
  @IsOptional() @IsString() @MaxLength(120) name?: string;
  @ApiPropertyOptional({ description: 'Instead of a phone: an existing account' })
  @IsOptional() @IsUUID() userId?: string;
  @IsOptional() @IsIn(['client', 'trader']) app?: ActAudience;
  @ApiPropertyOptional({ example: '/used/new' })
  @IsOptional() @IsString() @MaxLength(300) @Matches(SAFE_PATH) path?: string;
}

const TARGET = { id: true, name: true, email: true, role: true, isActive: true, anonymizedAt: true, tokenVersion: true, loginPhone: true, isShadow: true, claimedAt: true, traderProfile: { select: { companyName: true, isActive: true } } } as const;

@Injectable()
export class ActAsService {
  private readonly logger = new Logger('ActAs');

  constructor(private readonly prisma: PrismaService, private readonly auth: AuthService) {}

  private e164(phone: string, countryCode = 'EG'): string {
    const parsed = parsePhone(phone, countryCode);
    if (!parsed) throw new BadRequestException({ statusCode: 400, code: 'INVALID_PHONE', message: 'رقم الموبايل غير صحيح' });
    return parsed.e164;
  }

  /** Who a number is, before starting. Staff numbers are reported as not eligible, without details. */
  async lookup(dto: ActAsLookupDto) {
    const phone = this.e164(dto.phone, dto.countryCode);
    const u = await this.prisma.user.findUnique({ where: { loginPhone: phone }, select: TARGET });
    if (!u) return { phone, exists: false as const, eligible: true };
    const eligible = isActable(u.role) && u.isActive && !u.anonymizedAt && u.traderProfile?.isActive !== false;
    if (!eligible) return { phone, exists: true as const, eligible: false };
    return {
      phone,
      exists: true as const,
      eligible: true,
      id: u.id,
      name: u.name,
      role: u.role,
      companyName: u.traderProfile?.companyName ?? null,
      /** Opened for them, and they have not signed in themselves yet. */
      neverSignedIn: !!u.isShadow && !u.claimedAt,
    };
  }

  async start(adminId: string, dto: ActAsStartDto, meta: { ip?: string; userAgent?: string } = {}) {
    const app: ActAudience = dto.app ?? 'client';
    let id = dto.userId;
    let created = false;
    if (!id) {
      if (!dto.phone) throw new BadRequestException({ statusCode: 400, code: 'PHONE_REQUIRED', message: 'اكتب رقم العميل' });
      const r = await findOrCreateByPhone(this.prisma, this.e164(dto.phone, dto.countryCode), { name: dto.name, countryCode: dto.countryCode ?? 'EG' });
      id = r.account.id;
      created = r.created;
      // «عميل مونترا» until somebody learns the name: the admin just did.
      const name = dto.name?.trim();
      if (!created && name && r.account.isShadow && !r.account.claimedAt && PLACEHOLDER_NAMES.includes(r.account.name)) {
        await this.prisma.user.update({ where: { id }, data: { name } });
      }
    }
    const [target, admin] = await Promise.all([
      this.prisma.user.findUnique({ where: { id }, select: TARGET }),
      this.prisma.user.findUnique({ where: { id: adminId }, select: { id: true, tokenVersion: true } }),
    ]);
    if (!target || !admin) throw new NotFoundException({ statusCode: 404, code: 'NOT_FOUND', message: 'الحساب مش موجود' });
    if (!isActable(target.role) || !target.isActive || target.anonymizedAt || target.traderProfile?.isActive === false) {
      throw new ConflictException({ statusCode: 409, code: 'NOT_ELIGIBLE', message: 'الحساب ده موقوف أو حساب إدارة، ومينفعش تشتغل باسمه' });
    }
    if (app === 'trader' && target.role === 'CUSTOMER') {
      throw new ConflictException({ statusCode: 409, code: 'NOT_A_BUSINESS', message: 'الحساب ده عميل، مش تاجر ولا مصنع' });
    }
    // Written before the session is handed out: no unlogged session, even if the panel closes.
    await this.prisma.activityLog.create({
      data: {
        userId: adminId,
        type: 'SYSTEM_EVENT',
        entityType: 'user',
        entityId: target.id,
        action: 'act_as.start',
        description: `دخول باسم ${target.traderProfile?.companyName ?? target.name}`.slice(0, 500),
        metadata: { app, accountCreated: created },
        ipAddress: meta.ip ?? null,
        userAgent: meta.userAgent?.slice(0, 180) ?? null,
      },
    });
    this.logger.log(`admin ${adminId} acts as ${target.id} (${app})${created ? ' — new account' : ''}`);
    const base = app === 'trader' ? (process.env.FRONTEND_TRADER_URL?.trim() || 'https://trader.montralift.com').replace(/\/+$/, '') : clientBaseUrl();
    return {
      app,
      token: this.auth.actToken(target, admin),
      result: {
        url: `${base}${dto.path && SAFE_PATH.test(dto.path) ? dto.path : app === 'trader' ? '/dashboard' : '/profile'}`,
        account: { id: target.id, name: target.name, role: target.role, companyName: target.traderProfile?.companyName ?? null, created },
      },
    };
  }

  /** Latest sessions and changes made in customers' names, for the admin page. */
  async recent(limit = 40) {
    const rows = await this.prisma.activityLog.findMany({
      where: { action: { in: ['act_as.start', 'act_as.write'] } },
      orderBy: { createdAt: 'desc' },
      take: limit,
      select: { id: true, action: true, description: true, entityId: true, createdAt: true, user: { select: { name: true } } },
    });
    const ids = [...new Set(rows.map((r) => r.entityId).filter((x): x is string => !!x))];
    const people = ids.length ? await this.prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, loginPhone: true } }) : [];
    const byId = new Map(people.map((p) => [p.id, p]));
    return rows.map((r) => ({
      id: r.id,
      kind: r.action === 'act_as.start' ? ('START' as const) : ('WRITE' as const),
      description: r.description,
      admin: r.user?.name ?? null,
      customer: r.entityId ? { id: r.entityId, name: byId.get(r.entityId)?.name ?? null, phone: byId.get(r.entityId)?.loginPhone ?? null } : null,
      at: r.createdAt,
    }));
  }
}
