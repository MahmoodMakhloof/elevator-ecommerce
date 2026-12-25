import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import * as XLSX from 'xlsx';
import { PrismaService } from '../prisma/prisma.service';
import { readWorkbookSafely } from '../excel/excel.service';
import { guardFormula } from '../common/export/spreadsheet-safe';
import { MAINTENANCE_GUIDES } from '../chat/knowledge/maintenance-guides.generated';
import {
  CreateFaultBrandDto,
  CreateFaultModelDto,
  ListFaultCodesQueryDto,
  UpdateFaultBrandDto,
  UpdateFaultCodeDto,
  UpdateFaultModelDto,
  UpsertFaultCodeDto,
} from './dto/fault-codes.dto';
import {
  IMPORT_COLUMNS,
  FaultCodeSourceType,
  ImportProblem,
  ImportRaw,
  ImportRowParsed,
  FAULT_TOPICS,
  LIMITS,
  RESERVED_BRAND_SLUGS,
  boardIn,
  codeCovers,
  codeSpellings,
  codeToSlug,
  jsonIds,
  jsonLines,
  markDuplicates,
  normalizeCode,
  normalizeQuery,
  searchWords,
  normalizeSegments,
  parseImportRow,
  toLines,
  toSlug,
  touchesReviewedContent,
  validateFaultCode,
} from './fault-codes.rules';

const REVIEWED = 'REVIEWED' as const;
const DRAFT = 'DRAFT' as const;

/** Public pages only ever see reviewed codes. */
const PUBLIC_CODE = { status: REVIEWED } as const;

/** What the board shows for a code: the bars, or a note when it is not a fixed shape. */
const DISPLAY = { segments: true, displayNoteAr: true, displayNoteEn: true, topic: true } as const;

const GUIDES = new Map(MAINTENANCE_GUIDES.map((g) => [g.slug, g]));
const knownGuides = (v: unknown): string[] => jsonLines(v).filter((s) => GUIDES.has(s)).slice(0, LIMITS.guides);

function isUniqueViolation(e: unknown): boolean {
  return typeof e === 'object' && e !== null && (e as { code?: string }).code === 'P2002';
}

export interface ImportReportRow {
  row: number;
  brand: string;
  model: string;
  code: string;
  /** CREATE = new draft, UPDATE = existing draft overwritten, SKIP_REVIEWED = already reviewed (edit it by hand), ERROR. */
  action: 'CREATE' | 'UPDATE' | 'SKIP_REVIEWED' | 'ERROR';
  problems: Array<ImportProblem | 'ITEM_NOT_FOUND' | 'CATEGORY_NOT_FOUND' | 'GUIDE_NOT_FOUND'>;
  newBrand?: boolean;
  newModel?: boolean;
}

export interface ImportReport {
  dryRun: boolean;
  total: number;
  created: number;
  updated: number;
  skipped: number;
  errors: number;
  rows: ImportReportRow[];
}

@Injectable()
export class FaultCodesService {
  constructor(private readonly prisma: PrismaService) {}

  // ───────────────────────────────────────────────────────── public (REVIEWED only)

  /** Brands that have at least one reviewed code, with how many. */
  async publicBrands() {
    const brands = await this.prisma.faultCodeBrand.findMany({
      where: { models: { some: { codes: { some: PUBLIC_CODE } } } },
      orderBy: { name: 'asc' },
      select: {
        slug: true,
        name: true,
        nameAr: true,
        kind: true,
        models: {
          where: { codes: { some: PUBLIC_CODE } },
          orderBy: { name: 'asc' },
          select: { slug: true, name: true, nameAr: true, version: true, _count: { select: { codes: { where: PUBLIC_CODE } } } },
        },
      },
    });
    // How many of them are shapes on a display: a card read by its lit bars opens first.
    const shapes = new Map<string, number>();
    for (const m of await this.prisma.faultCodeModel.findMany({
      where: { codes: { some: { ...PUBLIC_CODE, segments: { not: null } } } },
      select: { slug: true, brand: { select: { slug: true } }, _count: { select: { codes: { where: { ...PUBLIC_CODE, segments: { not: null } } } } } },
    }))
      shapes.set(`${m.brand.slug}/${m.slug}`, m._count.codes);
    return brands.map((b) => ({
      slug: b.slug,
      name: b.name,
      nameAr: b.nameAr,
      kind: b.kind,
      models: b.models.map((m) => ({ slug: m.slug, name: m.name, nameAr: m.nameAr, version: m.version, codes: m._count.codes, shapes: shapes.get(`${b.slug}/${m.slug}`) ?? 0 })),
      codes: b.models.reduce((n, m) => n + m._count.codes, 0),
    }));
  }

  async publicBrand(brandSlug: string) {
    const all = await this.publicBrands();
    const brand = all.find((b) => b.slug === brandSlug);
    if (!brand) throw new NotFoundException('Brand not found');
    return brand;
  }

