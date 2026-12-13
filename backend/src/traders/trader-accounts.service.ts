import { BCRYPT_COST } from "../common/auth/password-policy";
import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import * as bcrypt from "bcrypt";
import { randomBytes } from "crypto";
import { PrismaService } from "../prisma/prisma.service";
import { GeoService } from "../geo/geo.service";
import { OpenMarketService } from "../open-market/open-market.service";
import { parsePhone } from "../common/phone/international-phone";
import { AdminCreateTraderDto, TraderMarketFieldsDto } from "./dto/admin-trader.dto";
import { readMarketSettings } from "../open-market/market-settings";
import { foundingGrant } from "../open-market/market-founding";
import { notifyMarket } from "../open-market/market-notify";

/** Warnings the admin UI shows after a save (the save itself succeeded). */
export type TraderWarning = "COUNTRY_DISABLED" | "NO_CATEGORIES" | "FOUNDING_LIMIT";

/** "Elevator Parts Co." → "elevator-parts-co"; Arabic names get a unique generated slug. */
export function companySlugBase(companyName: string): string {
  const latin = companyName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  return latin.length >= 2 ? latin : `company-${Date.now()}-${randomBytes(4).toString("hex")}`;
}

/**
 * Admin-side trader accounts with their open-market matching: home country,
 * categories (TraderCategory) and export countries (TraderServedCountry).
 * Used by the admin trader pages and by approving a partner application.
 */
