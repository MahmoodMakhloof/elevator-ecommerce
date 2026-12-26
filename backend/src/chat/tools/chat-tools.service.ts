import { Injectable, Optional } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { PricingEngineService } from '../../pricing-engine/pricing-engine.service';
import { CompanyCardService } from '../knowledge/company-card.service';
import { CatalogSearchService } from '../../client-items/catalog-search.service';
import { AssistantNotesService } from '../learning/assistant-notes.service';
import { FaultCodesService } from '../../fault-codes/fault-codes.service';
import { estimateLiftSize } from '../knowledge/lift-sizing';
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
  /** Found by one word of the question only («مروحة» of «مروحة شفط 380 فولت»): near it, not it. */
  loose?: true;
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

/** The whole question, as typed, then with brands as the catalogue spells them, then without sizes and units. */
export function wholeVariants(query: string): string[] {
  const latin = (query || '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).trim();
  const out: string[] = [latin];
  // Brand names typed in Arabic → as the catalogue spells them.
  let translit = latin;
  for (const [ar, en] of BRAND_ALIASES) translit = translit.replace(new RegExp(ar, 'g'), en);
  out.push(translit);
  // Without the units and numbers («10 حصان», «630 كجم»): the part type and brand stay.
  const bare = translit.replace(/\d+([.,]\d+)?\s*(حصان|hp|كيلو ?وات|kw|كجم|كيلو|kg|مم|mm|متر|m)?/gi, ' ').replace(/\s+/g, ' ').trim();
  if (bare) out.push(bare);
  return [...new Set(out.filter(Boolean))];
}

/** Query variants tried in order until the catalogue answers (see `searchParts`): the whole question, then each long word alone. */
export function searchVariants(query: string): string[] {
  const whole = wholeVariants(query);
  return [...new Set([...whole, ...(whole[whole.length - 1] ?? '').split(' ').filter((w) => w.length >= 4)])];
}

const BRAND_ALIASES: Array<[string, string]> = [
  ['مونتناري|مونتنارى|مونتانارى|مونتاناري', 'Montanari'],
  ['سيكور', 'Sicor'],
  ['سيجما', 'Sigma'],
  ['مارازي', 'Marazzi'],
  ['مونتيفيرو', 'Monteferro'],
  ['ارترونيك|أرترونيك', 'Artronic'],
  ['اوتاك|أوتاك', 'Otak'],
  ['دور لايف', 'Door Life'],
  ['ستار تك', 'Star Tek'],
  ['كوني|كونى', 'Kone'],
  ['اوتيس|أوتيس', 'Otis'],
  ['شندلر|شيندلر', 'Schindler'],
  ['ميتسوبيشي|ميتسوبيشى', 'Mitsubishi'],
  ['فوجي|فوجى', 'Fuji'],
];

@Injectable()
export class ChatToolsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pricing: PricingEngineService,
    private readonly companyCard: CompanyCardService,
    // Optional so narrow test setups and older wirings keep working.
    @Optional() private readonly catalog?: CatalogSearchService,
    @Optional() private readonly notes?: AssistantNotesService,
    @Optional() private readonly faults?: FaultCodesService,
  ) {}

  /** «كام حصان؟»: a rough lift size from floors and passengers (knowledge/lift-sizing.ts). */
  estimateLiftSize(args: any) {
    return estimateLiftSize(args ?? {});
  }

  /** A fact worth remembering, proposed for admin review (learning/assistant-notes.service.ts). */
  async noteLearning(args: { fact?: unknown }) {
    if (!this.notes) return { ok: false, code: 'UNAVAILABLE' };
    return this.notes.proposeFact(args?.fact);
  }

  /**
   * The storefront's typo-tolerant search, tried on query variants (Arabic digits,
   * brand names in Arabic, without units, word by word) so «جيربوكس ١٠ حصان» or
   * «ماكينة مونتناري» still find the catalogue's items. Null: not available here.
   */
  private async findIds(query: string): Promise<{ ids: string[]; loose: boolean } | null> {
    if (!this.catalog) return null;
    const whole = new Set(wholeVariants(query));
    for (const v of searchVariants(query)) {
      const res = await this.catalog.search(v).catch(() => null);
      if (res?.ids.length) return { ids: res.ids, loose: !whole.has(v) };
    }
    return { ids: [], loose: false };
  }

  /**
   * The parts a message names, looked up before the model is asked (agent/part-request.ts):
   * every word has to be in the part's name, so an ordinary sentence finds nothing.
   */
  async partsNamed(phrase: string): Promise<ChatPart[]> {
    if (!this.catalog) return [];
    for (const v of wholeVariants(phrase)) {
      const res = await this.catalog.search(v, { named: true }).catch(() => null);
      if (!res?.ids.length) continue;
      const top = res.ids.slice(0, 5);
      const rows: any[] = await this.prisma.item.findMany({ where: { id: { in: top }, isActive: true }, include: { category: true } });
      return this.withPrices(rows.sort((a, b) => top.indexOf(a.id) - top.indexOf(b.id)));
    }
    return [];
  }

  /** The product at one of our addresses (agent/asked-item.ts), by its id or its slug. */
  async partAt(key: string): Promise<ChatPart | null> {
    const item = await this.prisma.item.findFirst({ where: { isActive: true, OR: [{ id: key }, { slug: key }] }, include: { category: true } });
    return item ? (await this.withPrices([item]))[0] : null;
  }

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

    let items: any[] = [];
    const found = args.query ? await this.findIds(args.query) : null;
    if (found?.ids.length) {
      const top = found.ids.slice(0, 12);
      const filtered: any = { id: { in: top }, isActive: true };
      if (args.category) filtered.category = where.category;
      if (args.brand) filtered.brand = where.brand;
      let rows = await this.prisma.item.findMany({ where: filtered, include: { category: true } });
      // A filter the model guessed must not hide what the words found.
      if (!rows.length && (args.category || args.brand)) {
        rows = await this.prisma.item.findMany({ where: { id: { in: top }, isActive: true }, include: { category: true } });
      }
      const rank = new Map(top.map((id, i) => [id, i]));
      items = rows.sort((a: any, b: any) => (rank.get(a.id) ?? 99) - (rank.get(b.id) ?? 99)).slice(0, 5);
    } else {
      items = await this.prisma.item.findMany({ where, include: { category: true }, take: 5 });
    }
    if (!items.length && args.query) void this.notes?.recordMissedSearch(args.query);

    const parts = await this.withPrices(items);
    return found?.loose ? parts.map((p) => ({ ...p, loose: true as const })) : parts;
  }

  private withPrices(items: any[]): Promise<ChatPart[]> {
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
    // No price: it joins the cart's quote list («اطلب عروض أسعار»), which goes to the traders as one request.
    if (!(pricing.finalPrice > 0)) {
      return {
        ok: true,
        message: `${item.nameAr ?? item.name} اتضافت لقايمة «اطلب عروض أسعار» في السلة. العميل بيفتحها ويبعت الطلب للتجار، والطلب مجاني.`,
        action: { type: 'add_to_cart', itemId: item.id, price: 0, quantity },
      };
    }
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

  /**
   * A fault code from the reviewed library, with its page; `codes` is empty when it is not there.
   * @param args.text the customer's words; @param args.board the card's name as the model took it
   */
  async findFaultCode(args: { code?: unknown; segments?: unknown; display?: unknown; text?: unknown; board?: unknown }) {
    if (!this.faults) return { error: 'مكتبة الأكواد مش متاحة دلوقتي' };
    const [found, site] = await Promise.all([
      this.faults.lookUp({ code: args?.code, segments: args?.segments, moving: args?.display === 'MOVING', text: [args?.text, args?.board ? `كارت ${String(args.board)}` : ''].filter(Boolean).join(' ') }),
      this.companyCard.getSiteUrl().catch(() => ''),
    ]);
    return { ...found, codes: found.codes.map(({ path, ...c }) => ({ ...c, page: `${site}${path}` })), library: `${site}/fault-codes` };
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