  async publicModel(brandSlug: string, modelSlug: string) {
    const model = await this.prisma.faultCodeModel.findFirst({
      where: { slug: modelSlug, brand: { slug: brandSlug }, codes: { some: PUBLIC_CODE } },
      select: {
        slug: true,
        name: true,
        nameAr: true,
        version: true,
        brand: { select: { slug: true, name: true, nameAr: true, kind: true } },
        codes: {
          where: PUBLIC_CODE,
          orderBy: { code: 'asc' },
          select: { code: true, codeSlug: true, meaningAr: true, meaningEn: true, ...DISPLAY },
        },
      },
    });
    if (!model) throw new NotFoundException('Model not found');
    return model;
  }

  async publicCode(brandSlug: string, modelSlug: string, codeSlug: string) {
    const row = await this.prisma.faultCode.findFirst({
      where: { ...PUBLIC_CODE, codeSlug, model: { slug: modelSlug, brand: { slug: brandSlug } } },
      select: {
        code: true,
        codeSlug: true,
        meaningAr: true,
        meaningEn: true,
        causesAr: true,
        causesEn: true,
        checkStepsAr: true,
        checkStepsEn: true,
        ...DISPLAY,
        relatedItemIds: true,
        relatedCategoryIds: true,
        guideSlugs: true,
        sourceType: true,
        sourceNote: true,
        sourceUrl: true,
        reviewedAt: true,
        updatedAt: true,
        model: {
          select: { slug: true, name: true, nameAr: true, version: true, brand: { select: { slug: true, name: true, nameAr: true, kind: true } } },
        },
      },
    });
    if (!row) throw new NotFoundException('Fault code not found');
    const [items, categories, siblings] = await Promise.all([
      this.relatedItems(jsonIds(row.relatedItemIds)),
      this.relatedCategories(jsonIds(row.relatedCategoryIds)),
      this.prisma.faultCode.findMany({
        where: { ...PUBLIC_CODE, model: { slug: modelSlug, brand: { slug: brandSlug } }, NOT: { codeSlug } },
        orderBy: { code: 'asc' },
        take: LIMITS.siblings,
        select: { code: true, codeSlug: true, meaningAr: true, meaningEn: true, ...DISPLAY },
      }),
    ]);
    return {
      code: row.code,
      codeSlug: row.codeSlug,
      meaningAr: row.meaningAr,
      meaningEn: row.meaningEn,
      causesAr: jsonLines(row.causesAr),
      causesEn: jsonLines(row.causesEn),
      checkStepsAr: jsonLines(row.checkStepsAr),
      checkStepsEn: jsonLines(row.checkStepsEn),
      segments: row.segments,
      displayNoteAr: row.displayNoteAr,
      displayNoteEn: row.displayNoteEn,
      topic: row.topic,
      // The reviewer's identity stays private; only the kind of source and its note are shown.
      source: { type: row.sourceType, note: row.sourceNote, url: row.sourceUrl },
      reviewedAt: row.reviewedAt,
      updatedAt: row.updatedAt,
      model: { slug: row.model.slug, name: row.model.name, nameAr: row.model.nameAr, version: row.model.version },
      brand: row.model.brand,
      relatedItems: items,
      relatedCategories: categories,
      // Reviewed general guides on the part the code names, not the maker's own procedure.
      guides: knownGuides(row.guideSlugs).map((slug) => {
        const g = GUIDES.get(slug)!;
        return { slug, titleAr: g.titleAr, summaryAr: g.oneLineAr || g.causeSummary, checksAr: g.checkPathAr };
      }),
      siblings,
    };
  }

  /** Search over reviewed codes (max 20 hits): every word is a code, a card, a brand or part of the meaning («كاس 16», «كود 4»). */
  async publicSearch(rawQ: unknown) {
    const q = normalizeQuery(rawQ);
    if (q.length < 1) return { q, results: [] };
    const readings = searchWords(q);
    const ranges = await this.codeRanges(readings.flat());
    const about = (w: string, alone: boolean) => ({
      OR: [
        // A number beside other words is the code itself; alone it may still be half typed.
        ...(alone ? [{ code: { contains: normalizeCode(w) } }, { codeSlug: { contains: codeToSlug(w) || w } }] : []),
        { code: { in: [...codeSpellings(w), ...ranges.filter((r) => codeCovers(r, w))] } },
        ...(w.length > 1
          ? [
              { model: { name: { contains: w } } },
              { model: { brand: { name: { contains: w } } } },
              { model: { brand: { nameAr: { contains: w } } } },
              { model: { nameAr: { contains: w } } },
              // «CAM TIMOUT ERR»: what the card's screen writes.
              { displayNoteEn: { contains: w } },
              { meaningAr: { contains: w } },
              { meaningEn: { contains: w } },
            ]
          : []),
      ],
    });
    const rows = await this.prisma.faultCode.findMany({
      where: { ...PUBLIC_CODE, OR: readings.map((words) => ({ AND: words.map((w) => about(w, words.length === 1)) })) },
      orderBy: [{ code: 'asc' }],
      take: 20,
      select: {
        code: true,
        codeSlug: true,
        meaningAr: true,
        meaningEn: true,
        ...DISPLAY,
        model: { select: { slug: true, name: true, nameAr: true, version: true, brand: { select: { slug: true, name: true, nameAr: true } } } },
      },
    });
    // The code itself first, «4» for «04» too.
    const exact = new Set(readings.flat().flatMap((w) => codeSpellings(w)));
    rows.sort((a, b) => Number(exact.has(b.code)) - Number(exact.has(a.code)));
    return {
      q,
      results: rows.map((r) => ({
        code: r.code,
        codeSlug: r.codeSlug,
        meaningAr: r.meaningAr,
        meaningEn: r.meaningEn,
        segments: r.segments,
        displayNoteAr: r.displayNoteAr,
        displayNoteEn: r.displayNoteEn,
        topic: r.topic,
        model: { slug: r.model.slug, name: r.model.name, nameAr: r.model.nameAr, version: r.model.version },
        brand: r.model.brand,
        path: `/fault-codes/${r.model.brand.slug}/${r.model.slug}/${r.codeSlug}`,
      })),
    };
  }