@Injectable()
export class TraderAccountsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly geo: GeoService,
    private readonly market: OpenMarketService,
  ) {}

  /** Sends the trader the open requests it now matches (best effort). */
  private backfill(traderId: string) {
    return this.market.queueBackfill(traderId).catch(() => undefined);
  }

  /**
   * Founding trader on/off. On: capped per country (market.foundingMaxPerCountry),
   * stamps foundingSince, grants the free period (market.foundingFreeMonths; never
   * shortens a longer paid period, never touches EXEMPT) and sends the welcome notice.
   * Off: clears the flag; the plan the trader already has is left alone.
   */
  async setFounding(traderId: string, on: boolean, now = new Date()) {
    const trader = await this.prisma.traderProfile.findUnique({
      where: { id: traderId },
      select: { id: true, countryCode: true, isFoundingTrader: true },
    });
    if (!trader) throw new NotFoundException("Trader not found");
    if (!on) {
      if (trader.isFoundingTrader) await this.prisma.traderProfile.update({ where: { id: traderId }, data: { isFoundingTrader: false, foundingSince: null } });
      return { isFoundingTrader: false, subscribedUntil: null as Date | null };
    }
    if (trader.isFoundingTrader) return { isFoundingTrader: true, subscribedUntil: null as Date | null };
    const settings = await readMarketSettings(this.prisma);
    const taken = await this.prisma.traderProfile.count({ where: { isFoundingTrader: true, countryCode: trader.countryCode } });
    if (taken >= settings.foundingMaxPerCountry) {
      throw new BadRequestException(`Founding trader limit reached for ${trader.countryCode} (${settings.foundingMaxPerCountry})`);
    }
    await this.prisma.traderProfile.update({ where: { id: traderId }, data: { isFoundingTrader: true, foundingSince: now } });
    const plan = await this.prisma.marketTraderPlan.findUnique({ where: { traderId }, select: { tier: true, subscribedUntil: true } });
    const grant = foundingGrant(plan, now, settings.foundingFreeMonths);
    if (grant) {
      await this.prisma.marketTraderPlan.upsert({
        where: { traderId },
        create: { traderId, tier: "SUBSCRIBED", subscribedUntil: grant.subscribedUntil },
        update: { tier: "SUBSCRIBED", subscribedUntil: grant.subscribedUntil, expiryNoticeFor: null },
      });
    }
    await notifyMarket(
      this.prisma,
      { traderId },
      "market.founding.welcome",
      { months: String(settings.foundingFreeMonths) },
      "/dashboard/market/plan",
      { founding: true },
    ).catch(() => undefined);
    return { isFoundingTrader: true, subscribedUntil: grant?.subscribedUntil ?? plan?.subscribedUntil ?? null };
  }

  /** The trader's matching settings, for the admin edit page. */
  async getMarketProfile(traderId: string) {
    const trader = await this.prisma.traderProfile.findUnique({
      where: { id: traderId },
      select: {
        id: true,
        countryCode: true,
        isFoundingTrader: true,
        foundingSince: true,
        marketMutedAt: true,
        marketMutedUntil: true,
        marketMuteReason: true,
        user: { select: { loginPhone: true, email: true } },
        interestCategories: { select: { category: { select: { id: true, name: true, nameAr: true, parentId: true } } } },
        servedCountries: { select: { countryCode: true } },
      },
    });
    if (!trader) throw new NotFoundException("Trader not found");
    const country = await this.geo.country(trader.countryCode);
    return {
      traderId: trader.id,
      countryCode: trader.countryCode,
      isFoundingTrader: trader.isFoundingTrader,
      foundingSince: trader.foundingSince,
      countryEnabled: !!country?.isEnabled,
      loginPhone: trader.user?.loginPhone ?? null,
      email: trader.user?.email ?? null,
      categories: trader.interestCategories.map((c) => c.category),
      servedCountries: trader.servedCountries.map((c) => c.countryCode),
      muted: trader.marketMutedAt
        ? { since: trader.marketMutedAt, until: trader.marketMutedUntil, reason: trader.marketMuteReason }
        : null,
    };
  }

  /** Checks a country code exists; warns (does not refuse) when Montra is not enabled there yet. */
  async checkCountry(code: string): Promise<TraderWarning[]> {
    const c = await this.geo.country(code);
    if (!c) throw new BadRequestException(`Unknown country ${code}`);
    return c.isEnabled ? [] : ["COUNTRY_DISABLED"];
  }

  private async checkCategories(ids: string[]) {
    const unique = [...new Set(ids)];
    if (!unique.length) return unique;
    const found = await this.prisma.category.count({ where: { id: { in: unique }, isActive: true } });
    if (found !== unique.length) throw new BadRequestException("Unknown category");
    return unique;
  }

  private async checkServed(codes: string[], home: string) {
    const unique = [...new Set(codes.map((c) => c.toUpperCase()))].filter((c) => c !== home);
    for (const c of unique) if (!(await this.geo.country(c))) throw new BadRequestException(`Unknown country ${c}`);
    return unique;
  }

  /** Applies country / categories / export countries (each only when given). */
  async setMarketProfile(traderId: string, data: TraderMarketFieldsDto): Promise<{ warnings: TraderWarning[] }> {
    const trader = await this.prisma.traderProfile.findUnique({ where: { id: traderId }, select: { id: true, countryCode: true } });
    if (!trader) throw new NotFoundException("Trader not found");
    const warnings: TraderWarning[] = [];
    const home = data.countryCode ?? trader.countryCode;
    if (data.countryCode) warnings.push(...(await this.checkCountry(data.countryCode)));
    const categoryIds = data.interestCategoryIds ? await this.checkCategories(data.interestCategoryIds) : null;
    const served = data.servedCountries ? await this.checkServed(data.servedCountries, home) : null;

    await this.prisma.$transaction([
      ...(data.countryCode
        ? [
            this.prisma.traderProfile.update({ where: { id: traderId }, data: { countryCode: data.countryCode } }),
            // The home country is never also an export country.
            this.prisma.traderServedCountry.deleteMany({ where: { traderId, countryCode: data.countryCode } }),
          ]
        : []),
      ...(categoryIds
        ? [
            this.prisma.traderCategory.deleteMany({ where: { traderId, categoryId: { notIn: categoryIds } } }),
            this.prisma.traderCategory.createMany({
              data: categoryIds.map((categoryId) => ({ traderId, categoryId })),
              skipDuplicates: true,
            }),
          ]
        : []),
      ...(served
        ? [
            this.prisma.traderServedCountry.deleteMany({ where: { traderId, countryCode: { notIn: served } } }),
            this.prisma.traderServedCountry.createMany({
              data: served.map((countryCode) => ({ traderId, countryCode })),
              skipDuplicates: true,
            }),
          ]
        : []),
    ]);
    if (categoryIds && !categoryIds.length) warnings.push("NO_CATEGORIES");
    if (data.countryCode || categoryIds?.length || served) await this.backfill(traderId);
    return { warnings };
  }

  /**
   * Creates a TRADER account. The phone (E.164) is its sign-in identity, so the
   * owner signs in to the business app with a WhatsApp code; email/password are
   * optional. Country, categories and export countries are set in one go.
   */
  async createTrader(dto: AdminCreateTraderDto) {
    const parsed = parsePhone(dto.phone, dto.countryCode ?? "EG");
    if (!parsed) throw new BadRequestException("Invalid mobile number for the selected country");
    const companyName = dto.companyName?.trim() || (dto.light ? dto.name : "");
    if (!companyName) throw new BadRequestException("companyName is required");
    const countryCode = dto.countryCode ?? parsed.countryCode;
    if (!countryCode) throw new BadRequestException("countryCode is required");
    const warnings = await this.checkCountry(countryCode);
    const categoryIds = await this.checkCategories(dto.interestCategoryIds ?? []);
    const served = await this.checkServed(dto.servedCountries ?? [], countryCode);
    if (!categoryIds.length) warnings.push("NO_CATEGORIES");

    const phoneOwner = await this.prisma.user.findUnique({ where: { loginPhone: parsed.e164 }, select: { id: true, role: true } });
    if (phoneOwner) {
      throw new ConflictException(
        phoneOwner.role === "CUSTOMER"
          ? "This number already signs in as a customer account"
          : "Another account already uses this number",
      );
    }
    if (dto.email) {
      const emailOwner = await this.prisma.user.findUnique({ where: { email: dto.email }, select: { id: true } });
      if (emailOwner) throw new ConflictException("User with this email already exists");
    }

    const base = companySlugBase(companyName);
    const taken = await this.prisma.traderProfile.findUnique({ where: { companySlug: base }, select: { id: true } });
    const companySlug = taken ? `${base}-${Date.now()}` : base;
    const country = await this.geo.country(countryCode);

    try {
      const user = await this.prisma.user.create({
        data: {
          name: dto.name,
          email: dto.email ?? null,
          // Created by an admin, who vouches for the address (not self sign-up).
          emailVerifiedAt: dto.email ? new Date() : null,
          // Phone-only accounts get an unusable password: they sign in with a code.
          password: await bcrypt.hash(dto.password ?? randomBytes(32).toString("hex"), BCRYPT_COST),
          phone: parsed.e164,
          loginPhone: parsed.e164,
          countryCode,
          role: "TRADER",
          traderProfile: {
            create: {
              companyName,
              companySlug,
              ...(dto.light ? { lightAt: new Date() } : {}),
              description: dto.description,
              commercialRecord: dto.commercialRecord,
              taxId: dto.taxId,
              phone: parsed.e164,
              address: dto.address,
              city: dto.city,
              governorate: dto.governorate,
              country: country?.nameEn ?? "Egypt",
              countryCode,
              interestCategories: categoryIds.length
                ? { createMany: { data: categoryIds.map((categoryId) => ({ categoryId })), skipDuplicates: true } }
                : undefined,
              servedCountries: served.length
                ? { createMany: { data: served.map((c) => ({ countryCode: c })), skipDuplicates: true } }
                : undefined,
            },
          },
        },
        select: {
          id: true,
          name: true,
          email: true,
          loginPhone: true,
          role: true,
          traderProfile: { select: { id: true, companyName: true, companySlug: true, countryCode: true } },
        },
      });
      if (dto.partnerApplicationId && user.traderProfile) {
        await this.prisma.partnerApplication
          .updateMany({
            where: { id: dto.partnerApplicationId },
            data: { status: "APPROVED", traderId: user.traderProfile.id, reviewedAt: new Date() },
          })
          .catch(() => undefined);
      }
      if (user.traderProfile && dto.isFoundingTrader) {
        await this.setFounding(user.traderProfile.id, true).catch(() => warnings.push("FOUNDING_LIMIT"));
      }
      if (user.traderProfile && categoryIds.length) await this.backfill(user.traderProfile.id);
      return { user, traderProfile: user.traderProfile, warnings };
    } catch (err: any) {
      if (err?.code === "P2002") {
        const target = String(err?.meta?.target ?? "");
        if (target.includes("companySlug")) throw new ConflictException("A company with a similar name already exists");
        if (target.includes("loginPhone")) throw new ConflictException("Another account already uses this number");
        throw new ConflictException("User with this email already exists");
      }
      throw err;
    }
  }
}
