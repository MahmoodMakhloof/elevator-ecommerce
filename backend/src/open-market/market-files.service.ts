import { BadRequestException, HttpException, HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { t } from '../i18n/i18n';
import { DAY_MS } from './market-policy';
import {
  MARKET_FILES_PER_DAY,
  MARKET_FILE_BYTES_PER_DAY,
  MARKET_FILE_MAX_BYTES,
  MARKET_FILE_NAME,
  MARKET_FILE_TYPES,
  MarketFileRef,
  detectMarketFile,
  displayFileName,
  marketFileName,
  marketFileUrl,
  signedFilePath,
  verifyFileLink,
} from './market-files';

const KEY = (filename: string) => `market-files/${filename}`;

/** Private files of the open market (see market-files.ts for the rules). */
@Injectable()
export class MarketFilesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  async upload(user: { id: string }, file: Express.Multer.File | undefined): Promise<MarketFileRef> {
    const locale = (await this.prisma.user.findUnique({ where: { id: user.id }, select: { locale: true } }))?.locale ?? 'ar';
    if (!file?.buffer?.length) throw new BadRequestException('No file uploaded');
    if (file.buffer.length > MARKET_FILE_MAX_BYTES) {
      throw new BadRequestException({ statusCode: 400, code: 'FILE_TOO_LARGE', message: t(locale, 'market.files.tooLarge') });
    }
    const detected = detectMarketFile(file.buffer, String(file.originalname ?? ''));
    if (!detected) {
      throw new BadRequestException({ statusCode: 400, code: 'FILE_TYPE', message: t(locale, 'market.files.type') });
    }
    const since = new Date(Date.now() - DAY_MS);
    const agg = await this.prisma.marketFile.aggregate({
      where: { uploaderId: user.id, createdAt: { gte: since } },
      _count: { _all: true },
      _sum: { sizeBytes: true },
    });
    if (agg._count._all >= MARKET_FILES_PER_DAY || (agg._sum.sizeBytes ?? 0) + file.buffer.length > MARKET_FILE_BYTES_PER_DAY) {
      throw new HttpException(
        { statusCode: 429, code: 'MARKET_FILES_CAP', message: t(locale, 'market.files.cap') },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    const filename = `${Date.now()}-${randomBytes(6).toString('hex')}.${detected.ext}`;
    const name = displayFileName(file.originalname ?? '', detected.ext);
    await this.storage.put(KEY(filename), file.buffer, detected.mime, 'private');
    try {
      await this.prisma.marketFile.create({
        data: {
          filename,
          uploaderId: user.id,
          name,
          mimeType: detected.mime,
          sizeBytes: file.buffer.length,
          sha256: createHash('sha256').update(file.buffer).digest('hex'),
        },
      });
    } catch (err) {
      await this.storage.delete(KEY(filename), 'private').catch(() => undefined);
      throw err;
    }
    return { url: marketFileUrl(filename), name, size: file.buffer.length, mime: detected.mime };
  }

  /**
   * Resolves attachment URLs for a request/offer: each must be a file this
   * user uploaded through /market/files. Returns the stored references.
   */
  async resolveOwn(userId: string, urls: string[] | undefined, locale = 'ar'): Promise<MarketFileRef[]> {
    const list = [...new Set((urls ?? []).filter(Boolean))];
    if (!list.length) return [];
    const names = list.map((u) => marketFileName(u));
    const bad = list.filter((_, i) => !names[i]);
    const rows = await this.prisma.marketFile.findMany({
      where: { filename: { in: names.filter((n): n is string => !!n) }, uploaderId: userId },
      select: { filename: true, name: true, sizeBytes: true, mimeType: true },
    });
    const byName = new Map(rows.map((r) => [r.filename, r]));
    names.forEach((n, i) => {
      if (n && !byName.has(n)) bad.push(list[i]);
    });
    if (bad.length) {
      throw new BadRequestException({ statusCode: 400, code: 'FILE_NOT_ALLOWED', message: t(locale, 'market.files.notAllowed'), urls: bad });
    }
    return names.map((n) => {
      const r = byName.get(n!)!;
      return { url: marketFileUrl(r.filename), name: r.name, size: r.sizeBytes, mime: r.mimeType };
    });
  }

  /**
   * Who may open a file: its uploader and admins; for a file attached to a
   * request, its owner and the traders it was dispatched to (not while hidden
   * by moderation); for a file attached to an offer, the request owner (not
   * while the offer is hidden). Anyone else gets a 404.
   */
  async mayView(filename: string, user: { id: string; role?: string }): Promise<{ name: string; mime: string } | null> {
    if (!MARKET_FILE_NAME.test(filename)) return null;
    const file = await this.prisma.marketFile.findUnique({
      where: { filename },
      select: { uploaderId: true, name: true, mimeType: true },
    });
    if (!file) return null;
    const ok = { name: file.name, mime: file.mimeType };
    if (file.uploaderId === user.id || user.role === 'ADMIN') return ok;
    const url = marketFileUrl(filename);
    const refers = (v: unknown) => (Array.isArray(v) ? v : v ? [v] : []).some((a) => (a as { url?: string })?.url === url);

    // Request file: I am a trader the uploader's request was sent to.
    const trader = await this.prisma.traderProfile.findUnique({ where: { userId: user.id }, select: { id: true } });
    if (trader) {
      const requests = await this.prisma.partRequest.findMany({
        where: { userId: file.uploaderId, hiddenAt: null, dispatches: { some: { traderId: trader.id } } },
        select: { attachments: true },
        orderBy: { createdAt: 'desc' },
        take: 200,
      });
      if (requests.some((r) => refers(r.attachments))) return ok;
    }
    // Offer file: the offer's trader (the uploader) answered my request.
    const offers = await this.prisma.partOffer.findMany({
      where: { trader: { userId: file.uploaderId }, request: { userId: user.id }, hiddenAt: null },
      select: { attachment: true },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    if (offers.some((o) => refers(o.attachment))) return ok;
    // Used market (used-market/): a listing document (inspection certificate) of a seller I contacted.
    const usedListings = await this.prisma.usedListing.findMany({
      where: { sellerUserId: file.uploaderId, hiddenAt: null, removedAt: null, documents: { not: Prisma.DbNull } },
      select: { id: true, documents: true },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    const usedWith = usedListings.filter((l) => refers(l.documents)).map((l) => l.id);
    if (usedWith.length && (await this.prisma.usedContactReveal.count({ where: { buyerUserId: user.id, listingId: { in: usedWith } } }))) return ok;
    return null;
  }

  /** A short-lived plain link for apps/browsers (no Authorization header needed). */
  async link(filename: string, user: { id: string; role?: string }) {
    const meta = await this.mayView(filename, user);
    if (!meta) throw new NotFoundException('File not found');
    return { ...signedFilePath(filename), name: meta.name, mime: meta.mime };
  }

  /** Opens a file from a signed link (checked when the link was issued). */
  async openSigned(filename: string, exp: string, sig: string) {
    if (!verifyFileLink(filename, exp, sig)) throw new NotFoundException('Link expired');
    const meta = await this.prisma.marketFile.findUnique({ where: { filename }, select: { name: true, mimeType: true } });
    if (!meta) throw new NotFoundException('File not found');
    return this.fileFor(filename, { name: meta.name, mime: meta.mimeType });
  }

  async open(filename: string, user: { id: string; role?: string }) {
    const meta = await this.mayView(filename, user);
    if (!meta) throw new NotFoundException('File not found');
    return this.fileFor(filename, meta);
  }

  private async fileFor(filename: string, meta: { name: string; mime: string }) {
    const mime = MARKET_FILE_TYPES[filename.slice(filename.lastIndexOf('.') + 1)] ?? 'application/octet-stream';
    const file = await this.storage.privateFile(KEY(filename), mime);
    if (file.kind === 'local' && !(await this.storage.exists(KEY(filename), 'private'))) throw new NotFoundException('File not found');
    return { file, name: meta.name, mime };
  }
}
