import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { CreateBomPatternDto } from "./dto/create-bom-pattern.dto";
import { BomPattern } from "@prisma/client";

@Injectable()
export class BomPatternsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateBomPatternDto): Promise<BomPattern> {
    const { items, ...patternData } = dto;

    const pattern = await this.prisma.bomPattern.create({
      data: {
        name: patternData.name,
        description: patternData.description,
        isActive: patternData.isActive ?? true,
        priority: patternData.priority ?? 0,
        items:
          items && items.length
            ? ({
                // Cast to any to avoid tight coupling with generated Prisma types
                // (schema has been updated to use string formulas and extra JSON fields)
                create: items.map((item) => ({
                  bomCategory: item.bomCategory,
                  label: item.label,
                  productRole: item.productRole,
                  quantityFormula: item.quantityFormula,
                  unit: item.unit,
                  requiredAttributes: item.requiredAttributes ?? {},
                  // Updated: use itemSelectionRules instead of deprecated subcategoryRules
                  itemSelectionRules: (item as any).itemSelectionRules ?? null,
                  attributesFormula: item.attributesFormula ?? null,
                  categoryId: item.categoryId ?? null,
                  sortOrder: item.sortOrder ?? 0,
                })) as any[],
              } as any)
            : undefined,
      },
      include: {
        items: true,
      },
    });

    return pattern;
  }

  async findAll() {
    return this.prisma.bomPattern.findMany({
      orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
      include: {
        items: true,
      },
    });
  }

  async findActive() {
    return this.prisma.bomPattern.findMany({
      where: { isActive: true },
      orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
      // We simply load items; ordering can be handled in application code if needed
      include: {
        items: true,
      },
    });
  }

  async findOne(id: string) {
    const pattern = await this.prisma.bomPattern.findUnique({
      where: { id },
      include: {
        items: true,
      },
    });
    if (!pattern) {
      throw new NotFoundException("BOM pattern not found");
    }
    return pattern;
  }

  async update(id: string, dto: CreateBomPatternDto) {
    const existing = await this.prisma.bomPattern.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException("BOM pattern not found");
    }

    const { items, ...patternData } = dto;

    const updated = await this.prisma.$transaction(async (tx) => {
      const pattern = await tx.bomPattern.update({
        where: { id },
        data: {
          name: patternData.name,
          description: patternData.description,
          isActive: patternData.isActive ?? existing.isActive,
          priority:
            patternData.priority !== undefined
              ? patternData.priority
              : existing.priority,
        },
      });

      if (items !== undefined) {
        await tx.bomPatternItem.deleteMany({
          where: { patternId: id },
        });
        if (items.length) {
          await tx.bomPatternItem.createMany({
            // Cast to any to avoid conflicts with outdated generated Prisma types
            data: items.map((item) => ({
              patternId: id,
              bomCategory: item.bomCategory,
              label: item.label,
              productRole: item.productRole,
              quantityFormula: item.quantityFormula,
              unit: item.unit,
              requiredAttributes: item.requiredAttributes ?? {},
              // Updated: use itemSelectionRules instead of deprecated subcategoryRules
              itemSelectionRules: (item as any).itemSelectionRules ?? null,
              attributesFormula: item.attributesFormula ?? null,
              categoryId: item.categoryId ?? null,
              sortOrder: item.sortOrder ?? 0,
            })) as any[],
          });
        }
      }

      return pattern;
    });

    return this.findOne(updated.id);
  }

  async remove(id: string) {
    const existing = await this.prisma.bomPattern.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException("BOM pattern not found");
    }

    await this.prisma.bomPattern.delete({
      where: { id },
    });

    return { success: true };
  }
}
