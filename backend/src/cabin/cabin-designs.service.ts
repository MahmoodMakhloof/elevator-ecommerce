import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CabinPricingService } from './cabin-pricing.service';
import {
  CreateCabinDesignDto,
  UpdateCabinDesignDto,
  CabinDesignInputDto,
} from './dto/cabin-design.dto';

@Injectable()
export class CabinDesignsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pricingService: CabinPricingService,
  ) {}

  async createDesign(userId: string, dto: CreateCabinDesignDto) {
    const manufacturer = await this.prisma.traderProfile.findFirst({
      where: { id: dto.manufacturerId, isCabinManufacturer: true, isActive: true },
      select: { id: true },
    });
    if (!manufacturer) {
      throw new BadRequestException('Invalid cabin manufacturer');
    }

    const estimatedPrice = await this.estimate(dto.manufacturerId, dto);

    return this.prisma.cabinDesign.create({
      data: {
        userId,
        manufacturerId: dto.manufacturerId,
        widthMm: dto.widthMm,
        depthMm: dto.depthMm,
        heightMm: dto.heightMm,
        wallMaterialId: dto.wallMaterialId,
        ceilingMaterialId: dto.ceilingMaterialId,
        floorOptionId: dto.floorOptionId,
        doorStyleId: dto.doorStyleId,
        doorPlacements: (dto.doorPlacements as any) ?? [],
        estimatedPrice,
        status: 'DRAFT',
      },
    });
  }

  listMyDesigns(userId: string) {
    return this.prisma.cabinDesign.findMany({
      where: { userId },
      include: { manufacturer: { select: { id: true, companyName: true, logo: true } } },
      orderBy: { updatedAt: 'desc' },
    });
  }

  async getMyDesign(userId: string, id: string) {
    const design = await this.prisma.cabinDesign.findUnique({
      where: { id },
      include: { manufacturer: { select: { id: true, companyName: true, logo: true } } },
    });
    if (!design || design.userId !== userId) {
      throw new NotFoundException('Cabin design not found');
    }
    return design;
  }

  async updateDesign(userId: string, id: string, dto: UpdateCabinDesignDto) {
    const existing = await this.prisma.cabinDesign.findUnique({ where: { id } });
    if (!existing || existing.userId !== userId) {
      throw new NotFoundException('Cabin design not found');
    }
    if (existing.status !== 'DRAFT') {
      throw new BadRequestException('Only draft designs can be edited');
    }

    // Merge for re-estimation
    const merged: CabinDesignInputDto = {
      widthMm: dto.widthMm ?? existing.widthMm,
      depthMm: dto.depthMm ?? existing.depthMm,
      heightMm: dto.heightMm ?? existing.heightMm,
      wallMaterialId: dto.wallMaterialId ?? existing.wallMaterialId ?? undefined,
      ceilingMaterialId: dto.ceilingMaterialId ?? existing.ceilingMaterialId ?? undefined,
      floorOptionId: dto.floorOptionId ?? existing.floorOptionId ?? undefined,
      doorStyleId: dto.doorStyleId ?? existing.doorStyleId ?? undefined,
      doorPlacements: (dto.doorPlacements as any) ?? (existing.doorPlacements as any) ?? [],
    };
    const estimatedPrice = await this.estimate(existing.manufacturerId, merged);

    return this.prisma.cabinDesign.update({
      where: { id },
      data: {
        widthMm: dto.widthMm,
        depthMm: dto.depthMm,
        heightMm: dto.heightMm,
        wallMaterialId: dto.wallMaterialId,
        ceilingMaterialId: dto.ceilingMaterialId,
        floorOptionId: dto.floorOptionId,
        doorStyleId: dto.doorStyleId,
        doorPlacements: dto.doorPlacements ? (dto.doorPlacements as any) : undefined,
        estimatedPrice,
      },
    });
  }

  async deleteDesign(userId: string, id: string) {
    const existing = await this.prisma.cabinDesign.findUnique({ where: { id } });
    if (!existing || existing.userId !== userId) {
      throw new NotFoundException('Cabin design not found');
    }
    if (existing.status !== 'DRAFT') {
      throw new BadRequestException('Only draft designs can be deleted');
    }
    await this.prisma.cabinDesign.delete({ where: { id } });
    return { message: 'Design deleted' };
  }

  /** Best-effort estimate for a DRAFT (selections may be incomplete → returns 0). */
  private async estimate(manufacturerId: string, design: CabinDesignInputDto): Promise<number> {
    try {
      const quote = await this.pricingService.quote(manufacturerId, design);
      return quote.total;
    } catch {
      return 0;
    }
  }
}
