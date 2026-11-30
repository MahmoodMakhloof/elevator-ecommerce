import { BadRequestException, HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import {
  TENDER_FILE_MAX_BYTES,
  TENDER_UPLOAD_DAILY_BYTES,
  detectTenderFile,
  mayReadTenderFile,
  tenderFilenameFromUrl,
  TenderStatus,
} from './tender-policy';
import { FILE_LINK_SECONDS, apiBase, signFileLink, tenderError, tenderFileUrl, verifyFileLink } from './tenders.util';

export interface TenderAttachment {
  id: string;
  url: string;
  name: string;
  size: number;
  mime: string;
}

type Tx = Prisma.TransactionClient | PrismaService;

/**
 * Tender and bid files: any common office/drawing/image format, stored
 * PRIVATELY (storage key tenders/<file>) and only handed out through a short
 * signed link after an access check (tender-policy mayReadTenderFile):
 * tender files → owner, paid entrants, admins; bid files → the bidder, and the
 * owner/admins once bids are revealed.
 */
@Injectable()
export class TenderFilesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  static view(f: { id: string; filename: string; originalName: string; sizeBytes: number; mimeType: string }): TenderAttachment {
    return { id: f.id, url: tenderFileUrl(f.filename), name: f.originalName, size: f.sizeBytes, mime: f.mimeType };
  }

  /** POST /tender-files (multipart) — also used server-side (BOM tool export) through storeBuffer. */
  async upload(user: { id: string }, file: { buffer?: Buffer; originalname?: string; size?: number } | undefined): Promise<TenderAttachment> {
    if (!file?.buffer?.length) throw new BadRequestException('No file uploaded');
    return this.storeBuffer(user.id, file.buffer, file.originalname || 'file');
  }

  async storeBuffer(userId: string, buffer: Buffer, originalName: string): Promise<TenderAttachment> {
    if (buffer.length > TENDER_FILE_MAX_BYTES) {
      throw tenderError(HttpStatus.PAYLOAD_TOO_LARGE, 'TENDER_FILE_TOO_LARGE', `File too large (max ${TENDER_FILE_MAX_BYTES / 1024 / 1024} MB)`);
    }
    const name = sanitizeName(originalName);
    const detected = detectTenderFile(name, buffer.subarray(0, 1024));
    if (!detected) {
      throw tenderError(HttpStatus.BAD_REQUEST, 'TENDER_FILE_TYPE', 'Unsupported file. Allowed: PDF, Excel (xlsx/xls/csv), Word (docx/doc), DWG/DXF, ZIP, images.');
    }
    const since = new Date(Date.now() - 86_400_000);
    const { _sum } = await this.prisma.tenderFile.aggregate({ where: { uploaderId: userId, createdAt: { gte: since } }, _sum: { sizeBytes: true } });
    if ((_sum.sizeBytes ?? 0) + buffer.length > TENDER_UPLOAD_DAILY_BYTES) {
      throw tenderError(HttpStatus.TOO_MANY_REQUESTS, 'TENDER_UPLOAD_QUOTA', 'Daily upload limit reached. Try again tomorrow.');
    }
    const filename = `${Date.now()}-${randomBytes(8).toString('hex')}.${detected.ext}`;
    const key = `tenders/${filename}`;
    await this.storage.put(key, buffer, detected.mime, 'private');
    try {
      const row = await this.prisma.tenderFile.create({
        data: { filename, originalName: name, mimeType: detected.mime, sizeBytes: buffer.length, uploaderId: userId },
      });
      return TenderFilesService.view(row);
    } catch (err) {
      await this.storage.delete(key, 'private').catch(() => undefined);
      throw err;
    }
  }

  /**
   * Files the caller may attach: their own uploads, not attached elsewhere
   * (or already on this same tender/bid). Throws on anything else.
   */
  async resolveOwn(
    tx: Tx,
    userId: string,
    attachments: Array<{ url: string }> | undefined,
    target: { tenderId?: string; bidId?: string },
  ): Promise<string[]> {
    if (!attachments?.length) return [];
    const names = [...new Set(attachments.map((a) => tenderFilenameFromUrl(a.url)))];
    if (names.some((n) => !n)) throw tenderError(HttpStatus.BAD_REQUEST, 'TENDER_FILE_INVALID', 'Attachments must be uploaded through /tender-files');
    const rows = await tx.tenderFile.findMany({ where: { filename: { in: names as string[] } } });
    for (const n of names) {
      const r = rows.find((x) => x.filename === n);
      const free = r && r.uploaderId === userId && (
        (!r.tenderId && !r.bidId) ||
        (target.tenderId && r.tenderId === target.tenderId && !r.bidId) ||
        (target.bidId && r.bidId === target.bidId)
      );
      if (!free) throw tenderError(HttpStatus.BAD_REQUEST, 'TENDER_FILE_INVALID', 'An attachment is not available');
    }
    return rows.map((r) => r.id);
  }

  /** Sets exactly `fileIds` on the tender (or bid); files dropped from the list are detached (kept for the uploader). */
  async setFiles(tx: Tx, target: { tenderId: string } | { bidId: string }, fileIds: string[]) {
    if ('bidId' in target) {
      await tx.tenderFile.updateMany({ where: { bidId: target.bidId, id: { notIn: fileIds } }, data: { bidId: null } });
      if (fileIds.length) await tx.tenderFile.updateMany({ where: { id: { in: fileIds } }, data: { bidId: target.bidId } });
    } else {
      await tx.tenderFile.updateMany({ where: { tenderId: target.tenderId, bidId: null, id: { notIn: fileIds } }, data: { tenderId: null } });
      if (fileIds.length) await tx.tenderFile.updateMany({ where: { id: { in: fileIds } }, data: { tenderId: target.tenderId } });
    }
  }

  /** POST /tender-files/:filename/link → a 5-minute link that works without a bearer header. */
  async link(viewer: { id: string; role?: string }, filename: string) {
    const file = await this.prisma.tenderFile.findUnique({ where: { filename } });
    if (!file || !(await this.mayRead(viewer, file))) throw new NotFoundException('File not found');
    const exp = Math.floor(Date.now() / 1000) + FILE_LINK_SECONDS;
    const sig = signFileLink(filename, viewer.id, exp);
    return {
      url: `${apiBase()}/tender-files/dl/${filename}?u=${encodeURIComponent(viewer.id)}&exp=${exp}&sig=${sig}`,
      name: file.originalName,
      mime: file.mimeType,
      expiresInSeconds: FILE_LINK_SECONDS,
    };
  }

  /** GET /tender-files/dl/:filename — checks the signature, then streams (local) or redirects (S3, presigned). */
  async resolveDownload(filename: string, q: { u?: string; exp?: string; sig?: string }) {
    if (!q.u || !verifyFileLink(filename, q.u, Number(q.exp), String(q.sig ?? ''))) throw new NotFoundException('Link expired');
    const file = await this.prisma.tenderFile.findUnique({ where: { filename } });
    if (!file) throw new NotFoundException('File not found');
    return { key: `tenders/${filename}`, file, private: await this.storage.privateFile(`tenders/${filename}`, file.mimeType) };
  }

  /** Uploads never attached to a tender or bid (abandoned forms, BOM-tool prefills) go after 7 days. */
  async sweepOrphans(now = new Date(), olderThanDays = 7) {
    const rows = await this.prisma.tenderFile.findMany({
      where: { tenderId: null, bidId: null, createdAt: { lt: new Date(now.getTime() - olderThanDays * 86_400_000) } },
      select: { id: true, filename: true },
      take: 100,
    });
    for (const r of rows) {
      // Row first, conditionally: a file attached meanwhile is kept.
      const { count } = await this.prisma.tenderFile.deleteMany({ where: { id: r.id, tenderId: null, bidId: null } });
      if (count) await this.storage.delete(`tenders/${r.filename}`, 'private').catch(() => undefined);
    }
    return rows.length;
  }

  async existsPrivate(key: string) {
    return this.storage.exists(key, 'private');
  }

  async mayRead(
    viewer: { id: string; role?: string },
    file: { uploaderId: string; tenderId: string | null; bidId: string | null },
  ): Promise<boolean> {
    const isAdmin = viewer.role === 'ADMIN';
    let tenderId = file.tenderId;
    let bidOwnerId: string | null = null;
    if (file.bidId) {
      const bid = await this.prisma.tenderBid.findUnique({
        where: { id: file.bidId },
        select: { tenderId: true, participant: { select: { userId: true } } },
      });
      if (!bid) return false;
      tenderId = bid.tenderId;
      bidOwnerId = bid.participant.userId;
    }
    const tender = tenderId
      ? await this.prisma.tender.findUnique({ where: { id: tenderId }, select: { customerId: true, status: true } })
      : null;
    const joined = tenderId && !file.bidId
      ? (await this.prisma.tenderParticipant.count({ where: { tenderId, userId: viewer.id, status: 'JOINED' } })) > 0
      : false;
    return mayReadTenderFile({
      viewerId: viewer.id,
      isAdmin,
      file,
      tender: tender ? { customerId: tender.customerId, status: tender.status as TenderStatus } : null,
      viewerJoined: joined,
      bidOwnerId,
    });
  }
}

export function sanitizeName(name: string): string {
  const base = String(name || 'file').split(/[\\/]/).pop() || 'file';
  // eslint-disable-next-line no-control-regex
  return base.replace(/[\x00-\x1f<>:"|?*]/g, '_').slice(-200) || 'file';
}
