import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { readRegistryNumber } from '../settings/settings-reader';
import { ATTRIBUTION_WINDOW_KEY } from './attribution.service';
import { isQrCode, newQrCode, qrUrl } from './qr-code';
import { CreateQrDto, UpdateQrDto } from './dto/qr.dto';

export function siteUrl(): string {
  return (process.env.FRONTEND_CLIENT_URL?.trim() || 'https://montralift.com').replace(/\/+$/, '');
}

@Injectable()
export class GrowthQrService {
  constructor(private readonly prisma: PrismaService) {}

  async create(adminId: string, dto: CreateQrDto) {
    if (dto.kind === 'SHOP') {
      if (!dto.traderId) throw new BadRequestException('traderId (trader profile id) is required for a shop QR');
      const t = await this.prisma.traderProfile.findUnique({ where: { id: dto.traderId }, select: { id: true } });
      if (!t) throw new BadRequestException('Trader not found');
    }
    const label = dto.label.trim().slice(0, 120);
    const campaign = dto.kind === 'CAMPAIGN' ? (dto.campaign?.trim().slice(0, 80) || null) : null;
    for (let i = 0; i < 6; i++) {
      try {
        const row = await this.prisma.growthQrCode.create({
          data: {
            kind: dto.kind,
            code: newQrCode(),
            label,
            traderId: dto.kind === 'SHOP' ? dto.traderId! : null,
            campaign,
            countryCode: (dto.countryCode || 'EG').toUpperCase().slice(0, 2),
            createdById: adminId,
          },
        });
        return { ...row, url: qrUrl(siteUrl(), row.code), requests: 0, signups: 0 };
      } catch (err) {
        if ((err as { code?: string })?.code !== 'P2002') throw err; // code collision: draw again
      }
    }
    throw new BadRequestException('Could not allocate a unique code');
  }

  async list() {
    const rows = await this.prisma.growthQrCode.findMany({ orderBy: { createdAt: 'desc' }, take: 500 });
    const codes = rows.map((r) => r.code);
    const [reqs, users] = codes.length
      ? await Promise.all([
          this.prisma.partRequestAttribution.groupBy({ by: ['qrCode'], where: { qrCode: { in: codes } }, _count: { _all: true } }),
          this.prisma.userAttribution.groupBy({ by: ['qrCode'], where: { qrCode: { in: codes } }, _count: { _all: true } }),
        ])
      : [[], []];
    const rq = new Map(reqs.map((g) => [g.qrCode, g._count._all]));
    const us = new Map(users.map((g) => [g.qrCode, g._count._all]));
    const base = siteUrl();
    return rows.map((r) => ({ ...r, url: qrUrl(base, r.code), requests: rq.get(r.code) ?? 0, signups: us.get(r.code) ?? 0 }));
  }

  async update(id: string, dto: UpdateQrDto) {
    const exists = await this.prisma.growthQrCode.findUnique({ where: { id }, select: { id: true } });
    if (!exists) throw new NotFoundException('QR code not found');
    return this.prisma.growthQrCode.update({
      where: { id },
      data: {
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        ...(dto.label !== undefined ? { label: dto.label.trim().slice(0, 120) } : {}),
      },
    });
  }

  /** A scan: counts it and tells the landing what the code is. Inactive/unknown → 404. */
  async scan(code: string) {
    if (!isQrCode(code)) throw new NotFoundException('QR code not found');
    const qr = await this.prisma.growthQrCode.findUnique({ where: { code } });
    if (!qr || !qr.isActive) throw new NotFoundException('QR code not found');
    await this.prisma.growthQrCode
      .update({ where: { id: qr.id }, data: { scans: { increment: 1 }, lastScanAt: new Date() } })
      .catch(() => undefined);
    return {
      code: qr.code,
      kind: qr.kind,
      campaign: qr.campaign,
      countryCode: qr.countryCode,
      windowDays: await readRegistryNumber(this.prisma as any, ATTRIBUTION_WINDOW_KEY),
    };
  }
}
