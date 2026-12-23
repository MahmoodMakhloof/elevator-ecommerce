import { HttpException, HttpStatus, Injectable, UnauthorizedException } from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import { isActable } from '../common/auth/act-session';
import { SAFE_PATH } from '../common/safe-path';
import { clientBaseUrl } from '../open-market/trader-link-url';
import { PrismaService } from '../prisma/prisma.service';
import { PhoneAuthService } from './phone-auth.service';

export const LOGIN_LINK_TTL_MS = 15 * 60_000;
export const LOGIN_LINKS_PER_HOUR = 5;
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const hash = (token: string) => createHash('sha256').update(token).digest('hex');

/**
 * «افتح حسابي»: the WhatsApp bot sends the customer a link that signs them in on the website.
 *
 * It proves what the sign-in code proves — it is only ever sent to the WhatsApp chat of the
 * account's own number — so it opens the same session and takes a shadow account over the same way.
 * 32 random bytes, only their SHA-256 stored, 15 minutes, one use (claimed by one conditional
 * UPDATE), never for staff accounts. The page needs a tap, so link previews do not spend it.
 */
@Injectable()
export class LoginLinkService {
  constructor(private readonly prisma: PrismaService, private readonly phoneAuth: PhoneAuthService) {}

  async create(userId: string, path = '/profile', now = new Date()): Promise<{ url: string; expiresInMinutes: number }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { role: true, isActive: true, anonymizedAt: true } });
    if (!user || !user.isActive || user.anonymizedAt || !isActable(user.role)) throw new UnauthorizedException();
    const recent = await this.prisma.loginLink.count({ where: { userId, createdAt: { gte: new Date(now.getTime() - 3_600_000) } } });
    if (recent >= LOGIN_LINKS_PER_HOUR) {
      throw new HttpException({ statusCode: 429, code: 'LOGIN_LINK_LIMIT', message: 'أُرسلت إليك روابط دخول كثيرة. حاول بعد ساعة، أو ادخل برقمك من الموقع.' }, HttpStatus.TOO_MANY_REQUESTS);
    }
    const token = randomBytes(32).toString('base64url');
    await this.prisma.loginLink.create({
      data: { userId, tokenHash: hash(token), path: SAFE_PATH.test(path) && path.length <= 300 ? path : '/profile', expiresAt: new Date(now.getTime() + LOGIN_LINK_TTL_MS) },
    });
    // In the fragment: it never reaches server logs, analytics or a Referer header.
    return { url: `${clientBaseUrl()}/enter#${token}`, expiresInMinutes: LOGIN_LINK_TTL_MS / 60_000 };
  }

  async consume(token: string, now = new Date()) {
    const invalid = () => new UnauthorizedException({ statusCode: 401, code: 'LOGIN_LINK_INVALID', message: 'انتهى الرابط أو استُخدم من قبل. اطلب رابطًا جديدًا من واتساب، أو ادخل برقمك.' });
    if (typeof token !== 'string' || !TOKEN.test(token)) throw invalid();
    const tokenHash = hash(token);
    const claimed = await this.prisma.loginLink.updateMany({ where: { tokenHash, usedAt: null, expiresAt: { gt: now } }, data: { usedAt: now } });
    if (claimed.count !== 1) throw invalid();
    const link = await this.prisma.loginLink.findUnique({ where: { tokenHash }, select: { userId: true, path: true } });
    if (!link) throw invalid();
    const session = await this.phoneAuth.sessionForProvenNumber(link.userId, now);
    return { session, path: link.path };
  }
}
