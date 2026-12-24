import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { SettingsFacadeService } from '../../settings/settings-facade.service';
import { PaymentOptionsService } from '../../settings/payment-options.service';
import { isManagedServicesEnabled } from '../../service-requests/managed-services';
import { readServicesConfig } from '../../service-requests/service-settings';
import {
  POLICY_DEFAULTS,
  POLICY_KEYS,
  getJsonSetting,
  getNumericSettings,
  isValidInstapayLink,
} from '../../common/platform-settings.util';
import { VAT_PERCENTAGE } from '../../common/money.util';
import {
  COMPANY_INFO_TOPICS,
  CompanyFacts,
  CompanyInfoTopic,
  clampFacts,
  isCompanyInfoTopic,
  normalizeSiteUrl,
  renderCompanyCard,
  renderCompanyInfo,
  resolveShippingRanges,
} from './company-facts';

const CARD_SETTING_KEYS = [
  'company.name',
  'company.website',
  'contact.phonePrimary',
  'contact.phoneSecondary',
  'contact.whatsapp',
  'contact.email',
  'contact.supportEmail',
  'contact.businessHours',
  'contact.address',
];

const clampFraction = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);
const positiveOr = (n: number, fallback: number) => (Number.isFinite(n) && n >= 1 ? Math.round(n) : fallback);
const wholeNonNegative = (n: number) => (Number.isFinite(n) && n > 0 ? Math.round(n) : 0);

/**
 * Live company facts for the bots: the short card that rides in every system
 * prompt, and the longer per-topic answers behind get_company_info. Both come
 * from one settings read, cached for 5 minutes so a busy chat does not hit the
 * database on every turn. Payment facts come from Part A's PaymentOptionsService,
 * the same source checkout uses, so the bot never contradicts checkout.
 */
@Injectable()
export class CompanyCardService {
  static readonly TTL_MS = 5 * 60_000;
  private cache: { facts: CompanyFacts; expiresAt: number } | null = null;
  private inflight: Promise<CompanyFacts> | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsFacadeService,
    private readonly paymentOptions: PaymentOptionsService,
  ) {}

  async getFacts(): Promise<CompanyFacts> {
    if (this.cache && this.cache.expiresAt > Date.now()) return this.cache.facts;
    if (!this.inflight) {
      this.inflight = this.loadFacts()
        .then((facts) => {
          this.cache = { facts, expiresAt: Date.now() + CompanyCardService.TTL_MS };
          return facts;
        })
        .finally(() => {
          this.inflight = null;
        });
    }
    return this.inflight;
  }

  /** The base URL the card links use. */
  async getSiteUrl(): Promise<string> {
    return (await this.getFacts()).siteUrl;
  }

  async getCompanyCard(): Promise<string> {
    return renderCompanyCard(await this.getFacts());
  }

  async getCompanyInfo(
    args: { topic?: unknown } | undefined,
  ): Promise<{ topic: CompanyInfoTopic; text: string } | { error: string }> {
    const topic = args?.topic;
    if (!isCompanyInfoTopic(topic)) {
      return { error: `unknown topic; use one of: ${COMPANY_INFO_TOPICS.join(', ')}` };
    }
    return { topic, text: renderCompanyInfo(topic, await this.getFacts()) };
  }

  private async loadFacts(): Promise<CompanyFacts> {
    const [values, services, managedServices, numbers, payment, shippingRates] = await Promise.all([
      this.settings.getValues(CARD_SETTING_KEYS),
      readServicesConfig(this.settings),
      isManagedServicesEnabled(this.prisma),
      getNumericSettings(this.prisma, [
        POLICY_KEYS.RETURN_WINDOW_DAYS,
        POLICY_KEYS.CABIN_DEPOSIT_PERCENT,
        POLICY_KEYS.ORDER_DEPOSIT_HOLD_HOURS,
      ]),
      this.paymentOptions.getPaymentOptions(),
      getJsonSetting(this.prisma, 'shipping_class_rates'),
    ]);
    const v = (key: string) => (values[key] ?? '').trim();
    const bank = payment.bank ?? null;
    // Part A already validates on read; re-checking keeps the bot safe if that ever regresses.
    const link = bank?.instapayLink && isValidInstapayLink(bank.instapayLink) ? bank.instapayLink : null;
    const depositPercent = clampFraction(payment.depositPercent);

    return clampFacts({
      name: v('company.name') || 'Montra',
      siteUrl: normalizeSiteUrl(v('company.website')),
      phone: v('contact.phonePrimary'),
      phoneSecondary: v('contact.phoneSecondary'),
      whatsapp: v('contact.whatsapp'),
      email: v('contact.email'),
      supportEmail: v('contact.supportEmail'),
      businessHours: v('contact.businessHours'),
      address: v('contact.address'),
      emergencyPhone: (services.emergencyPhone ?? '').trim(),
      managedServices,
      returnWindowDays: positiveOr(
        numbers[POLICY_KEYS.RETURN_WINDOW_DAYS],
        POLICY_DEFAULTS[POLICY_KEYS.RETURN_WINDOW_DAYS],
      ),
      vatPercent: VAT_PERCENTAGE,
      serviceFees: services.fees,
      serviceDepositPercent: services.depositPercent,
      cabinDepositPercent: clampFraction(numbers[POLICY_KEYS.CABIN_DEPOSIT_PERCENT]),
      orderHoldHours: wholeNonNegative(numbers[POLICY_KEYS.ORDER_DEPOSIT_HOLD_HOURS]),
      payment: {
        depositEnabled: !!payment.depositEnabled && depositPercent > 0,
        depositPercent,
        bank,
        instapayLink: link,
      },
      shippingRanges: resolveShippingRanges(shippingRates),
    });
  }
}
