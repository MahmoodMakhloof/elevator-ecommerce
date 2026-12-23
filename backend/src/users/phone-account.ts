import * as bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';
import { normalizeLocale } from '../i18n/i18n';
import type { PrismaService } from '../prisma/prisma.service';

/**
 * One account per phone number (owner 2026-12-21: «اليوزر اهم حاجة عندي رقمه»).
 *
 * Whoever first deals with a number — an admin on a call, the WhatsApp bot — opens a «shadow»
 * CUSTOMER account for it. Everything done from then on belongs to that account; when the person
 * later signs in with the number's code they take the SAME account over, history included
 * (auth/phone-auth.service.ts, isShadow → claimedAt).
 */
export const NEW_CUSTOMER_NAME = { ar: 'عميل مونترا', en: 'Montra customer' } as const;
export const PLACEHOLDER_NAMES: readonly string[] = Object.values(NEW_CUSTOMER_NAME);

/** The person's own name, or '' while the account still has the one it was opened with. */
export function realName(name: string | null | undefined): string {
  const n = name?.trim() ?? '';
  return PLACEHOLDER_NAMES.includes(n) ? '' : n;
}

const SELECT = { id: true, name: true, role: true, isActive: true, anonymizedAt: true, locale: true, isShadow: true, claimedAt: true } as const;

export interface PhoneAccount {
  id: string;
  name: string;
  role: string;
  isActive: boolean;
  anonymizedAt: Date | null;
  locale: string;
  isShadow: boolean;
  claimedAt: Date | null;
}

export async function findAccountByPhone(prisma: PrismaService, e164: string): Promise<PhoneAccount | null> {
  return prisma.user.findUnique({ where: { loginPhone: e164 }, select: SELECT }) as Promise<PhoneAccount | null>;
}

/** The account of this number (E.164), or a new shadow one. Never touches an existing account's data. */
export async function findOrCreateByPhone(
  prisma: PrismaService,
  e164: string,
  opts: { name?: string | null; locale?: string | null; countryCode?: string | null } = {},
): Promise<{ account: PhoneAccount; created: boolean }> {
  const existing = await findAccountByPhone(prisma, e164);
  if (existing) return { account: existing, created: false };
  const locale = normalizeLocale(opts.locale ?? 'ar');
  try {
    const account = (await prisma.user.create({
      data: {
        name: opts.name?.trim().slice(0, 120) || NEW_CUSTOMER_NAME[locale === 'en' ? 'en' : 'ar'],
        phone: e164,
        loginPhone: e164,
        // Not verified: the first sign-in with the number's code proves it and takes the account over.
        loginPhoneVerifiedAt: null,
        locale,
        ...(opts.countryCode ? { countryCode: opts.countryCode } : {}),
        // Unusable: no password and no e-mail, only the phone code can open it.
        password: await bcrypt.hash(randomBytes(32).toString('hex'), 10),
        role: 'CUSTOMER',
        isShadow: true,
      },
      select: SELECT,
    })) as PhoneAccount;
    return { account, created: true };
  } catch (err: any) {
    if (err?.code !== 'P2002') throw err;
    // Created a moment ago (another admin, the bot, or the person signing in): use that one.
    const raced = await findAccountByPhone(prisma, e164);
    if (!raced) throw err;
    return { account: raced, created: false };
  }
}
