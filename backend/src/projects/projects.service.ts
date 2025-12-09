import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import {
  CreateProjectDto,
  CreateProjectSpecificationDto,
} from "./dto/create-project.dto";
import { UpdateProjectDto } from "./dto/update-project.dto";
import {
  ProjectStatus,
  BOMCategory,
  BOMUnit,
  Project,
  ProjectSpecification,
} from "@prisma/client";

@Injectable()
export class ProjectsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(installerId: string, dto: CreateProjectDto) {
    // Ensure user exists and is active customer (installer)
    const user = await this.prisma.user.findUnique({
      where: { id: installerId },
    });
    if (!user || !user.isActive) {
      throw new ForbiddenException("User is not allowed to create projects");
    }

    const { spec, ...projectData } = dto;

    const project = await this.prisma.project.create({
      data: {
        ...projectData,
        installerId,
        status: ProjectStatus.DRAFT,
      },
    });

    // For v1 we create a single shared specification (elevatorIndex = 0)
    const specRecord = await this.createSpecification(project.id, 0, spec);

    // Generate BOM items based on spec + project + selected pattern
    await this.generateBomForProject(project, specRecord);

    return this.findOne(project.id, installerId);
  }

  async findAll(installerId: string) {
    return this.prisma.project.findMany({
      where: { installerId },
      orderBy: { createdAt: "desc" },
    });
  }

  async findOne(id: string, installerId: string) {
    const project = await this.prisma.project.findFirst({
      where: { id, installerId },
      include: {
        specifications: true,
        bomItems: true,
        offers: {
          orderBy: { rank: "asc" },
          include: {
            supplier: true,
            items: {
              include: {
                bomItem: true,
              },
            },
          },
        },
      },
    });

    if (!project) {
      throw new NotFoundException("Project not found");
    }

    return project;
  }

  async update(id: string, installerId: string, dto: UpdateProjectDto) {
    // Ensure project belongs to installer
    const existing = await this.prisma.project.findFirst({
      where: { id, installerId },
    });
    if (!existing) {
      throw new NotFoundException("Project not found");
    }

    const { spec, ...projectData } = dto as any;

    const project = await this.prisma.project.update({
      where: { id },
      data: {
        ...projectData,
      },
    });

    if (spec) {
      // For v1 we update the first specification
      const existingSpec = await this.prisma.projectSpecification.findFirst({
        where: { projectId: id },
        orderBy: { elevatorIndex: "asc" },
      });

      if (existingSpec) {
        const updatedSpec = await this.prisma.projectSpecification.update({
          where: { id: existingSpec.id },
          data: {
            capacityKg: spec.capacityKg,
            speedMps: spec.speedMps,
            stops: spec.stops,
            doorType: spec.doorType,
            doorOriginPreference: spec.doorOriginPreference,
            machineType: spec.machineType,
            machineOriginPreference: spec.machineOriginPreference,
            controlType: spec.controlType,
            features: spec.features ?? [],
            cabinType: spec.cabinType,
            notes: spec.notes,
          },
        });

        // Regenerate BOM when spec changes
        await this.prisma.billOfMaterialItem.deleteMany({
          where: { projectId: id },
        });
        await this.generateBomForProject(project, updatedSpec);
      }
    }

    return this.findOne(id, installerId);
  }

  async remove(id: string, installerId: string) {
    const existing = await this.prisma.project.findFirst({
      where: { id, installerId },
    });
    if (!existing) {
      throw new NotFoundException("Project not found");
    }

    await this.prisma.project.delete({
      where: { id },
    });

    return { success: true };
  }

  private async createSpecification(
    projectId: string,
    elevatorIndex: number,
    spec: CreateProjectSpecificationDto
  ) {
    return this.prisma.projectSpecification.create({
      data: {
        projectId,
        elevatorIndex,
        capacityKg: spec.capacityKg,
        speedMps: spec.speedMps,
        stops: spec.stops,
        doorType: spec.doorType as any,
        doorOriginPreference: spec.doorOriginPreference as any,
        machineType: spec.machineType as any,
        machineOriginPreference: spec.machineOriginPreference as any,
        controlType: spec.controlType as any,
        features: spec.features ?? [],
        cabinType: spec.cabinType as any,
        notes: spec.notes,
      },
    });
  }

  /**
   * Dynamic BOM generation using BOM patterns:
   * - Uses selected pattern on project (patternId) if present
   * - Otherwise falls back to highest-priority active pattern
   * - Each pattern item provides:
   *   - bomCategory
   *   - productRole / label
   *   - quantityFormula (string)
   *   - unit
   *   - requiredAttributes (static)
   *   - subcategoryRules (JSON rules)
   *   - attributesFormula (JSON formulas)
   */
  private async generateBomForProject(
    project: Project,
    spec: ProjectSpecification
  ) {
    // Load pattern: prefer explicit pattern on project, otherwise best active
    // Casts to any here decouple us from the generated Prisma client typings,
    // which may lag behind the schema changes while still allowing runtime correctness.
    const pattern =
      (project.patternId &&
        ((await this.prisma.bomPattern.findUnique({
          where: { id: project.patternId },
          include: { items: true },
        })) as any)) ||
      ((await this.prisma.bomPattern.findFirst({
        where: { isActive: true },
        orderBy: { priority: "desc" },
        include: { items: true },
      })) as any);

    if (!pattern || !pattern.items || pattern.items.length === 0) {
      // No pattern configured – nothing to generate
      return;
    }

    const context = this.buildFormulaContext(project, spec);
    const bomItems: {
      projectId: string;
      specId: string;
      category: BOMCategory;
      productRole: string;
      quantity: number;
      unit: BOMUnit;
      requiredAttributes?: Record<string, any>;
      itemId?: string;
    }[] = [];

    for (const item of pattern.items) {
      // 1) Quantity from custom formula
      const quantity = this.evaluateQuantityFormula(
        item.quantityFormula,
        context
      );
      if (!quantity || quantity <= 0) {
        continue;
      }

      // 2) Dynamic item selection based on conditional rules
      const selectedItemId = this.resolveItemFromRules(
        item.itemSelectionRules as any,
        context
      );

      // 3) Dynamic attributes from formulas
      const dynamicAttributes = this.evaluateAttributesFormula(
        item.attributesFormula as any,
        context
      );

      const baseAttributes =
        (item.requiredAttributes as Record<string, any>) || {};

      const requiredAttributes: Record<string, any> = {
        ...baseAttributes,
        ...dynamicAttributes,
      };

      bomItems.push({
        projectId: project.id,
        specId: spec.id,
        category: item.bomCategory,
        productRole: item.label || item.productRole,
        quantity,
        unit: item.unit,
        requiredAttributes,
        itemId: selectedItemId,
      });
    }

    if (!bomItems.length) return;

    await this.prisma.billOfMaterialItem.createMany({
      data: bomItems,
    });
  }

  /**
   * Build context object exposed to formulas.
   * Admins can use keys like:
   * - stops
   * - elevatorsCount
   * - buildingsCount
   * - floorsPerBuilding
   * - capacityKg
   * - speedMps
   * - doorType, doorOriginPreference
   * - machineType, machineOriginPreference
   * - controlType
   */
  private buildFormulaContext(project: Project, spec: ProjectSpecification) {
    return {
      // Project-level
      buildingsCount: project.buildingsCount,
      floorsPerBuilding: project.floorsPerBuilding,
      elevatorsCount: project.elevatorsCount,

      // Spec-level
      stops: spec.stops,
      capacityKg: spec.capacityKg,
      speedMps: spec.speedMps,
      doorType: spec.doorType,
      doorOriginPreference: spec.doorOriginPreference,
      machineType: spec.machineType,
      machineOriginPreference: spec.machineOriginPreference,
      controlType: spec.controlType,
      cabinType: spec.cabinType,

      // Full objects if needed
      project,
      spec,

      // Helper math functions
      ceil: Math.ceil,
      floor: Math.floor,
      round: Math.round,
      min: Math.min,
      max: Math.max,
    };
  }

  private evaluateQuantityFormula(formula: string, ctx: Record<string, any>) {
    if (!formula) return 0;
    try {
      const value = this.safeEvalExpression(formula, ctx);
      const num = Number(value);
      if (!Number.isFinite(num) || num <= 0) return 0;
      // Quantities must be integer
      return Math.max(0, Math.round(num));
    } catch {
      return 0;
    }
  }

  private resolveItemFromRules(
    rules: any,
    ctx: Record<string, any>
  ): string | undefined {
    if (!rules || !Array.isArray(rules)) return undefined;

    // First pass: find matching conditional rule
    for (const rule of rules) {
      const when = rule?.when || {};
      const useItemId = rule?.useItemId;
      if (!useItemId) continue;

      // If no conditions, skip (not a conditional rule)
      if (Object.keys(when).length === 0) continue;

      const matches = Object.entries(when).every(([key, expected]) => {
        const value = this.getValueFromContext(ctx, key);
        return value === expected;
      });

      if (matches) {
        return useItemId;
      }
    }

    // Second pass: find default rule
    for (const rule of rules) {
      if (rule?.default && rule?.useItemId) {
        return rule.useItemId;
      }
    }

    return undefined;
  }

  private evaluateAttributesFormula(
    formulaObj: any,
    ctx: Record<string, any>
  ): Record<string, any> {
    if (!formulaObj || typeof formulaObj !== "object") return {};
    const result: Record<string, any> = {};

    for (const [key, raw] of Object.entries(formulaObj)) {
      if (typeof raw === "string" && raw.startsWith("=")) {
        // Expression based on context
        const expr = raw.slice(1);
        try {
          result[key] = this.safeEvalExpression(expr, ctx);
        } catch {
          // ignore invalid expression for this key
        }
      } else {
        // Literal value
        result[key] = raw;
      }
    }

    return result;
  }

  /**
   * Minimal expression evaluator scoped to our context.
   * Only admins can configure formulas.
   */
  private safeEvalExpression(expr: string, ctx: Record<string, any>) {
    const argNames = Object.keys(ctx);
    const argValues = Object.values(ctx);
    // eslint-disable-next-line no-new-func
    const fn = new Function(...argNames, `return (${expr});`);
    return fn(...argValues);
  }

  private getValueFromContext(ctx: Record<string, any>, path: string) {
    if (!path) return undefined;
    if (!path.includes(".")) {
      return (ctx as any)[path];
    }
    return path.split(".").reduce((acc: any, key) => {
      if (acc == null) return undefined;
      return acc[key];
    }, ctx);
  }
}