  /**
   * For the assistant: what the library says about a code or a shape, and which boards it has. The same
   * number means another fault on another card, so a card the library does not know gets nothing.
   * @param args.moving the display shows no code: its floor number comes and goes
   * @param args.text the customer's words, to see which card they mean
   */
  async lookUp(args: { code?: unknown; segments?: unknown; moving?: boolean; text?: unknown }) {
    const segments = normalizeSegments(args.segments);
    const brands = await this.publicBrands();
    // «كود KAS 16»: the brand's name is no part of the code.
    const said = normalizeCode(args.code);
    const brand = brands.map((b) => normalizeCode(b.name)).find((n) => n.length > 1 && said.startsWith(n) && /^[ .-]*\d/.test(said.slice(n.length)));
    const asked = brand ? said.slice(brand.length).replace(/^[ .-]+/, '') : said;
    const codes = [...codeSpellings(asked), ...(await this.codeRanges([asked])).filter((r) => codeCovers(r, asked))];
    const or = [
      ...(codes.length ? [{ code: { in: codes } }] : []),
      ...(segments ? [{ segments }] : []),
      // The floor number that comes and goes: a code with a note about it instead of a shape.
      ...(args.moving ? [{ segments: null, displayNoteAr: { contains: 'رقم الدور' } }] : []),
    ];
    const rows = or.length
      ? await this.prisma.faultCode.findMany({
          where: { ...PUBLIC_CODE, OR: or },
          orderBy: { code: 'asc' },
          take: 20,
          select: {
            code: true,
            codeSlug: true,
            meaningAr: true,
            meaningEn: true,
            ...DISPLAY,
            model: { select: { slug: true, name: true, nameAr: true, version: true, brand: { select: { slug: true, name: true, nameAr: true } } } },
          },
        })
      : [];
    const boards = brands.flatMap((b) => b.models.map((m) => ({ brand: b, model: m, name: [m.nameAr, b.name, m.nameAr ? null : m.name, m.version].filter(Boolean).join(' ') })));
    const about = boardIn(
      String(args.text ?? ''),
      boards.map((b) => [b.brand.name, b.brand.nameAr ?? '', b.model.nameAr ?? '', b.model.name].filter(Boolean)),
    );
    // «كارت كاس 2020»: the maker has several cards and one of them is named.
    const words = new Set(normalizeQuery(args.text).toLowerCase().split(/[\s،,؟?]+/));
    const named = about.said === 'NAMED' ? boards.filter((b) => b.brand.slug === boards[about.index].brand.slug) : [];
    const exact = named.filter((b) => words.has(b.model.slug.toLowerCase()) && codes.every((c) => c !== b.model.slug));
    const cards = exact.length ? exact : named;
    const mine = rows.filter((r) => about.said === 'UNKNOWN' || cards.some((b) => b.brand.slug === r.model.brand.slug && b.model.slug === r.model.slug));
    return {
      board: about.said,
      boards: boards.map((b) => b.name),
      codes: mine.slice(0, 5).map((r) => ({
        code: r.code,
        board: boards.find((b) => b.brand.slug === r.model.brand.slug && b.model.slug === r.model.slug)?.name ?? r.model.brand.name,
        meaningAr: r.meaningAr,
        meaningEn: r.meaningEn,
        display: r.segments ? `bars ${r.segments.split('').join(' ')}` : r.displayNoteAr,
        path: `/fault-codes/${r.model.brand.slug}/${r.model.slug}/${r.codeSlug}`,
      })),
    };
  }

  /** The codes that stand for a run of numbers, only when a number is among the words. */
  private async codeRanges(words: string[]): Promise<string[]> {
    if (!words.some((w) => /^\d+$/.test(w))) return [];
    const rows = await this.prisma.faultCode.findMany({ where: { ...PUBLIC_CODE, code: { contains: '-' } }, select: { code: true }, distinct: ['code'], take: 200 });
    return (rows ?? []).map((r) => r.code).filter((c) => /^\d+-\d+$/.test(c));
  }

