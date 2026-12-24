import { BadRequestException, HttpException, HttpStatus, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { ActivityLogsService } from '../activity-logs/activity-logs.service';
import { CategoriesService } from '../categories/categories.service';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { uploadPrefixes } from '../support/reply-attachments';
import { UploadService } from '../upload/upload.service';
import { backendHost } from '../upload/uploaded-asset.service';
import { PictureKind, PictureTargetDto, SavePictureDto, StartPictureDto } from './dto/image-studio.dto';
import { ESTIMATED_COST_USD, OpenRouterImages, PictureError, dataUrl, pictureMime, resolveImageConfig } from './openrouter-images';
import { categoryPrompt, productPrompt } from './studio-prompts';

type Step = 'DRAWING' | 'CUTTING';

interface Job {
  id: string;
  adminId: string;
  status: 'RUNNING' | 'DONE' | 'FAILED';
  step: Step;
  startedAt: number;
  finishedAt: number | null;
  costUsd: number;
  /** On a transparent background, before the watermark. */
  picture: { mime: string; base64: string } | null;
  error: string | null;
  /** What the picture service said, for whoever has to fix it. */
  detail: string | null;
}

interface Target {
  kind: PictureKind;
  id: string;
  /** Arabic name when there is one. */
  title: string;
  pictures: string[];
  prompt: (opts: { hasReference: boolean; note?: string }) => string;
}

const MAX_RUNNING = 3;
/** Finished pictures wait in memory for the panel to fetch them, then go. */
const KEEP_MS = 15 * 60_000;
const DAY_MS = 86_400_000;
const REFERENCE_TIMEOUT_MS = 20_000;
const MAX_REFERENCE_BYTES = 12 * 1024 * 1024;
export const GENERATED_ACTION = 'picture_generated';

/**
 * Professional pictures for products and categories: the part photographed
 * again in a studio on a transparent background (OpenRouter, openrouter-images.ts).
 *
 * A job takes 15 to 60 seconds, longer than the proxy in front of the API waits,
 * so the panel starts one and asks for it until it is there. The panel frames the
 * picture and stamps the watermark (a canvas; the server has no image library),
 * shows it to the admin, and only a picture they accept is saved.
 */
@Injectable()
export class ImageStudioService {
  private readonly logger = new Logger(ImageStudioService.name);
  private readonly jobs = new Map<string, Job>();
  /** Overridable in tests. */
  fetchImpl: typeof fetch = (input, init) => fetch(input, init);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly storage: StorageService,
    private readonly uploads: UploadService,
    private readonly categories: CategoriesService,
    private readonly logs: ActivityLogsService,
  ) {}

  /** Pictures per 24 hours, for all admins together: a stuck script cannot spend the credit. */
  private dailyLimit(): number {
    const n = Number(this.config.get('IMAGE_DAILY_LIMIT'));
    return Number.isInteger(n) && n > 0 ? n : 300;
  }

  private madeToday(): Promise<number> {
    return this.prisma.activityLog.count({ where: { action: GENERATED_ACTION, createdAt: { gte: new Date(Date.now() - DAY_MS) } } });
  }

  /** Whether the studio works, and what the panel says before starting. */
  async status(target?: PictureTargetDto) {
    const cfg = resolveImageConfig((k) => this.config.get(k));
    const [made, t] = await Promise.all([this.madeToday(), target ? this.target(target.kind, target.id) : null]);
    return {
      ready: !!cfg,
      model: cfg?.model ?? null,
      estimatedCostUsd: ESTIMATED_COST_USD,
      leftToday: Math.max(0, this.dailyLimit() - made),
      /** Other products with the same main picture (sizes of one part, usually). */
      sharedWith: t?.kind === 'ITEM' && t.pictures[0] ? (await this.sameMainPicture(t)).length : 0,
    };
  }

  async start(adminId: string, dto: StartPictureDto): Promise<{ jobId: string }> {
    const cfg = resolveImageConfig((k) => this.config.get(k));
    if (!cfg) throw new BadRequestException('توليد الصور يحتاج مفتاح OpenRouter في إعدادات الخادم (LLM_API_KEY).');
    if (dto.mode === 'CUTOUT' && !dto.referenceUrl) throw new BadRequestException('اختر الصورة التي تريد إزالة خلفيتها.');
    this.sweep();
    if ([...this.jobs.values()].filter((j) => j.status === 'RUNNING').length >= MAX_RUNNING) {
      throw new HttpException('هناك صور تُولَّد الآن. انتظر انتهاءها ثم أعد المحاولة.', HttpStatus.TOO_MANY_REQUESTS);
    }
    if ((await this.madeToday()) >= this.dailyLimit()) {
      throw new HttpException(`وصلت إلى الحد اليومي (${this.dailyLimit()} صورة). يتجدد خلال 24 ساعة.`, HttpStatus.TOO_MANY_REQUESTS);
    }
    const target = await this.target(dto.kind, dto.id);
    const reference = dto.referenceUrl ? await this.reference(dto.referenceUrl.trim(), target) : null;

    const job: Job = {
      id: randomUUID(),
      adminId,
      status: 'RUNNING',
      step: dto.mode === 'CUTOUT' ? 'CUTTING' : 'DRAWING',
      startedAt: Date.now(),
      finishedAt: null,
      costUsd: 0,
      picture: null,
      error: null,
      detail: null,
    };
    this.jobs.set(job.id, job);
    const images = new OpenRouterImages(cfg, this.fetchImpl);
    void this.run(job, images, dto, target, reference, cfg.model);
    return { jobId: job.id };
  }

  /** The two steps. Never throws: the outcome is on the job. */
  private async run(job: Job, images: OpenRouterImages, dto: StartPictureDto, target: Target, reference: string | null, model: string): Promise<void> {
    try {
      let source = reference;
      if (dto.mode === 'STUDIO') {
        const drawn = await images.draw(target.prompt({ hasReference: !!reference, note: dto.note }), reference ? [reference] : []);
        job.costUsd += drawn.costUsd;
        job.step = 'CUTTING';
        source = dataUrl(drawn.bytes, drawn.mime);
      }
      const cut = await images.cutOut(source!);
      job.costUsd += cut.costUsd;
      job.picture = { mime: cut.mime, base64: cut.bytes.toString('base64') };
      job.status = 'DONE';
    } catch (e) {
      job.status = 'FAILED';
      if (e instanceof PictureError) {
        job.error = e.message;
        job.detail = e.detail;
      } else {
        job.error = 'حدث خطأ أثناء توليد الصورة. أعد المحاولة.';
      }
      this.logger.warn(`Picture for ${dto.kind} ${dto.id} failed at ${job.step}: ${e instanceof PictureError ? `${e.status} ${e.detail ?? ''}` : e}`);
    } finally {
      job.finishedAt = Date.now();
      // Counted when it was made or paid for: a drawing whose cut-out failed was still charged.
      if (job.status === 'DONE' || job.costUsd > 0) {
        await this.logs
          .create({
            userId: job.adminId,
            type: 'SYSTEM_EVENT',
            entityType: dto.kind === 'ITEM' ? 'item' : 'category',
            entityId: dto.id,
            action: GENERATED_ACTION,
            description: `توليد صورة احترافية: ${target.title}`,
            metadata: { mode: dto.mode, model, costUsd: job.costUsd, fromPhoto: !!reference, done: job.status === 'DONE' },
          })
          .catch((e) => this.logger.warn(`Activity log failed: ${e}`));
      }
    }
  }

  job(adminId: string, id: string) {
    const j = this.jobs.get(id);
    if (!j || j.adminId !== adminId) throw new NotFoundException('انتهت صلاحية هذه الصورة. ولّد صورة جديدة.');
    return { status: j.status, step: j.step, costUsd: j.costUsd, picture: j.picture, error: j.error, detail: j.detail };
  }

  /** The admin accepted a picture: it becomes the main one. */
  async save(adminId: string, dto: SavePictureDto, file?: Express.Multer.File, clean?: Express.Multer.File) {
    if (!file) throw new BadRequestException('لم تصل الصورة. أعد المحاولة.');
    const target = await this.target(dto.kind, dto.id);
    // Asked before anything changes: afterwards the old picture is no longer this product's.
    const others = dto.kind === 'ITEM' && dto.applyToSame && target.pictures[0] ? await this.sameMainPicture(target) : [];
    const url = await this.uploads.uploadStudioPicture(file, clean, { id: adminId, role: 'ADMIN' });

    if (dto.kind === 'CATEGORY') {
      await this.categories.update(dto.id, { image: url }, adminId);
      return { url, pictures: [url], updated: 1 };
    }

    const rows = await this.prisma.item.findMany({ where: { id: { in: [dto.id, ...others] } }, select: { id: true, images: true } });
    const next = (images: unknown) => [url, ...pictureList(images).slice(dto.keepOld ? 0 : 1).filter((u) => u !== url)];
    await this.prisma.$transaction(
      rows.map((r) => this.prisma.item.update({ where: { id: r.id }, data: { images: next(r.images), studioImage: url } })),
    );
    await this.logs.create({
      userId: adminId,
      type: 'ITEM_UPDATED',
      entityType: 'item',
      entityId: dto.id,
      action: 'picture_saved',
      description: others.length ? `صورة احترافية جديدة: ${target.title}، ومعه ${others.length} منتج بالصورة نفسها` : `صورة احترافية جديدة: ${target.title}`,
      metadata: { url, keepOld: !!dto.keepOld, items: rows.map((r) => r.id) },
    });
    return { url, pictures: next(rows.find((r) => r.id === dto.id)?.images), updated: rows.length };
  }

  private async target(kind: PictureKind, id: string): Promise<Target> {
    if (kind === 'ITEM') {
      const item = await this.prisma.item.findUnique({ where: { id }, include: { category: true, brandRef: true } });
      if (!item) throw new NotFoundException('هذا المنتج غير موجود.');
      return {
        kind,
        id,
        title: item.nameAr || item.name,
        pictures: pictureList(item.images),
        prompt: (opts) =>
          productPrompt(
            { name: item.name, nameAr: item.nameAr, brand: item.brandRef?.name ?? item.brand, category: item.category?.name, specifications: item.specifications },
            opts,
          ),
      };
    }
    const category = await this.prisma.category.findUnique({
      where: { id },
      include: { parent: { select: { name: true } }, children: { where: { isActive: true }, select: { name: true }, orderBy: { order: 'asc' } } },
    });
    if (!category) throw new NotFoundException('هذا التصنيف غير موجود.');
    return {
      kind,
      id,
      title: category.nameAr || category.name,
      pictures: category.image ? [category.image] : [],
      prompt: (opts) =>
        categoryPrompt({ name: category.name, nameAr: category.nameAr, parent: category.parent?.name, children: category.children.map((c) => c.name) }, opts),
    };
  }

  private async sameMainPicture(t: Target): Promise<string[]> {
    const rows = await this.prisma.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM items WHERE JSON_UNQUOTE(JSON_EXTRACT(images, '$[0]')) = ${t.pictures[0]} AND id <> ${t.id}`;
    return rows.map((r) => r.id);
  }

  /**
   * The photo to work from, inside the request itself, so the model never has
   * to reach our storage. Only our own uploads are read by this server; an old
   * picture hosted elsewhere is passed on as its link.
   */
  private async reference(url: string, target: Target): Promise<string> {
    const host = backendHost().replace(/\/+$/, '');
    const absolute = url.startsWith('/uploads/') ? `${host}${url}` : url;
    const ours = uploadPrefixes([this.storage.config.publicBaseUrl, host]).some((p) => absolute.startsWith(p));
    if (!ours || absolute.includes('..')) {
      if (target.pictures.includes(url) && url.startsWith('https://')) return url;
      throw new BadRequestException('اختر صورة من الصور الحالية أو ارفع صورة جديدة.');
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REFERENCE_TIMEOUT_MS);
    try {
      // This server's own uploads are asked for from the inside, not through its public address.
      const from = absolute.startsWith(`${host}/`) ? `http://127.0.0.1:${process.env.PORT || 4422}${absolute.slice(host.length)}` : absolute;
      const res = await this.fetchImpl(from, { signal: controller.signal });
      const bytes = res.ok ? Buffer.from(await res.arrayBuffer()) : null;
      const mime = bytes && bytes.length <= MAX_REFERENCE_BYTES ? pictureMime(bytes) : null;
      if (!bytes || !mime) throw new BadRequestException('تعذّرت قراءة صورة المصدر. ارفعها من جديد بصيغة JPG أو PNG أو WebP.');
      return dataUrl(bytes, mime);
    } catch (e) {
      if (e instanceof HttpException) throw e;
      throw new BadRequestException('تعذّر تحميل صورة المصدر. ارفعها من جديد أو أعد المحاولة.');
    } finally {
      clearTimeout(timer);
    }
  }

  private sweep(now = Date.now()) {
    for (const [id, j] of this.jobs) if (j.finishedAt && now - j.finishedAt > KEEP_MS) this.jobs.delete(id);
  }
}

/** `Item.images` as a clean list of links. */
export const pictureList = (images: unknown): string[] =>
  Array.isArray(images) ? images.filter((u): u is string => typeof u === 'string' && !!u.trim()) : [];
