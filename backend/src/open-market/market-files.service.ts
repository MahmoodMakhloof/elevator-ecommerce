import { BadRequestException, HttpException, HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { t } from '../i18n/i18n';
import { DAY_MS } from './market-policy';
import { detectAudio } from '../upload/upload.service';
import {
  MARKET_FILES_PER_DAY,
  MARKET_FILE_BYTES_PER_DAY,
  MARKET_FILE_MAX_BYTES,
  MARKET_FILE_NAME,
  MARKET_FILE_TYPES,
  MARKET_IMAGE_EXTS,
  MARKET_MEDIA_LINK_SECONDS,
  MARKET_MEDIA_MAX_BYTES,
  MarketFileRef,
  detectMarketFile,
  displayFileName,
  marketFileName,
  marketFileUrl,
  signedFilePath,
  signedMediaUrl,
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

  /**
   * A part-request photo or voice note, stored PRIVATELY (security audit
   * 2026-12-07; it used to be a public /uploads file). Returns the stable URL
   * to send in the request (`url`) and a signed link to show it now
   * (`signedUrl`, resolve against the API origin).
   */
  async uploadMedia(user: { id: string }, file: Express.Multer.File | undefined, kind: 'photo' | 'voice') {
    const locale = (await this.prisma.user.findUnique({ where: { id: user.id }, select: { locale: true } }))?.locale ?? 'ar';
    if (!file?.buffer?.length) throw new BadRequestException('No file uploaded');
    if (file.buffer.length > MARKET_MEDIA_MAX_BYTES) {
      throw new BadRequestException({ statusCode: 400, code: 'FILE_TOO_LARGE', message: t(locale, 'market.files.tooLarge') });
    }
    let detected: { ext: string; mime: string } | null = null;
    if (kind === 'voice') {
      detected = detectAudio(file.buffer);
    } else {
      // The extension is read from the bytes, whatever the phone called the file.
      for (const ext of MARKET_IMAGE_EXTS) {
        detected = detectMarketFile(file.buffer, `photo.${ext}`);
        if (detected) break;
      }
    }
    if (!detected || !MARKET_FILE_TYPES[detected.ext]) {
      throw new BadRequestException({ statusCode: 400, code: 'FILE_TYPE', message: t(locale, kind === 'voice' ? 'upload.voiceType' : 'market.files.type') });
    }
    const ref = await this.store(user.id, file.buffer, detected, `${kind === 'voice' ? 'voice' : 'photo'}.${detected.ext}`, locale);
    const name = marketFileName(ref.url)!;
    return { ...ref, signedUrl: signedMediaUrl(ref.url), expiresAt: new Date((Math.floor(Date.now() / 1000) + MARKET_MEDIA_LINK_SECONDS) * 1000), filename: name };
  }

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
    return this.store(user.id, file.buffer, detected, String(file.originalname ?? ''), locale);
  }

  /** Daily cap, private storage, MarketFile row. */
  private async store(uploaderId: string, buffer: Buffer, detected: { ext: string; mime: string }, originalName: string, locale: string): Promise<MarketFileRef> {
    const user = { id: uploaderId };
    const file = { buffer, originalname: originalName };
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
    // Voice notes are request media (voiceNoteUrl), not attachments.
    const byName = new Map(rows.filter((r) => !r.mimeType.startsWith('audio/')).map((r) => [r.filename, r]));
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
   * Request photos / voice notes that are private market files must be this
   * user's own uploads of the right kind (an image, an audio file). Returns
   * the URLs that are not (public legacy URLs are checked elsewhere).
   */
  async foreignPrivateMedia(userId: string, images: string[], voiceNoteUrl: string | null | undefined): Promise<string[]> {
    const items = [
      ...images.map((u) => ({ url: u, kind: 'image' as const })),
      ...(voiceNoteUrl ? [{ url: voiceNoteUrl, kind: 'audio' as const }] : []),
    ]
      .map((x) => ({ ...x, name: marketFileName(x.url) }))
      .filter((x): x is { url: string; kind: 'image' | 'audio'; name: string } => !!x.name);
    if (!items.length) return [];
    const rows = await this.prisma.marketFile.findMany({
      where: { filename: { in: [...new Set(items.map((x) => x.name))] }, uploaderId: userId },
      select: { filename: true, mimeType: true },
    });
    const mime = new Map(rows.map((r) => [r.filename, r.mimeType]));
    return items.filter((x) => !String(mime.get(x.name) ?? '').startsWith(`${x.kind}/`)).map((x) => x.url);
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
        select: { attachments: true, images: true, voiceNoteUrl: true, lines: true },
        orderBy: { createdAt: 'desc' },
        take: 200,
      });
      // Attachments, and (security audit 2026-12-07) private request photos / voice notes.
      const mediaOf = (r: { images: unknown; voiceNoteUrl: string | null; lines: unknown }) => [
        ...(Array.isArray(r.images) ? r.images : []),
        r.voiceNoteUrl,
        ...(Array.isArray(r.lines) ? r.lines.flatMap((l: any) => (Array.isArray(l?.images) ? l.images : [])) : []),
      ];
      if (requests.some((r) => refers(r.attachments) || mediaOf(r).includes(url))) return ok;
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