  /**
   * The codes that lead to each maintenance guide, card by card: the other half of the links on a code's page.
   * Small enough (a few codes per card and guide) to be one answer for every guide page.
   */
  async publicByGuide(guideSlug: string) {
    if (!GUIDES.has(guideSlug)) return { guide: guideSlug, boards: [] };
    const rows = await this.prisma.faultCode.findMany({
      where: { ...PUBLIC_CODE, guideSlugs: { array_contains: guideSlug } },
      orderBy: [{ model: { brand: { name: 'asc' } } }, { model: { name: 'asc' } }, { code: 'asc' }],
      take: 400,
      select: {
        code: true,
        codeSlug: true,
        meaningAr: true,
        meaningEn: true,
        ...DISPLAY,
        model: { select: { slug: true, name: true, nameAr: true, version: true, brand: { select: { slug: true, name: true, nameAr: true } } } },
      },
    });
    const boards = new Map<string, { brand: (typeof rows)[number]['model']['brand']; model: { slug: string; name: string; nameAr: string | null; version: string | null }; codes: Array<Omit<(typeof rows)[number], 'model'>> }>();
    for (const { model, ...code } of rows) {
      const { brand, ...m } = model;
      const key = `${brand.slug}/${m.slug}`;
      if (!boards.has(key)) boards.set(key, { brand, model: m, codes: [] });
      boards.get(key)!.codes.push(code);
    }
    return { guide: guideSlug, boards: [...boards.values()] };
  }

  /** What the admin form offers besides free text. */
  options() {
    return { topics: [...FAULT_TOPICS], guides: MAINTENANCE_GUIDES.map((g) => ({ slug: g.slug, titleAr: g.titleAr })) };
  }

  /** Every public path, for the sitemap. */
  async publicPaths() {
    const rows = await this.prisma.faultCode.findMany({
      where: PUBLIC_CODE,
      select: { codeSlug: true, updatedAt: true, model: { select: { slug: true, brand: { select: { slug: true } } } } },
      take: 20_000,
    });
    return rows.map((r) => ({ brand: r.model.brand.slug, model: r.model.slug, code: r.codeSlug, updatedAt: r.updatedAt }));
  }

  private async relatedItems(ids: string[]) {
    if (!ids.length) return [];
    const rows = await this.prisma.item.findMany({
      where: { id: { in: ids }, isActive: true },
      select: { id: true, slug: true, name: true, nameAr: true, categoryId: true },
    });
    const order = new Map(ids.map((id, i) => [id, i]));
    return rows.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
  }

  private async relatedCategories(ids: string[]) {
    if (!ids.length) return [];
    const rows = await this.prisma.category.findMany({
      where: { id: { in: ids }, isActive: true },
      select: { id: true, slug: true, name: true, nameAr: true },
    });
    const order = new Map(ids.map((id, i) => [id, i]));
    return rows.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
  }

  // ───────────────────────────────────────────────────────── admin: brands & models

  listBrands() {
    return this.prisma.faultCodeBrand.findMany({
      orderBy: { name: 'asc' },
      include: { models: { orderBy: { name: 'asc' }, include: { _count: { select: { codes: true } } } } },
    });
  }

  async createBrand(dto: CreateFaultBrandDto) {
    const slug = toSlug(dto.slug || dto.name);
    if (!slug || RESERVED_BRAND_SLUGS.has(slug)) throw new BadRequestException('A brand needs a name with letters or digits (not "search" or "paths")');
    try {
      return await this.prisma.faultCodeBrand.create({
        data: { slug, name: dto.name.trim(), nameAr: dto.nameAr?.trim() || null, kind: dto.kind ?? 'CONTROL' },
      });
    } catch (e) {
      if (isUniqueViolation(e)) throw new ConflictException('A brand with this slug already exists');
      throw e;
    }
  }

  async updateBrand(id: string, dto: UpdateFaultBrandDto) {
    await this.brandOr404(id);
    const data: Record<string, unknown> = {};
    if (dto.name !== undefined) data.name = dto.name.trim();
    if (dto.nameAr !== undefined) data.nameAr = dto.nameAr.trim() || null;
    if (dto.kind !== undefined) data.kind = dto.kind;
    if (dto.slug !== undefined) {
      const slug = toSlug(dto.slug);
      if (!slug || RESERVED_BRAND_SLUGS.has(slug)) throw new BadRequestException('Invalid slug');
      data.slug = slug;
    }
    try {
      return await this.prisma.faultCodeBrand.update({ where: { id }, data });
    } catch (e) {
      if (isUniqueViolation(e)) throw new ConflictException('A brand with this slug already exists');
      throw e;
    }
  }

  async deleteBrand(id: string) {
    await this.brandOr404(id);
    if ((await this.prisma.faultCodeModel.count({ where: { brandId: id } })) > 0) {
      throw new ConflictException('Delete or move this brand’s models first');
    }
    await this.prisma.faultCodeBrand.delete({ where: { id } });
    return { deleted: true };
  }

  async createModel(dto: CreateFaultModelDto) {
    await this.brandOr404(dto.brandId);
    const version = dto.version?.trim() || null;
    const slug = toSlug(dto.slug || (version ? `${dto.name} ${version}` : dto.name));
    if (!slug) throw new BadRequestException('A model needs a name with letters or digits');
    try {
      return await this.prisma.faultCodeModel.create({ data: { brandId: dto.brandId, slug, name: dto.name.trim(), nameAr: dto.nameAr?.trim() || null, version } });
    } catch (e) {
      if (isUniqueViolation(e)) throw new ConflictException('This brand already has a model with this slug');
      throw e;
    }
  }

