import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { PricingEngineService } from '../../pricing-engine/pricing-engine.service';
import { CompanyCardService } from '../knowledge/company-card.service';
import { PART_CATEGORY_NAMES_AR, findPartKnowledge } from '../knowledge/part-knowledge';
import { MAINTENANCE_GUIDES, MaintenanceGuideEntry } from '../knowledge/maintenance-guides.generated';

export interface ChatPart {
  itemId: string;
  name: string;
  nameAr: string | null;
  price: number;
  inStock: boolean;
  image: string | null;
  category: string | null;
  /** Arabic SEO slug of the product page (`/items/{slug}`); null before backfill. */
  slug?: string | null;
}

export interface SearchPartsArgs {
  query: string;
  category?: string;
  brand?: string;
}

export interface AddToCartResult {
  ok: boolean;
  message: string;
  action?: { type: 'add_to_cart'; itemId: string; price: number; quantity: number };
}

export interface PartKnowledgeResult {
  key: string;
  nameAr: string;
  aliases: string[];
  category: string;
  whatItDoes: string;
  keySpecs: string[];
  askBeforeRecommending: string[];
  commonFailures: string[];
  guides: { slug: string; titleAr: string; url: string }[];
}

@Injectable()
export class ChatToolsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pricing: PricingEngineService,
    private readonly companyCard: CompanyCardService,
  ) {}

  async searchParts(args: SearchPartsArgs): Promise<ChatPart[]> {
    // NOTE: no `mode: 'insensitive'` — Prisma rejects it on MySQL; the
    // default utf8mb4 collation is already case-insensitive.
    const where: any = {
      // The chatbot is a customer-facing surface: it must not recommend a
      // product the storefront hides.
      isActive: true,
      OR: [
        { name: { contains: args.query } },
        { nameAr: { contains: args.query } },
        { description: { contains: args.query } },
        { descriptionAr: { contains: args.query } },
      ],
    };
    if (args.category) {
      where.category = { nameAr: { contains: args.category } };
    }
    if (args.brand) {
      where.brand = { contains: args.brand };
    }

    const items = await this.prisma.item.findMany({
      where,
      include: { category: true },
      take: 5,
    });

    return Promise.all(
      items.map(async (item: any) => {
        const pricing = await this.pricing
          .getItemPrice(item.id)
          .catch(() => ({
            finalPrice: 0,
            selectedSupplierId: undefined,
            stockAvailability: { totalStock: 0, lowestLeadTime: 999 },
          }));
        const images = Array.isArray(item.images) ? item.images : [];
        return {
          itemId: item.id,
          name: item.name,
          nameAr: item.nameAr ?? null,
          price: pricing.finalPrice,
          inStock: (pricing.stockAvailability?.totalStock ?? 0) > 0,
          image: images.length > 0 ? images[0] : null,
          category: item.category?.nameAr ?? null,
          slug: item.slug ?? null,
        };
      }),
    );
  }

  async getPartDetails(args: { itemId: string }): Promise<
    (ChatPart & { description: string | null; descriptionAr: string | null; brand: string | null; leadTimeDays: number }) | null
  > {
    // findFirst + isActive, not findUnique: searchParts already refuses to
    // recommend a hidden product, and this is the same public surface — an id
    // is not an authorisation to see something the storefront hides.
    const item: any = await this.prisma.item.findFirst({
      where: { id: args.itemId, isActive: true },
      include: { category: true },
    });
    if (!item) return null;

    const pricing = await this.pricing
      .getItemPrice(item.id)
      .catch(() => ({
        finalPrice: 0,
        selectedSupplierId: undefined,
        stockAvailability: { totalStock: 0, lowestLeadTime: 999 },
      }));
    const images = Array.isArray(item.images) ? item.images : [];
    return {
      itemId: item.id,
      name: item.name,
      nameAr: item.nameAr ?? null,
      description: item.description ?? null,
      descriptionAr: item.descriptionAr ?? null,
      brand: item.brand ?? null,
      price: pricing.finalPrice,
      inStock: (pricing.stockAvailability?.totalStock ?? 0) > 0,
      leadTimeDays: pricing.stockAvailability?.lowestLeadTime ?? 999,
      image: images.length > 0 ? images[0] : null,
      category: item.category?.nameAr ?? null,
      slug: item.slug ?? null,
    };
  }

  async listCategories(): Promise<string[]> {
    const categories = await this.prisma.category.findMany({ select: { nameAr: true } });
    return categories.map((c: any) => c.nameAr).filter(Boolean);
  }

  async addToCart(args: { itemId: string; quantity?: number }): Promise<AddToCartResult> {
    const quantity = args.quantity && args.quantity > 0 ? args.quantity : 1;
    const item: any = await this.prisma.item.findFirst({
      where: { id: args.itemId, isActive: true },
    });
    if (!item) {
      return { ok: false, message: 'القطعة دي مش موجودة في الكتالوج.' };
    }
    const pricing = await this.pricing
      .getItemPrice(item.id)
      .catch(() => ({ finalPrice: 0, selectedSupplierId: undefined, stockAvailability: { totalStock: 0, lowestLeadTime: 999 } }));
    if ((pricing.stockAvailability?.totalStock ?? 0) <= 0) {
      return { ok: false, message: `${item.nameAr ?? item.name} مش متوفر في المخزون حالياً.` };
    }
    return {
      ok: true,
      message: `${item.nameAr ?? item.name} متوفر — جاهز للإضافة للسلة.`,
      action: {
        type: 'add_to_cart',
        itemId: item.id,
          price: pricing.finalPrice,
        quantity,
      },
    };
  }

  getMaintenanceGuide(args: { slug: string }): MaintenanceGuideEntry | null {
    return MAINTENANCE_GUIDES.find((g) => g.slug === args.slug) ?? null;
  }

  async getCompanyInfo(args: { topic?: unknown }) {
    try {
      return await this.companyCard.getCompanyInfo(args ?? {});
    } catch {
      // A rejected tool would 500 the whole reply; let the model apologise instead.
      return { error: 'مش قادر أجيب البيانات دلوقتي، كلّم الدعم' };
    }
  }

  getPartKnowledge(args: { type?: unknown }): PartKnowledgeResult | { error: string } {
    const entry = findPartKnowledge(args?.type);
    if (!entry) return { error: 'نوع القطعة ده مش في الموسوعة — اختار key من فهرس الموسوعة.' };
    const guides = entry.guideSlugs
      .map((slug) => MAINTENANCE_GUIDES.find((g) => g.slug === slug))
      .filter((g): g is MaintenanceGuideEntry => !!g)
      .map((g) => ({ slug: g.slug, titleAr: g.titleAr, url: g.url }));
    return {
      key: entry.key,
      nameAr: entry.nameAr,
      aliases: entry.aliases,
      category: PART_CATEGORY_NAMES_AR[entry.category],
      whatItDoes: entry.whatItDoes,
      keySpecs: entry.keySpecs,
      askBeforeRecommending: entry.askBeforeRecommending,
      commonFailures: entry.commonFailures,
      guides,
    };
  }
}
