import {
  Injectable,
  BadRequestException,
  ConflictException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { designProblem, profileFor } from './elevator-types';
import { PrismaService } from '../prisma/prisma.service';
import { toNumber } from '../common/money.util';
import {
  CreateCabinOptionGroupDto,
  UpdateCabinOptionGroupDto,
  CreateCabinOptionDto,
  UpdateCabinOptionDto,
  CreateCabinModelDto,
  UpdateCabinModelDto,
  CreateModelFromSharedDto,
  SaveOptionPricesDto,
} from './dto/cabin-standard-catalog.dto';

/**
 * The admin-owned standard catalog, and the price book each manufacturer keeps
 * against it.
 *
 * Manufacturers never invent options here — they only attach prices to options an
 * admin defined. That is what makes two manufacturers' quotes comparable, and
 * therefore what makes scoring and the fallback chain possible at all.
 */
@Injectable()
export class CabinStandardCatalogService {
  constructor(private readonly prisma: PrismaService) {}

  // ───────────────────────── public reads ─────────────────────────

  /** The catalog a customer designs against: active groups, active options only. */
  async getPublicCatalog() {
    const groups = await this.prisma.cabinOptionGroup.findMany({
      where: { isActive: true, options: { some: { isActive: true } } },
      include: {
        options: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } },
      },
      orderBy: { sortOrder: 'asc' },
    });
    return { groups };
  }

  async listPublicModels(filter: { type?: string; style?: string } = {}) {
    const types = ['PASSENGER', 'BED', 'FREIGHT', 'HOME'];
    return this.prisma.cabinModel.findMany({
      where: {
        isActive: true,
        ...(filter.type && types.includes(filter.type) ? { elevatorType: filter.type as any } : {}),
        ...(filter.style ? { styleCode: filter.style } : {}),
      },
      include: { modelOptions: { include: { option: true } } },
      orderBy: [{ isFeatured: 'desc' }, { sortOrder: 'asc' }],
    });
  }

  async getPublicModel(id: string) {
    const model = await this.prisma.cabinModel.findFirst({
      where: { id, isActive: true },
      include: { modelOptions: { include: { option: true } } },
    });
    if (!model) throw new NotFoundException('Cabin model not found');
    return model;
  }

  // ───────────────────────── admin: option groups ─────────────────────────

  listGroups() {
    return this.prisma.cabinOptionGroup.findMany({
      // The count of factories offering each option lets the admin spot finishes
      // no one prices yet (a customer who picks one could not get a quote).
      include: {
        options: {
          orderBy: { sortOrder: 'asc' },
          include: { _count: { select: { manufacturerPrices: { where: { isOffered: true } } } } },
        },
      },
      orderBy: { sortOrder: 'asc' },
    });
  }

  createGroup(dto: CreateCabinOptionGroupDto) {
    return this.prisma.cabinOptionGroup.create({ data: dto });
  }

  /**
   * The pricing basis is the unit of every price already entered against the
   * group. Changing it from "per m² of wall" to "flat" would silently turn a
   * 1,850 EGP/m² rate into a 1,850 EGP one-off, so it is refused while any price
   * exists rather than quietly repricing the market.
   */
  async updateGroup(id: string, dto: UpdateCabinOptionGroupDto) {
    const group = await this.prisma.cabinOptionGroup.findUnique({ where: { id } });
    if (!group) throw new NotFoundException('Option group not found');

    if (dto.pricingBasis && dto.pricingBasis !== group.pricingBasis) {
      const priced = await this.prisma.cabinManufacturerOptionPrice.count({
        where: { option: { groupId: id } },
      });
      if (priced > 0) {
        throw new BadRequestException(
          `Cannot change the pricing basis of "${group.name}": ${priced} manufacturer ` +
            `price(s) are entered in the current unit and would change meaning. ` +
            `Create a new group instead, or clear those prices first.`,
        );
      }
    }

    return this.prisma.cabinOptionGroup.update({ where: { id }, data: dto });
  }

  async deleteGroup(id: string) {
    const options = await this.prisma.cabinOption.count({ where: { groupId: id } });
    if (options > 0) {
      throw new BadRequestException(
        `"${id}" still has ${options} option(s). Delete them first, or deactivate the group.`,
      );
    }
    return this.prisma.cabinOptionGroup.delete({ where: { id } });
  }

  // ───────────────────────── admin: options ─────────────────────────

  createOption(dto: CreateCabinOptionDto) {
    const { specs, ...rest } = dto;
    return this.prisma.cabinOption.create({
      data: { ...rest, specs: (specs ?? undefined) as any },
    });
  }

  async updateOption(id: string, dto: UpdateCabinOptionDto) {
    const option = await this.prisma.cabinOption.findUnique({ where: { id } });
    if (!option) throw new NotFoundException('Option not found');

    const { specs, ...rest } = dto;
    return this.prisma.cabinOption.update({
      where: { id },
      data: { ...rest, ...(specs !== undefined ? { specs: specs as any } : {}) },
    });
  }

  /**
   * Deleting cascades into design selections and model defaults, which would
   * silently mutate saved work. Anything still referencing the option blocks the
   * delete and the admin is pointed at deactivation, which preserves history.
   */
  async deleteOption(id: string) {
    const [inModels, inDesigns] = await Promise.all([
      this.prisma.cabinModelOption.count({ where: { optionId: id } }),
      this.prisma.cabinDesignSelection.count({ where: { optionId: id } }),
    ]);

    if (inModels > 0 || inDesigns > 0) {
      const used = [
        inModels > 0 ? `${inModels} standard model(s)` : null,
        inDesigns > 0 ? `${inDesigns} saved design(s)` : null,
      ]
        .filter(Boolean)
        .join(' and ');
      throw new BadRequestException(
        `This option is still used by ${used}. Deactivate it instead — it will disappear ` +
          `from the configurator while existing work keeps working.`,
      );
    }

    return this.prisma.cabinOption.delete({ where: { id } });
  }

  // ───────────────────────── admin: standard models ─────────────────────────

  listModels() {
    return this.prisma.cabinModel.findMany({
      include: { modelOptions: { include: { option: true } } },
      orderBy: { sortOrder: 'asc' },
    });
  }

  async createModel(dto: CreateCabinModelDto) {
    const { optionIds = [], images, defaultDoorPlacements, ...rest } = dto;
    return this.prisma.cabinModel.create({
      data: {
        ...rest,
        images: (images ?? undefined) as any,
        defaultDoorPlacements: defaultDoorPlacements as any,
        modelOptions: { create: optionIds.map((optionId) => ({ optionId })) },
      },
      include: { modelOptions: true },
    });
  }

  async updateModel(id: string, dto: UpdateCabinModelDto) {
    const model = await this.prisma.cabinModel.findUnique({ where: { id } });
    if (!model) throw new NotFoundException('Cabin model not found');

    const { optionIds, images, defaultDoorPlacements, ...rest } = dto;
    return this.prisma.$transaction(async (tx) => {
      if (optionIds) {
        // Replace wholesale: the UI always sends the full default set.
        await tx.cabinModelOption.deleteMany({ where: { modelId: id } });
        await tx.cabinModelOption.createMany({
          data: optionIds.map((optionId) => ({ modelId: id, optionId })),
        });
      }
      return tx.cabinModel.update({
        where: { id },
        data: {
          ...rest,
          ...(images !== undefined ? { images: images as any } : {}),
          ...(defaultDoorPlacements !== undefined
            ? { defaultDoorPlacements: defaultDoorPlacements as any }
            : {}),
        },
        include: { modelOptions: { include: { option: true } } },
      });
    });
  }

  /**
   * A reference design copied from a shared studio design. Nothing about who
   * drew it is copied — only the cabin: type, size, doors, control panel, load
   * and finishes. Validated against its lift type like any quote.
   */
  async createModelFromShared(token: string, dto: CreateModelFromSharedDto) {
    if (!/^[A-Za-z0-9_-]{22}$/.test(token)) throw new NotFoundException('Shared design not found');
    const design = await this.prisma.cabinDesign.findUnique({
      where: { shareToken: token },
      include: { selections: true },
    });
    if (!design) throw new NotFoundException('Shared design not found');
    const doors = (design.doorPlacements as any[]) ?? [];
    const problem = designProblem({
      elevatorType: design.elevatorType,
      widthMm: design.widthMm,
      depthMm: design.depthMm,
      heightMm: design.heightMm,
      doorPlacements: doors,
    });
    if (problem) throw new UnprocessableEntityException(problem);
    if (await this.prisma.cabinModel.findUnique({ where: { code: dto.code } })) {
      throw new ConflictException(`A reference design with code ${dto.code} already exists`);
    }
    const load = design.ratedLoadKg ?? profileFor(design.elevatorType).defaults.ratedLoadKg;
    const optionIds = [...new Set(design.selections.map((s) => s.optionId))];
    const maxSort = (await this.prisma.cabinModel.aggregate({ _max: { sortOrder: true } }))._max.sortOrder ?? 0;
    return this.prisma.cabinModel.create({
      data: {
        code: dto.code,
        name: dto.name,
        nameAr: dto.nameAr ?? null,
        styleCode: dto.styleCode ?? null,
        isFeatured: dto.isFeatured ?? false,
        isActive: true,
        sortOrder: maxSort + 1,
        elevatorType: design.elevatorType,
        widthMm: design.widthMm,
        depthMm: design.depthMm,
        heightMm: design.heightMm,
        defaultDoorPlacements: doors.map(({ wall, offsetMm, widthMm, heightMm, opening }) => ({
          wall,
          offsetMm,
          widthMm,
          ...(heightMm != null && { heightMm }),
          ...(opening && { opening }),
        })) as any,
        ratedLoadKg: load,
        capacityKg: load,
        personCount: Math.floor(load / 75),
        modelOptions: { create: optionIds.map((optionId) => ({ optionId })) },
      },
      include: { modelOptions: true },
    });
  }

  deleteModel(id: string) {
    return this.prisma.cabinModel.delete({ where: { id } });
  }

  // ───────────────────────── manufacturer: price book ─────────────────────────

  /**
   * Every standard option, with this manufacturer's price merged in. Options they
   * have not priced come back explicitly as `price: null, isOffered: false` rather
   * than being omitted — a silently missing option is exactly the gap that loses
   * them orders without them ever seeing why.
   */
  async getPriceBook(manufacturerId: string) {
    const [groups, prices] = await Promise.all([
      this.prisma.cabinOptionGroup.findMany({
        where: { isActive: true },
        include: { options: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } } },
        orderBy: { sortOrder: 'asc' },
      }),
      this.prisma.cabinManufacturerOptionPrice.findMany({ where: { manufacturerId } }),
    ]);

    const byOption = new Map(prices.map((p) => [p.optionId, p]));

    return {
      groups: groups.map((group) => {
        const options = group.options.map((option) => {
          const priced = byOption.get(option.id);
          return {
            optionId: option.id,
            name: option.name,
            nameAr: option.nameAr,
            image: option.image,
            specs: option.specs,
            price: priced ? toNumber(priced.price) : null,
            isOffered: priced ? priced.isOffered : false,
            leadTimeDaysDelta: priced?.leadTimeDaysDelta ?? 0,
          };
        });

        return {
          groupId: group.id,
          code: group.code,
          name: group.name,
          nameAr: group.nameAr,
          pricingBasis: group.pricingBasis,
          selectionMode: group.selectionMode,
          isRequired: group.isRequired,
          options,
          // A price of 0 is not a price: saveMyPrices() refuses an offered
          // option at 0, and the chain skips it. Counting it as priced made the
          // factory dashboard claim "100% priced" while the price book (which
          // requires > 0) showed a gap on the very option costing them offers.
          pricedCount: options.filter((o) => o.isOffered && o.price !== null && o.price > 0).length,
          totalCount: options.length,
        };
      }),
    };
  }

  /** Save a batch of prices. The UI edits a whole group at a time. */
  async savePrices(manufacturerId: string, dto: SaveOptionPricesDto) {
    const rows = dto.prices ?? [];
    if (!rows.length) return { saved: 0 };

    const negative = rows.find((r) => r.price < 0);
    if (negative) {
      throw new BadRequestException('A price cannot be negative');
    }
    // An offered option priced at 0 is almost always a blank field saved by
    // mistake — and it would make this factory win every comparison for free.
    const unpriced = rows.find((r) => (r.isOffered ?? true) && !(r.price > 0));
    if (unpriced) {
      throw new BadRequestException(
        'Every option you offer needs a price above 0 — turn the option off instead of leaving it blank',
      );
    }

    const optionIds = rows.map((r) => r.optionId);
    const valid = await this.prisma.cabinOption.findMany({
      where: { id: { in: optionIds }, isActive: true },
      select: { id: true },
    });
    const known = new Set(valid.map((o) => o.id));
    const unknown = [...new Set(optionIds)].filter((id) => !known.has(id));
    if (unknown.length) {
      throw new BadRequestException(`Unknown or inactive option(s): ${unknown.join(', ')}`);
    }

    for (const row of rows) {
      const data = {
        price: row.price,
        isOffered: row.isOffered ?? true,
        leadTimeDaysDelta: row.leadTimeDaysDelta ?? 0,
      };
      await this.prisma.cabinManufacturerOptionPrice.upsert({
        where: { manufacturerId_optionId: { manufacturerId, optionId: row.optionId } },
        create: { manufacturerId, optionId: row.optionId, ...data },
        update: data,
      });
    }

    return { saved: rows.length };
  }
}
