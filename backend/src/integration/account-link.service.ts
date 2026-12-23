import { ForbiddenException, HttpException, Injectable, Logger, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PhoneAuthService } from '../auth/phone-auth.service';
import { NotificationsService } from '../notifications/notifications.service';
import { OTP_TTL_MS } from '../auth/phone-otp.util';
import { LinkConfirmDto, LinkRevokeDto, LinkStartDto } from './dto/integration.dto';

/** What link/start always answers, whether or not the phone belongs to an account (no enumeration). */
export const LINK_START_RESPONSE = {
  status: 'CODE_SENT_IF_ELIGIBLE' as const,
  message: 'If the number belongs to a Montra account, a verification code was sent to it.',
  expiresInSeconds: OTP_TTL_MS / 1000,
};

type Client = { id: string; name: string };

const lastDigits = (phone: string) => phone.slice(-4);

/**
 * Account link (Stage 3a, E2 / ARCH-1). An external identity is tied to a
 * marketplace account ONLY by proving control of that account's verified phone:
 * link/start sends the usual OTP to it, link/confirm spends it. Nothing is ever
 * matched or merged on the phone alone, and neither call reveals whether an
 * account exists.
 */
@Injectable()
export class AccountLinkService {
  private readonly logger = new Logger(AccountLinkService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly phoneAuth: PhoneAuthService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Eligible = an active, verified-phone, non-anonymised customer or trader account. Never admins. */
  private async eligibleUser(phone: string) {
    const user = await this.prisma.user.findUnique({
      where: { loginPhone: phone },
      select: { id: true, role: true, isActive: true, anonymizedAt: true, loginPhoneVerifiedAt: true, locale: true },
    });
    if (!user || !user.isActive || user.anonymizedAt || !user.loginPhoneVerifiedAt || user.role === 'ADMIN' || user.role === 'FINANCE') return null;
    return user;
  }

  async start(client: Client, dto: LinkStartDto, ip: string | null, now = new Date()) {
    const user = await this.eligibleUser(dto.phone);
    if (user) {
      await this.prisma.integrationLinkChallenge.create({
        data: {
          clientId: client.id,
          externalTenantId: dto.externalTenantId,
          externalUserId: dto.externalUserId,
          userId: user.id,
          phone: dto.phone,
          expiresAt: new Date(now.getTime() + OTP_TTL_MS),
        },
      });
      // Delivery is not awaited: an eligible number must not answer slower than an unknown one.
      // Caps (resend gap, per-hour, per-day) throw 429 inside; swallowing them keeps the answer identical.
      void this.phoneAuth
        .requestCode(dto.phone, now, user.locale, 'whatsapp', ip, 'erp_link')
        .catch((err) => this.logger.warn(`link/start code not sent: ${err instanceof HttpException ? err.getStatus() : (err as Error).message}`));
    }
    return LINK_START_RESPONSE;
  }

  async confirm(client: Client, dto: LinkConfirmDto, now = new Date()) {
    const invalid = () => new UnauthorizedException({ statusCode: 401, code: 'LINK_CODE_INVALID', message: 'The code is wrong or expired. Start again.' });
    const challenge = await this.prisma.integrationLinkChallenge.findFirst({
      where: {
        clientId: client.id,
        externalTenantId: dto.externalTenantId,
        externalUserId: dto.externalUserId,
        phone: dto.phone,
        consumedAt: null,
        expiresAt: { gt: now },
      },
      orderBy: { createdAt: 'desc' },
    });
    if (!challenge) throw invalid();
    // Throws 401 on a wrong/expired code (5 attempts per code, then it is burned).
    // Same answer as "no challenge": a caller cannot tell a wrong code from a number that never started.
    await this.phoneAuth.confirmCode(dto.phone, dto.code, now).catch((err) => {
      if (err instanceof UnauthorizedException) throw invalid();
      throw err;
    });
    const claimed = await this.prisma.integrationLinkChallenge.updateMany({ where: { id: challenge.id, consumedAt: null }, data: { consumedAt: now } });
    if (claimed.count !== 1) throw invalid();
    // The phone may have changed hands since start: re-check it still belongs to the same account.
    const user = await this.eligibleUser(dto.phone);
    if (!user || user.id !== challenge.userId) throw invalid();

    const key = { clientId_externalTenantId_externalUserId: { clientId: client.id, externalTenantId: dto.externalTenantId, externalUserId: dto.externalUserId } };
    const link = await this.prisma.externalAccountLink.upsert({
      where: key,
      create: { clientId: client.id, externalTenantId: dto.externalTenantId, externalUserId: dto.externalUserId, userId: user.id },
      // Re-linking the same external identity (maybe to a different account after a number change) restarts the link.
      update: { userId: user.id, linkedAt: now, revokedAt: null, revokedBy: null },
    });
    await this.notifications
      .create({
        userId: user.id,
        type: 'SYSTEM_ALERT',
        title: 'تم ربط حسابك بنظام خارجي',
        message: `تم ربط حسابك على مونترا بـ «${client.name}». يمكنك إلغاء الربط في أي وقت من صفحة حسابك ← التطبيقات المرتبطة.`,
        link: '/profile/linked-apps',
        metadata: { linkId: link.id, kind: 'EXTERNAL_LINK' },
      })
      .catch(() => undefined);
    return { linked: true as const, linkId: link.id, linkedAt: link.linkedAt, phoneLast4: lastDigits(dto.phone) };
  }

  /** The client disconnects an identity it linked (e.g. the ERP user left the company). */
  async revokeByClient(client: Client, dto: LinkRevokeDto, now = new Date()) {
    const res = await this.prisma.externalAccountLink.updateMany({
      where: { clientId: client.id, externalTenantId: dto.externalTenantId, externalUserId: dto.externalUserId, revokedAt: null },
      data: { revokedAt: now, revokedBy: 'CLIENT' },
    });
    return { revoked: res.count === 1 };
  }

  /** The active link of an external identity, or 403 when the buyer never linked (or revoked). */
  async requireActive(clientId: string, externalTenantId: string, externalUserId: string) {
    const link = await this.prisma.externalAccountLink.findUnique({
      where: { clientId_externalTenantId_externalUserId: { clientId, externalTenantId, externalUserId } },
    });
    if (!link || link.revokedAt) {
      throw new ForbiddenException({ statusCode: 403, code: 'ACCOUNT_NOT_LINKED', message: 'This user is not linked to a marketplace account. Run the link flow first.' });
    }
    return link;
  }

  // ── The account owner's side (frontend-client) ──

  async listMine(userId: string) {
    const rows = await this.prisma.externalAccountLink.findMany({
      where: { userId, revokedAt: null },
      orderBy: { linkedAt: 'desc' },
      include: { client: { select: { name: true, isActive: true } } },
    });
    return rows.map((r) => ({ id: r.id, appName: r.client.name, externalTenantId: r.externalTenantId, linkedAt: r.linkedAt }));
  }

  async revokeMine(userId: string, linkId: string, now = new Date()) {
    const res = await this.prisma.externalAccountLink.updateMany({
      where: { id: linkId, userId, revokedAt: null },
      data: { revokedAt: now, revokedBy: 'USER' },
    });
    if (res.count !== 1) throw new NotFoundException('Link not found');
    return { revoked: true };
  }
}