  async updateModel(id: string, dto: UpdateFaultModelDto) {
    await this.modelOr404(id);
    const data: Record<string, unknown> = {};
    if (dto.name !== undefined) data.name = dto.name.trim();
    if (dto.nameAr !== undefined) data.nameAr = dto.nameAr.trim() || null;
    if (dto.version !== undefined) data.version = dto.version.trim() || null;
    if (dto.slug !== undefined) {
      const slug = toSlug(dto.slug);
      if (!slug) throw new BadRequestException('Invalid slug');
      data.slug = slug;
    }
    try {
      return await this.prisma.faultCodeModel.update({ where: { id }, data });
    } catch (e) {
      if (isUniqueViolation(e)) throw new ConflictException('This brand already has a model with this slug');
      throw e;
    }
  }

  async deleteModel(id: string) {
    await this.modelOr404(id);
    if ((await this.prisma.faultCode.count({ where: { modelId: id } })) > 0) {
      throw new ConflictException('Delete this model’s codes first');
    }
    await this.prisma.faultCodeModel.delete({ where: { id } });
    return { deleted: true };
  }

  // ───────────────────────────────────────────────────────── admin: codes

  async listCodes(q: ListFaultCodesQueryDto) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 50;
    const query = normalizeQuery(q.q);
    const where = {
      ...(q.status ? { status: q.status } : {}),
      ...(q.modelId ? { modelId: q.modelId } : {}),
      ...(q.brandId ? { model: { brandId: q.brandId } } : {}),
      ...(query ? { OR: [{ code: { contains: normalizeCode(query) } }, { meaningAr: { contains: query } }, { meaningEn: { contains: query } }] } : {}),
    };
    const [total, rows, drafts] = await Promise.all([
      this.prisma.faultCode.count({ where }),
      this.prisma.faultCode.findMany({
        where,
        // Codes loaded together share a time: in the order of their numbers.
        orderBy: [{ status: 'asc' }, { updatedAt: 'desc' }, { code: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
        include: { model: { select: { id: true, slug: true, name: true, version: true, brand: { select: { id: true, slug: true, name: true } } } } },
      }),
      this.prisma.faultCode.count({ where: { status: DRAFT } }),
    ]);
    return { total, page, limit, drafts, data: rows };
  }

  async getCode(id: string) {
    const row = await this.prisma.faultCode.findUnique({
      where: { id },
      include: { model: { select: { id: true, slug: true, name: true, version: true, brand: { select: { id: true, slug: true, name: true } } } } },
    });
    if (!row) throw new NotFoundException('Fault code not found');
    const [items, categories] = await Promise.all([
      this.relatedItems(jsonIds(row.relatedItemIds)),
      this.relatedCategories(jsonIds(row.relatedCategoryIds)),
    ]);
    return { ...row, relatedItems: items, relatedCategories: categories };
  }

  async createCode(adminId: string, dto: UpsertFaultCodeDto) {
    this.assertValid(dto);
    await this.modelOr404(dto.modelId);
    await this.assertRelated(dto.relatedItemIds, dto.relatedCategoryIds);
    const code = normalizeCode(dto.code);
    try {
      return await this.prisma.faultCode.create({
        data: {
          modelId: dto.modelId,
          code,
          codeSlug: codeToSlug(code),
          meaningAr: dto.meaningAr.trim(),
          meaningEn: dto.meaningEn?.trim() || null,
          causesAr: toLines(dto.causesAr ?? []),
          causesEn: toLines(dto.causesEn ?? []),
          checkStepsAr: toLines(dto.checkStepsAr ?? []),
          checkStepsEn: toLines(dto.checkStepsEn ?? []),
          segments: normalizeSegments(dto.segments) || null,
          displayNoteAr: dto.displayNoteAr?.trim() || null,
          displayNoteEn: dto.displayNoteEn?.trim() || null,
          topic: dto.topic || null,
          relatedItemIds: jsonIds(dto.relatedItemIds ?? []),
          relatedCategoryIds: jsonIds(dto.relatedCategoryIds ?? []),
          guideSlugs: knownGuides(dto.guideSlugs ?? []),
          sourceType: dto.sourceType as FaultCodeSourceType,
          sourceNote: dto.sourceNote.trim(),
          sourceUrl: dto.sourceUrl?.trim() || null,
          status: DRAFT,
          createdById: adminId,
        },
      });
    } catch (e) {
      if (isUniqueViolation(e)) throw new ConflictException('This model already has this code');
      throw e;
    }
  }

  async updateCode(adminId: string, id: string, dto: UpdateFaultCodeDto) {
    const before = await this.prisma.faultCode.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('Fault code not found');
    const merged = {
      code: dto.code ?? before.code,
      meaningAr: dto.meaningAr ?? before.meaningAr,
      meaningEn: dto.meaningEn ?? before.meaningEn,
      segments: dto.segments ?? before.segments,
      topic: dto.topic ?? before.topic,
      sourceType: dto.sourceType ?? before.sourceType,
      sourceNote: dto.sourceNote ?? before.sourceNote,
      sourceUrl: dto.sourceUrl ?? before.sourceUrl,
    };
    this.assertValid(merged);
    if (dto.modelId && dto.modelId !== before.modelId) await this.modelOr404(dto.modelId);
    await this.assertRelated(dto.relatedItemIds, dto.relatedCategoryIds);

    const data: Record<string, unknown> = { updatedById: adminId };
    if (dto.modelId !== undefined) data.modelId = dto.modelId;
    if (dto.code !== undefined) {
      data.code = normalizeCode(dto.code);
      data.codeSlug = codeToSlug(data.code as string);
    }
    Object.assign(data, this.contentData(dto));

    // Anything a reviewer vouched for changed: it must be reviewed again before it is public.
    const resetReview = before.status === REVIEWED && touchesReviewedContent(before as unknown as Record<string, unknown>, data);
    if (resetReview) Object.assign(data, { status: DRAFT, reviewedAt: null, reviewedById: null });

    try {
      const row = await this.prisma.faultCode.update({ where: { id }, data });
      return { ...row, reviewReset: resetReview };
    } catch (e) {
      if (isUniqueViolation(e)) throw new ConflictException('This model already has this code');
      throw e;
    }
  }

  /** Only drafts can be deleted; a reviewed code is unpublished first. */
  async deleteCode(id: string) {
    const row = await this.prisma.faultCode.findUnique({ where: { id }, select: { status: true } });
    if (!row) throw new NotFoundException('Fault code not found');
    if (row.status === REVIEWED) throw new ConflictException('Unpublish (return to draft) a reviewed code before deleting it');
    await this.prisma.faultCode.delete({ where: { id } });
    return { deleted: true };
  }

  /** DRAFT → REVIEWED. Re-validates (a source is mandatory) and records who and when. */
  async review(adminId: string, id: string) {
    const row = await this.prisma.faultCode.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Fault code not found');
    this.assertValid(row);
    if (row.status === REVIEWED) return row;
    return this.prisma.faultCode.update({
      where: { id },
      data: { status: REVIEWED, reviewedById: adminId, reviewedAt: new Date(), updatedById: adminId },
    });
  }

  /** REVIEWED → DRAFT: hides it from the public pages at once. */
  async unpublish(adminId: string, id: string) {
    const row = await this.prisma.faultCode.findUnique({ where: { id }, select: { id: true } });
    if (!row) throw new NotFoundException('Fault code not found');
    return this.prisma.faultCode.update({
      where: { id },
      data: { status: DRAFT, reviewedById: null, reviewedAt: null, updatedById: adminId },
    });
  }

  // ───────────────────────────────────────────────────────── admin: Excel

  /** The import sheet: header row, one clearly fake example row, and a help sheet. */
  importTemplate(): Buffer {
    const sheet = XLSX.utils.aoa_to_sheet([
      [...IMPORT_COLUMNS],
      [
        'EXAMPLE-BRAND',
        'CONTROL',
        'EXAMPLE-MODEL',
        'v1',
        'X-00',
        'مثال فقط: احذف هذا الصف واكتب المعنى كما في دليل الشركة',
        'Example only: delete this row and write the meaning exactly as the manual says',
        'سبب 1; سبب 2',
        'cause 1; cause 2',
        'خطوة فحص آمنة 1; خطوة 2',
        'safe check 1; check 2',
        '',
        '',
        'MANUFACTURER_MANUAL',
        'اسم الدليل، الإصدار، رقم الصفحة',
        '',
        'اسم الكارت بالعربي',
        'ABF',
        '',
        '',
        'SAFETY',
        '',
      ].map((c) => guardFormula(c)),
    ]);
    sheet['!cols'] = IMPORT_COLUMNS.map(() => ({ wch: 24 }));
    const help = XLSX.utils.aoa_to_sheet([
      ['طريقة الاستخدام / How to use'],
      ['- كل صف = كود واحد لطراز محدد. الماركة والطراز والكود والمعنى بالعربي والمصدر إلزامية.'],
      ['- source_type: MANUFACTURER_MANUAL (دليل الشركة المصنعة) أو VERIFIED_TECHNICIAN (فني موثّق راجعه).'],
      ['- source_note: اسم الدليل وإصداره ورقم الصفحة، أو اسم الفني الموثّق الذي راجع الكود.'],
      ['- القوائم (الأسباب وخطوات الفحص والقطع) تُفصل بسطر جديد أو بـ ";".'],
      ['- related_item_slugs / related_category_slugs: الـ slug من رابط المنتج أو القسم في الموقع.'],
      ['- segments: الخطوط المضيئة على الشاشة بحروفها: A العلوي، B وC على اليمين، D السفلي، E وF على اليسار، G الأوسط. مثال: ABF.'],
      ['- display_note_ar / display_note_en: إذا كانت الشاشة لا تعرض شكلًا ثابتًا، مثال: رقم الدور يظهر ويختفي.'],
      ['- topic: SAFETY (أمان وأبواب) أو TRAVEL (الحركة والنهايات) أو POWER (الكهرباء والماكينة) أو NOTICE (أوضاع وتنبيهات) أو LINK (اتصال الكروت).'],
      ['- guide_slugs: آخر جزء من رابط دليل الصيانة في الموقع، مثال: أقفال-الأبواب.'],
      ['- كل الأكواد المستوردة تدخل «مسودة» ولا تظهر للعامة قبل المراجعة. الأكواد التي تمت مراجعتها لا يغيّرها الاستيراد.'],
      ['- لا تنسخ جداول أكواد عامة من الإنترنت: نفس الكود يختلف معناه من طراز لآخر.'],
    ]);
    help['!cols'] = [{ wch: 110 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet, 'codes');
    XLSX.utils.book_append_sheet(wb, help, 'help');
    return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  }

  /** Parse, validate and (unless dryRun) write drafts. Same report either way. */
  async importExcel(adminId: string, buffer: Buffer, dryRun: boolean): Promise<ImportReport> {
    const sheet = readWorkbookSafely(buffer);
    if (!sheet) throw new BadRequestException('The spreadsheet has no sheets');
    const raw = XLSX.utils.sheet_to_json<ImportRaw>(sheet, { header: [...IMPORT_COLUMNS], range: 1, defval: '' });
    const nonEmpty = raw
      .map((r, i) => ({ r, row: i + 2 }))
      .filter(({ r }) => IMPORT_COLUMNS.some((c) => String(r[c] ?? '').trim() !== ''));
    if (nonEmpty.length === 0) throw new BadRequestException('The spreadsheet has no rows');
    if (nonEmpty.length > LIMITS.importRows) throw new BadRequestException(`At most ${LIMITS.importRows} codes per import`);

    const parsed = nonEmpty.map(({ r, row }) => ({ row, raw: r, ...parseImportRow(r) }));
    markDuplicates(parsed);

    // Resolve what already exists in a handful of queries.
    const valid = parsed.filter((p) => p.parsed) as Array<(typeof parsed)[number] & { parsed: ImportRowParsed }>;
    const brandSlugs = [...new Set(valid.map((p) => p.parsed.brandSlug))];
    const brands = brandSlugs.length
      ? await this.prisma.faultCodeBrand.findMany({ where: { slug: { in: brandSlugs } }, select: { id: true, slug: true } })
      : [];
    const brandId = new Map(brands.map((b) => [b.slug, b.id]));
    const models = brands.length
      ? await this.prisma.faultCodeModel.findMany({ where: { brandId: { in: brands.map((b) => b.id) } }, select: { id: true, slug: true, brandId: true } })
      : [];
    const modelId = new Map(models.map((m) => [`${m.brandId}|${m.slug}`, m.id]));
    const existing = models.length
      ? await this.prisma.faultCode.findMany({ where: { modelId: { in: models.map((m) => m.id) } }, select: { id: true, modelId: true, codeSlug: true, status: true } })
      : [];
    const existingCode = new Map(existing.map((c) => [`${c.modelId}|${c.codeSlug}`, c]));

    const itemSlugs = [...new Set(valid.flatMap((p) => p.parsed.itemSlugs))];
    const catSlugs = [...new Set(valid.flatMap((p) => p.parsed.categorySlugs))];
    const [items, cats] = await Promise.all([
      itemSlugs.length ? this.prisma.item.findMany({ where: { slug: { in: itemSlugs } }, select: { id: true, slug: true } }) : [],
      catSlugs.length ? this.prisma.category.findMany({ where: { slug: { in: catSlugs } }, select: { id: true, slug: true } }) : [],
    ]);
    const itemBySlug = new Map<string, string>(items.map((i: { slug: string | null; id: string }) => [i.slug as string, i.id] as [string, string]));
    const catBySlug = new Map<string, string>(cats.map((c: { slug: string | null; id: string }) => [c.slug as string, c.id] as [string, string]));

    const report: ImportReport = { dryRun, total: parsed.length, created: 0, updated: 0, skipped: 0, errors: 0, rows: [] };
    for (const p of parsed) {
      const base = {
        row: p.row,
        brand: String(p.raw.brand ?? '').trim(),
        model: String(p.raw.model ?? '').trim(),
        code: normalizeCode(p.raw.code),
      };
      if (!p.parsed) {
        report.errors++;
        report.rows.push({ ...base, action: 'ERROR', problems: p.problems });
        continue;
      }
      const v = p.parsed;
      const problems: ImportReportRow['problems'] = [];
      const relatedItemIds = v.itemSlugs.map((s) => itemBySlug.get(s)).filter((x): x is string => !!x);
      const relatedCategoryIds = v.categorySlugs.map((s) => catBySlug.get(s)).filter((x): x is string => !!x);
      if (relatedItemIds.length < v.itemSlugs.length) problems.push('ITEM_NOT_FOUND');
      if (relatedCategoryIds.length < v.categorySlugs.length) problems.push('CATEGORY_NOT_FOUND');
      if (knownGuides(v.guideSlugs).length < v.guideSlugs.length) problems.push('GUIDE_NOT_FOUND');
      if (problems.length) {
        report.errors++;
        report.rows.push({ ...base, action: 'ERROR', problems });
        continue;
      }
      const bId = brandId.get(v.brandSlug);
      const mId = bId ? modelId.get(`${bId}|${v.modelSlug}`) : undefined;
      const prior = mId ? existingCode.get(`${mId}|${v.codeSlug}`) : undefined;
      if (prior?.status === REVIEWED) {
        report.skipped++;
        report.rows.push({ ...base, action: 'SKIP_REVIEWED', problems: [] });
        continue;
      }
      const action = prior ? 'UPDATE' : 'CREATE';
      const row: ImportReportRow = { ...base, action, problems: [], newBrand: !bId, newModel: !mId };
      if (!dryRun) {
        const realBrandId =
          bId ??
          (await this.prisma.faultCodeBrand.upsert({
            where: { slug: v.brandSlug },
            create: { slug: v.brandSlug, name: v.brandName, kind: v.brandKind },
            update: {},
            select: { id: true },
          })).id;
        brandId.set(v.brandSlug, realBrandId);
        const realModelId =
          mId ??
          (await this.prisma.faultCodeModel.upsert({
            where: { brandId_slug: { brandId: realBrandId, slug: v.modelSlug } },
            create: { brandId: realBrandId, slug: v.modelSlug, name: v.modelName, nameAr: v.modelNameAr, version: v.version },
            update: {},
            select: { id: true },
          })).id;
        modelId.set(`${realBrandId}|${v.modelSlug}`, realModelId);
        const content = {
          code: v.code,
          codeSlug: v.codeSlug,
          meaningAr: v.meaningAr,
          meaningEn: v.meaningEn,
          causesAr: v.causesAr,
          causesEn: v.causesEn,
          checkStepsAr: v.checkStepsAr,
          checkStepsEn: v.checkStepsEn,
          segments: v.segments,
          displayNoteAr: v.displayNoteAr,
          displayNoteEn: v.displayNoteEn,
          topic: v.topic,
          relatedItemIds,
          relatedCategoryIds,
          guideSlugs: v.guideSlugs,
          sourceType: v.sourceType,
          sourceNote: v.sourceNote,
          sourceUrl: v.sourceUrl,
        };
        if (prior) {
          await this.prisma.faultCode.update({ where: { id: prior.id }, data: { ...content, updatedById: adminId } });
        } else {
          const created = await this.prisma.faultCode.create({
            data: { ...content, modelId: realModelId, status: DRAFT, createdById: adminId },
            select: { id: true, modelId: true, codeSlug: true, status: true },
          });
          existingCode.set(`${realModelId}|${v.codeSlug}`, created);
        }
      }
      if (action === 'CREATE') report.created++;
      else report.updated++;
      report.rows.push(row);
    }
    return report;
  }

  // ───────────────────────────────────────────────────────── helpers

  /** The content fields a PATCH sets (undefined = untouched). */
  private contentData(dto: UpdateFaultCodeDto) {
    const out: Record<string, unknown> = {};
    if (dto.meaningAr !== undefined) out.meaningAr = dto.meaningAr.trim();
    if (dto.meaningEn !== undefined) out.meaningEn = dto.meaningEn.trim() || null;
    if (dto.causesAr !== undefined) out.causesAr = toLines(dto.causesAr);
    if (dto.causesEn !== undefined) out.causesEn = toLines(dto.causesEn);
    if (dto.checkStepsAr !== undefined) out.checkStepsAr = toLines(dto.checkStepsAr);
    if (dto.checkStepsEn !== undefined) out.checkStepsEn = toLines(dto.checkStepsEn);
    if (dto.relatedItemIds !== undefined) out.relatedItemIds = jsonIds(dto.relatedItemIds);
    if (dto.relatedCategoryIds !== undefined) out.relatedCategoryIds = jsonIds(dto.relatedCategoryIds);
    if (dto.segments !== undefined) out.segments = normalizeSegments(dto.segments) || null;
    if (dto.displayNoteAr !== undefined) out.displayNoteAr = dto.displayNoteAr.trim() || null;
    if (dto.displayNoteEn !== undefined) out.displayNoteEn = dto.displayNoteEn.trim() || null;
    if (dto.topic !== undefined) out.topic = dto.topic || null;
    if (dto.guideSlugs !== undefined) out.guideSlugs = knownGuides(dto.guideSlugs);
    if (dto.sourceType !== undefined) out.sourceType = dto.sourceType;
    if (dto.sourceNote !== undefined) out.sourceNote = dto.sourceNote.trim();
    if (dto.sourceUrl !== undefined) out.sourceUrl = dto.sourceUrl.trim() || null;
    return out;
  }

  private assertValid(input: {
    code: string;
    meaningAr: string;
    meaningEn?: string | null;
    segments?: string | null;
    topic?: string | null;
    sourceType: string;
    sourceNote: string;
    sourceUrl?: string | null;
  }) {
    const problems = validateFaultCode(input);
    if (problems.length) throw new BadRequestException({ message: 'Invalid fault code', problems });
  }

  private async assertRelated(itemIds?: string[], categoryIds?: string[]) {
    const items = jsonIds(itemIds ?? []);
    const cats = jsonIds(categoryIds ?? []);
    if (items.length && (await this.prisma.item.count({ where: { id: { in: items } } })) !== items.length) {
      throw new BadRequestException('A related item was not found');
    }
    if (cats.length && (await this.prisma.category.count({ where: { id: { in: cats } } })) !== cats.length) {
      throw new BadRequestException('A related category was not found');
    }
  }

  private async brandOr404(id: string) {
    const b = await this.prisma.faultCodeBrand.findUnique({ where: { id }, select: { id: true } });
    if (!b) throw new NotFoundException('Brand not found');
    return b;
  }

  private async modelOr404(id: string) {
    const m = await this.prisma.faultCodeModel.findUnique({ where: { id }, select: { id: true } });
    if (!m) throw new NotFoundException('Model not found');
    return m;
  }
}
