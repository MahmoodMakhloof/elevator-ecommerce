import {
  Injectable,
  BadRequestException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ElevatorType, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  CabinMarketPricingService,
  CabinMarketDesignInput,
} from './cabin-market-pricing.service';
import {
  CreateStandardCabinDesignDto,
  UpdateStandardCabinDesignDto,
} from './dto/cabin-standard-catalog.dto';
import { copPlacementProblem, defaultCopPlacement, type CopPlacement } from './cop-placement';
import { designProblem } from './elevator-types';
import { newShareToken, toSharedDesignView } from './cabin-share';
import { firstNonWallFinish, notAWallFinish } from './layout-finishes';
import type { LayoutInput } from './layout-check';

const DESIGN_INCLUDE = {
  selections: { include: { option: { include: { group: true } } } },
  model: true,
} as const;

/**
 * A customer's cabin design against the standard catalog.
 *
 * Designs carry no manufacturer. The customer picks what they want; which factory
 * builds it is decided after the order is funded, by the assignment chain.
 */
@Injectable()
export class CabinDesignsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly marketPricing: CabinMarketPricingService,
  ) {}

  async createDesign(userId: string, dto: CreateStandardCabinDesignDto) {
    const base = await this.applyModelDefaults(dto);
    await this.assertLayoutFinishes(dto.layout);
    const selections = await this.resolveSelections(base.optionIds);
    const copPlacement = this.placeCop(dto.copPlacement, base);

    const elevatorType = (dto.elevatorType ?? base.elevatorType ?? 'PASSENGER') as ElevatorType;
    const problem = designProblem({
      elevatorType,
      widthMm: base.widthMm,
      depthMm: base.depthMm,
      heightMm: base.heightMm,
      doorPlacements: base.doorPlacements,
    });
    if (problem) throw new UnprocessableEntityException(problem);

    const estimatedPrice = await this.estimate({
      widthMm: base.widthMm,
      depthMm: base.depthMm,
      heightMm: base.heightMm,
      doorPlacements: base.doorPlacements,
      optionIds: base.optionIds,
    });

    return this.prisma.cabinDesign.create({
      data: {
        userId,
        modelId: dto.modelId,
        name: designName(dto.name) ?? null,
        elevatorType,
        ratedLoadKg: dto.ratedLoadKg ?? base.ratedLoadKg ?? null,
        widthMm: base.widthMm,
        depthMm: base.depthMm,
        heightMm: base.heightMm,
        doorPlacements: base.doorPlacements as any,
        copPlacement: copPlacement as any,
        layout: (dto.layout ?? undefined) as any,
        estimatedPrice,
        status: 'DRAFT',
        selections: { create: selections },
      },
      include: DESIGN_INCLUDE,
    });
  }

  listMyDesigns(userId: string) {
    return this.prisma.cabinDesign.findMany({
      where: { userId },
      include: DESIGN_INCLUDE,
      orderBy: { updatedAt: 'desc' },
    });
  }

  async getMyDesign(userId: string, id: string) {
    const design = await this.prisma.cabinDesign.findUnique({
      where: { id },
      include: DESIGN_INCLUDE,
    });
    if (!design || design.userId !== userId) {
      throw new NotFoundException('Cabin design not found');
    }
    return design;
  }

  async updateDesign(userId: string, id: string, dto: UpdateStandardCabinDesignDto) {
    const existing = await this.prisma.cabinDesign.findUnique({
      where: { id },
      include: { selections: true },
    });
    if (!existing || existing.userId !== userId) {
      throw new NotFoundException('Cabin design not found');
    }
    if (existing.status !== 'DRAFT') {
      throw new BadRequestException('Only draft designs can be edited');
    }

    await this.assertLayoutFinishes(dto.layout);

    const optionIds =
      dto.optionIds ?? (existing.selections ?? []).map((s: { optionId: string }) => s.optionId);

    // Options are replaced wholesale rather than merged: the configurator always
    // sends the complete selection, and a merge would make deselecting impossible.
    if (dto.optionIds) {
      const selections = await this.resolveSelections(dto.optionIds);
      await this.prisma.cabinDesignSelection.deleteMany({ where: { designId: id } });
      await this.prisma.cabinDesignSelection.createMany({
        data: selections.map((s) => ({ designId: id, ...s })),
      });
    }

    const merged = {
      widthMm: dto.widthMm ?? existing.widthMm,
      depthMm: dto.depthMm ?? existing.depthMm,
      heightMm: dto.heightMm ?? existing.heightMm,
      doorPlacements: (dto.doorPlacements as any) ?? (existing.doorPlacements as any) ?? [],
      optionIds,
    };
    // A geometry edit can leave the stored panel inside a door, so the panel is
    // re-checked whenever the doors or dimensions move, not only when it does.
    const geometryChanged =
      dto.copPlacement || dto.doorPlacements || dto.widthMm || dto.depthMm;

    const mergedType = dto.elevatorType ?? existing.elevatorType;
    const typeChanged = dto.elevatorType && dto.elevatorType !== existing.elevatorType;
    if (geometryChanged || dto.heightMm || typeChanged) {
      const problem = designProblem({
        elevatorType: mergedType,
        widthMm: merged.widthMm,
        depthMm: merged.depthMm,
        heightMm: merged.heightMm,
        doorPlacements: merged.doorPlacements,
      });
      if (problem) throw new UnprocessableEntityException(problem);
    }
    const stored = (existing as any).copPlacement as CopPlacement | null;
    const copPlacement = !geometryChanged
      ? undefined
      : dto.copPlacement
        ? this.placeCop(dto.copPlacement, merged)
        : // Not moved by the customer: keep it if it still fits, else re-seat it.
          stored && !copPlacementProblem(stored, merged.doorPlacements ?? [], merged)
          ? stored
          : this.placeCop(null, merged);

    return this.prisma.cabinDesign.update({
      where: { id },
      data: {
        widthMm: dto.widthMm,
        depthMm: dto.depthMm,
        heightMm: dto.heightMm,
        doorPlacements: dto.doorPlacements ? (dto.doorPlacements as any) : undefined,
        copPlacement: copPlacement === undefined ? undefined : (copPlacement as any),
        // null clears a placed layout back to Montra's default.
        layout: dto.layout === undefined ? undefined : dto.layout === null ? Prisma.DbNull : (dto.layout as any),
        name: designName(dto.name),
        elevatorType: dto.elevatorType,
        ratedLoadKg: dto.ratedLoadKg !== undefined ? dto.ratedLoadKg : undefined,
        estimatedPrice: await this.estimate(merged),
      },
      include: DESIGN_INCLUDE,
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

  /** Share is allowed for any status: submitted designs can still be shared. */
  async share(userId: string, id: string) {
    const design = await this.getMyDesign(userId, id);
    if (design.shareToken) return { token: design.shareToken };
    // Two concurrent shares must hand out the SAME link: only the first write
    // (still-null token) lands, and both return whatever is stored.
    await this.prisma.cabinDesign.updateMany({
      where: { id, userId, shareToken: null },
      data: { shareToken: newShareToken(), sharedAt: new Date() },
    });
    const stored = await this.prisma.cabinDesign.findUnique({
      where: { id },
      select: { shareToken: true },
    });
    // Unshared or deleted in between: there is no link to hand out.
    if (!stored?.shareToken) throw new NotFoundException('Cabin design not found');
    return { token: stored.shareToken };
  }

  async unshare(userId: string, id: string) {
    await this.getMyDesign(userId, id);
    await this.prisma.cabinDesign.update({
      where: { id },
      data: { shareToken: null, sharedAt: null },
    });
    return { message: 'Share link revoked' };
  }

  async getShared(token: string) {
    const design = await this.prisma.cabinDesign.findUnique({
      where: { shareToken: token },
      include: { selections: true },
    });
    if (!design) {
      throw new NotFoundException('This shared design does not exist or was unshared');
    }
    return toSharedDesignView(design);
  }

  /** Turn a stored design into the input the pricing engine takes. */
  toQuoteInput(design: {
    widthMm: number;
    depthMm: number;
    heightMm: number;
    doorPlacements: unknown;
    selections?: { optionId: string }[];
  }): CabinMarketDesignInput {
    return {
      widthMm: design.widthMm,
      depthMm: design.depthMm,
      heightMm: design.heightMm,
      doorPlacements: (design.doorPlacements as any) ?? [],
      optionIds: (design.selections ?? []).map((s) => s.optionId),
    };
  }

  /**
   * Every finish a layout names (feature panel, per-wall, lower band, door,
   * skirting) must be an active wall finish: the factory builds from these ids,
   * so an unknown or wrong-group one is refused when it is saved, not at order.
   */
  async assertLayoutFinishes(layout: unknown) {
    const bad = await firstNonWallFinish(this.prisma, (layout ?? null) as LayoutInput | null);
    if (bad) throw new BadRequestException(notAWallFinish(bad));
  }

  // ───────────────────────── helpers ─────────────────────────

  /**
   * The control panel position to store. One the customer chose must be
   * buildable — a wrong spot means the factory cuts the wall panel in the wrong
   * place. When none was sent (older clients, API callers) it goes beside the
   * first door, which is where almost every cabin has it.
   */
  private placeCop(
    requested: CopPlacement | null | undefined,
    design: { widthMm: number; depthMm: number; doorPlacements: any[] },
  ): CopPlacement | null {
    const doors = design.doorPlacements ?? [];
    if (requested) {
      const problem = copPlacementProblem(requested, doors, design);
      if (problem) throw new BadRequestException(problem);
      return { wall: requested.wall, offsetMm: requested.offsetMm };
    }
    return defaultCopPlacement(doors, design);
  }

  /**
   * Fill the blanks from a standard model. Anything the customer stated explicitly
   * wins — the model is a starting point, not a cage.
   */
  private async applyModelDefaults(dto: CreateStandardCabinDesignDto) {
    if (!dto.modelId) {
      if (!dto.widthMm || !dto.depthMm || !dto.heightMm) {
        throw new BadRequestException(
          'Give the cabin dimensions, or start from a standard model',
        );
      }
      return {
        widthMm: dto.widthMm,
        depthMm: dto.depthMm,
        heightMm: dto.heightMm,
        doorPlacements: dto.doorPlacements ?? [],
        optionIds: dto.optionIds ?? [],
        elevatorType: undefined as ElevatorType | undefined,
        ratedLoadKg: undefined as number | undefined,
      };
    }

    const model = await this.prisma.cabinModel.findFirst({
      where: { id: dto.modelId, isActive: true },
      include: { modelOptions: true },
    });
    if (!model) {
      throw new BadRequestException('Unknown or unavailable cabin model');
    }

    return {
      widthMm: dto.widthMm ?? model.widthMm,
      depthMm: dto.depthMm ?? model.depthMm,
      heightMm: dto.heightMm ?? model.heightMm,
      doorPlacements: dto.doorPlacements ?? ((model.defaultDoorPlacements as any) ?? []),
      optionIds: dto.optionIds ?? model.modelOptions.map((o: { optionId: string }) => o.optionId),
      elevatorType: model.elevatorType ?? undefined,
      ratedLoadKg: model.ratedLoadKg ?? undefined,
    };
  }

  /** Pair every selected option with its group, rejecting anything not in the catalog. */
  private async resolveSelections(optionIds: string[]) {
    const ids = [...new Set(optionIds ?? [])];
    if (!ids.length) return [];

    const options = await this.prisma.cabinOption.findMany({
      where: { id: { in: ids }, isActive: true },
      select: { id: true, groupId: true },
    });

    const known = new Set(options.map((o) => o.id));
    const unknown = ids.filter((id) => !known.has(id));
    if (unknown.length) {
      throw new BadRequestException(`Unknown or unavailable option(s): ${unknown.join(', ')}`);
    }

    return options.map((o) => ({ groupId: o.groupId, optionId: o.id }));
  }

  /**
   * Advisory price for a draft. A half-finished design has no market price yet,
   * so a pricing failure is expected here and must not stop the customer saving
   * their work — the authoritative price is recomputed at submit.
   */
  private async estimate(input: CabinMarketDesignInput): Promise<number> {
    try {
      const quote = await this.marketPricing.quote(input);
      return quote.total;
    } catch {
      return 0;
    }
  }
}

/**
 * A design's free-text name: trimmed, and blank means "no name" (null), so a
 * cleared name field never stores "" (which the UI would show as a name).
 * `undefined` passes through: a PATCH that does not mention the name keeps it.
 */
export function designName(name: string | null | undefined): string | null | undefined {
  if (name === undefined) return undefined;
  if (name === null) return null;
  const trimmed = name.trim();
  return trimmed === '' ? null : trimmed;
}
