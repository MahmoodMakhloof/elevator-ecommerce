import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  Logger,
  Optional,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { Prisma } from "@prisma/client";
import {
  CreateProjectDto,
  CreateProjectSpecificationDto,
} from "./dto/create-project.dto";
import { UpdateProjectDto } from "./dto/update-project.dto";
import { CreateBomItemDto, UpdateBomItemDto } from "./dto/bom-item.dto";
import {
  ProjectStatus,
  BOMCategory,
  BOMUnit,
  Project,
  ProjectSpecification,
} from "@prisma/client";
import { evaluateSafeExpression } from "../common/safe-expression";
import { buildFormulaContext as buildBomFormulaContext } from "./bom/bom-context";
import { BomResolverService } from "./bom/bom-resolver.service";
import { expandCandidates, parseAlternatives } from "./bom/alternatives";
import { pickAvailable } from "./bom/availability";
import { maskBomItemForClient, stripBomInternals, stripLegacyAward } from "./project-privacy";
import { resolveItemRef } from "./item-token.util";

@Injectable()
export class ProjectsService {
  private readonly logger = new Logger(ProjectsService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly bomResolverService?: BomResolverService
  ) {}

  private get bomResolver(): BomResolverService {
    return this.bomResolverService ?? new BomResolverService(this.prisma);
  }

  /**
   * A project awarded through the retired Montra-managed flow (status
   * ORDERED; its orders are in archive_project_orders, docs/ARCHIVE.md) keeps
   * its BOM read-only: it is the basis of those archived orders.
   */
  private requireProjectMutable(project: { id: string; status: string }) {
    if (project.status === ProjectStatus.ORDERED) {
      throw new BadRequestException(
        "Project has already been awarded and cannot be modified"
      );
    }
  }

  async create(installerId: string, dto: CreateProjectDto) {
    // Ensure user exists and is an active customer (installer). Suppliers and
    // other roles must not create projects — they would see the RFQ flow from
    // both sides.
    const user = await this.prisma.user.findUnique({
      where: { id: installerId },
    });
    if (!user || !user.isActive || (user.role !== "CUSTOMER" && user.role !== "ADMIN")) {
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
      include: { _count: { select: { bomItems: true } } },
    });
  }

  async findOne(id: string, installerId: string) {
    const project = await this.prisma.project.findFirst({
      where: { id, installerId },
      include: {
        specifications: true,
        bomItems: {
          include: {
            item: {
              include: {
                category: true,
              },
            },
          },
        },
      },
    });

    if (!project) {
      throw new NotFoundException("Project not found");
    }

    // Installer view: until a (legacy) award, catalog ids are opaque tokens
    // (project-privacy.ts); the archived award's supplier is never shown.
    const revealed = project.status === ProjectStatus.ORDERED;
    return stripLegacyAward({
      ...project,
      bomItems: revealed
        ? project.bomItems?.map(stripBomInternals)
        : project.bomItems?.map(maskBomItemForClient),
    });
  }

  async update(id: string, installerId: string, dto: UpdateProjectDto) {
    // Ensure project belongs to installer
    const existing = await this.prisma.project.findFirst({
      where: { id, installerId },
    });
    if (!existing) {
      throw new NotFoundException("Project not found");
    }

    this.requireProjectMutable(existing);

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
        // A spec change regenerates the BOM: the spec write + BOM wipe commit
        // atomically with the revert (revertToDraft).
        const updatedSpec = await this.revertToDraft(id, async (tx) => {
          const written = await tx.projectSpecification.update({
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
              doorWidthCm: spec.doorWidthCm ?? null,
              floorHeightM: spec.floorHeightM ?? null,
              pitDepthM: spec.pitDepthM ?? null,
              overheadM: spec.overheadM ?? null,
            },
          });
          await tx.billOfMaterialItem.deleteMany({
            where: { projectId: id },
          });
          return written;
        });

        // Regenerate BOM from the new spec.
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

    this.requireProjectMutable(existing);

    await this.prisma.project.delete({
      where: { id },
    });

    return { success: true };
  }

  async addBomItem(projectId: string, installerId: string, dto: CreateBomItemDto) {
    // Ensure project belongs to installer
    const project = await this.prisma.project.findFirst({
      where: { id: projectId, installerId },
      include: {
        specifications: {
          orderBy: { elevatorIndex: "asc" },
          take: 1,
        },
      },
    });

    if (!project) {
      throw new NotFoundException("Project not found");
    }

    this.requireProjectMutable(project);

    if (!project.specifications || project.specifications.length === 0) {
      throw new BadRequestException("Project must have at least one specification");
    }

    // Pre-award clients hold opaque item tokens, not raw catalog ids.
    const itemId = resolveItemRef(projectId, dto.itemId);

    // Validate that the item exists
    const item = await this.prisma.item.findUnique({
      where: { id: itemId },
      include: { category: true },
    });

    if (!item) {
      throw new BadRequestException("Item not found");
    }

    // Auto-populate category and productRole from the item if not provided
    const category = dto.category || this.mapCategoryToBOMCategory(item.category.name);
    const productRole = dto.productRole || item.name;

    // Any BOM edit clears the confirmation (revertToDraft, same transaction).
    const bomItem = await this.revertToDraft(projectId, (tx) =>
      tx.billOfMaterialItem.create({
        data: {
          projectId,
          specId: project.specifications[0].id,
          itemId,
          customerPinned: true,
          category,
          productRole,
          quantity: dto.quantity,
          unit: dto.unit,
          requiredAttributes: dto.requiredAttributes || {},
        },
        include: {
          item: {
            include: {
              category: true,
            },
          },
        },
      })
    );

    // The caller is the (pre-award) installer — never echo the raw item back.
    return maskBomItemForClient(bomItem);
  }

  // Helper to map item category to BOM category
  private mapCategoryToBOMCategory(categoryName: string): BOMCategory {
    const normalized = categoryName.toUpperCase();
    
    if (normalized.includes("DOOR")) return "DOOR";
    if (normalized.includes("MACHINE") || normalized.includes("MOTOR")) return "MACHINE";
    if (normalized.includes("CONTROL") || normalized.includes("PANEL")) return "CONTROLLER";
    if (normalized.includes("RAIL") || normalized.includes("GUIDE")) return "RAIL";
    if (normalized.includes("CABLE") || normalized.includes("WIRE")) return "CABLE";
    
    return "ACCESSORY"; // Default fallback
  }

  async updateBomItem(
    projectId: string,
    installerId: string,
    bomItemId: string,
    dto: UpdateBomItemDto
  ) {
    // Ensure project belongs to installer
    const project = await this.prisma.project.findFirst({
      where: { id: projectId, installerId },
    });

    if (!project) {
      throw new NotFoundException("Project not found");
    }

    this.requireProjectMutable(project);

    // Ensure BOM item belongs to project
    const bomItem = await this.prisma.billOfMaterialItem.findFirst({
      where: { id: bomItemId, projectId },
    });

    if (!bomItem) {
      throw new NotFoundException("BOM item not found");
    }

    // If itemId is being updated, resolve the opaque token and validate it exists.
    // Only a real swap (different item) pins the line: a quantity-only edit
    // that echoes the current token must leave the availability pick free.
    const resolvedItemId = dto.itemId ? resolveItemRef(projectId, dto.itemId) : undefined;
    const newItemId =
      resolvedItemId && resolvedItemId !== bomItem.itemId ? resolvedItemId : undefined;
    if (newItemId) {
      const item = await this.prisma.item.findUnique({
        where: { id: newItemId },
        include: { category: true },
      });

      if (!item) {
        throw new BadRequestException("Item not found");
      }
    }

    // Any BOM edit clears the confirmation (revertToDraft, same transaction).
    const updated = await this.revertToDraft(projectId, (tx) =>
      tx.billOfMaterialItem.update({
        where: { id: bomItemId },
        data: {
          ...(newItemId && { itemId: newItemId, customerPinned: true }),
          ...(dto.category && { category: dto.category }),
          ...(dto.productRole && { productRole: dto.productRole }),
          ...(dto.quantity && { quantity: dto.quantity }),
          ...(dto.unit && { unit: dto.unit }),
          ...(dto.requiredAttributes !== undefined && {
            requiredAttributes: dto.requiredAttributes,
          }),
        },
        include: {
          item: {
            include: {
              category: true,
            },
          },
        },
      })
    );

    // The caller is the (pre-award) installer — never echo the raw item back.
    return maskBomItemForClient(updated);
  }

  async removeBomItem(projectId: string, installerId: string, bomItemId: string) {
    // Ensure project belongs to installer
    const project = await this.prisma.project.findFirst({
      where: { id: projectId, installerId },
    });

    if (!project) {
      throw new NotFoundException("Project not found");
    }

    this.requireProjectMutable(project);

    // Ensure BOM item belongs to project
    const bomItem = await this.prisma.billOfMaterialItem.findFirst({
      where: { id: bomItemId, projectId },
    });

    if (!bomItem) {
      throw new NotFoundException("BOM item not found");
    }

    // Any BOM edit clears the confirmation (revertToDraft, same transaction).
    await this.revertToDraft(projectId, (tx) =>
      tx.billOfMaterialItem.delete({ where: { id: bomItemId } })
    );

    return { success: true };
  }

  async confirmBom(projectId: string, installerId: string) {
    // Ensure project belongs to installer
    const project = await this.prisma.project.findFirst({
      where: { id: projectId, installerId },
      include: {
        bomItems: true,
      },
    });

    if (!project) {
      throw new NotFoundException("Project not found");
    }

    // An awarded (ORDERED) project can't be re-confirmed — same guard every
    // other BOM mutation uses.
    this.requireProjectMutable(project);

    if (!project.bomItems || project.bomItems.length === 0) {
      throw new BadRequestException("Project must have at least one BOM item to confirm");
    }

    // Idempotent: already confirmed, or not a DRAFT project.
    if (project.bomConfirmedAt || project.status !== ProjectStatus.DRAFT) {
      return this.confirmBomView(project);
    }

    // Free BOM tool (docs/BOM_TOOL.md): confirming only marks the BOM as
    // final for export / tender. The project stays DRAFT.
    return this.prisma.project.update({
      where: { id: projectId },
      data: { bomConfirmedAt: new Date() },
    });
  }

  /**
   * Early-exit shape of confirmBom: the bare project row, like the success
   * path. The raw BOM rows loaded for the checks carry candidateItemIds and
   * raw catalog ids that must never reach the customer.
   */
  private confirmBomView(project: any) {
    const { bomItems: _bom, _count, ...rest } = project;
    return rest;
  }

  async unconfirmBom(projectId: string, installerId: string) {
    // Ensure project belongs to installer and has not been awarded yet
    const project = await this.prisma.project.findFirst({
      where: { id: projectId, installerId },
    });

    if (!project) {
      throw new NotFoundException("Project not found");
    }

    this.requireProjectMutable(project);

    return this.revertToDraft(projectId);
  }

  /**
   * Every BOM edit clears bomConfirmedAt and puts the project back to DRAFT.
   * Locks the project row and re-checks it is not a (legacy) awarded project
   * inside the transaction; `mutate`, when given, runs in the same
   * transaction and its result is returned instead of the project row.
   */
  private async revertToDraft<T = Project>(
    projectId: string,
    mutate?: (tx: Prisma.TransactionClient) => Promise<T>
  ): Promise<T> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM projects WHERE id = ${projectId} FOR UPDATE`;
      const current = await tx.project.findUnique({
        where: { id: projectId },
        select: { id: true, status: true },
      });
      if (current) this.requireProjectMutable(current);

      const project = await tx.project.update({
        where: { id: projectId },
        data: { bomConfirmedAt: null, status: ProjectStatus.DRAFT },
      });

      return mutate ? mutate(tx) : ((project as unknown) as T);
    });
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
        doorWidthCm: spec.doorWidthCm ?? null,
        floorHeightM: spec.floorHeightM ?? null,
        pitDepthM: spec.pitDepthM ?? null,
        overheadM: spec.overheadM ?? null,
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
    const drafts = await this.computeBomDrafts(project, spec);
    if (!drafts.length) return;
    await this.prisma.billOfMaterialItem.createMany({
      data: drafts.map((d) => ({
        ...d,
        candidateItemIds: (d.candidateItemIds ?? undefined) as any,
        itemId: d.itemId ?? null,
      })),
    });
  }

  /**
   * Guest BOM preview for the free BOM tool (docs/BOM_TOOL.md): runs the same
   * pattern resolution as a saved project, without writing anything. Lines
   * carry the resolved catalog item's public name (the catalog is public).
   */
  async previewBom(dto: CreateProjectDto) {
    const { spec, ...projectData } = dto;
    const project = {
      id: "preview",
      installerId: "guest",
      patternId: projectData.patternId ?? null,
      name: projectData.name,
      description: projectData.description ?? null,
      buildingsCount: projectData.buildingsCount,
      floorsPerBuilding: projectData.floorsPerBuilding,
      elevatorsCount: projectData.elevatorsCount,
    } as unknown as Project;
    const specRow = {
      id: "preview-spec",
      projectId: "preview",
      elevatorIndex: 0,
      ...spec,
      features: spec.features ?? [],
      doorWidthCm: spec.doorWidthCm ?? null,
      floorHeightM: spec.floorHeightM ?? null,
      pitDepthM: spec.pitDepthM ?? null,
      overheadM: spec.overheadM ?? null,
    } as unknown as ProjectSpecification;

    const drafts = await this.computeBomDrafts(project, specRow);
    const ids = [...new Set(drafts.map((d) => d.itemId).filter((x): x is string => !!x))];
    const items = ids.length
      ? await this.prisma.item.findMany({
          where: { id: { in: ids }, isActive: true },
          select: { id: true, name: true, nameAr: true, images: true, category: { select: { id: true, name: true, nameAr: true } } },
        })
      : [];
    const byId = new Map(items.map((it) => [it.id, it]));
    return {
      lines: drafts.map((d, index) => {
        const item = d.itemId ? byId.get(d.itemId) : undefined;
        return {
          key: `l${index + 1}`,
          category: d.category,
          productRole: d.productRole,
          quantity: d.quantity,
          unit: d.unit,
          requiredAttributes: d.requiredAttributes ?? {},
          itemId: item ? item.id : null,
          item: item
            ? {
                id: item.id,
                name: item.name,
                nameAr: item.nameAr ?? null,
                image: Array.isArray(item.images) ? ((item.images as unknown[])[0] as string) ?? null : null,
                category: item.category,
              }
            : null,
        };
      }),
    };
  }

  private async computeBomDrafts(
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
      return [];
    }

    const context = this.buildFormulaContext(project, spec);
    const altsByItem = new Map<string, ReturnType<typeof parseAlternatives>>();
    for (const item of pattern.items) {
      try {
        altsByItem.set(item.id, parseAlternatives(item.alternatives));
      } catch {
        altsByItem.set(item.id, []); // stored data predates validation — treat as legacy
      }
    }
    const usesAlternatives = [...altsByItem.values()].some((a) => a.length > 0);
    const catalog = usesAlternatives ? await this.bomResolver.loadCatalog() : [];

    const drafts: {
      projectId: string;
      specId: string;
      category: BOMCategory;
      productRole: string;
      quantity: number;
      unit: BOMUnit;
      requiredAttributes?: Record<string, any>;
      itemId?: string | null;
      candidateItemIds?: string[] | null;
    }[] = [];

    const ordered = [...pattern.items].sort((a: any, b: any) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    for (const item of ordered) {
      const quantity = this.evaluateQuantityFormula(item.quantityFormula, context);
      if (!quantity || quantity <= 0) continue;

      const requiredAttributes: Record<string, any> = {
        ...((item.requiredAttributes as Record<string, any>) || {}),
        ...this.evaluateAttributesFormula(item.attributesFormula as any, context),
      };
      const alts = altsByItem.get(item.id) ?? [];
      const base = {
        projectId: project.id,
        specId: spec.id,
        category: item.bomCategory,
        productRole: item.label || item.productRole,
        quantity,
        unit: item.unit,
        requiredAttributes,
      };

      if (alts.length) {
        drafts.push({ ...base, candidateItemIds: expandCandidates(alts, context, catalog) });
      } else {
        drafts.push({ ...base, itemId: this.resolveItemFromRules(item.itemSelectionRules as any, context) });
      }
    }

    if (!drafts.length) return drafts;

    // One listings query for every candidate, then pick per line.
    const allCandidates = [...new Set(drafts.flatMap((d) => d.candidateItemIds ?? []))];
    const listings = await this.bomResolver.loadEligibleListings(allCandidates);
    for (const d of drafts) {
      if (d.candidateItemIds) {
        d.itemId = pickAvailable(d.candidateItemIds, listings, d.quantity).itemId;
      }
    }
    return drafts;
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
   * - doorWidthCm, floorHeightM, pitDepthM, overheadM
   * - travelM, shaftM
   * - requiredHp, requiredKw
   * - originAr()
   */
  private buildFormulaContext(project: Project, spec: ProjectSpecification) {
    return buildBomFormulaContext(project, spec as any);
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
   * Closed expression interpreter scoped to our context. Formulas are
   * admin-authored, but evaluation must never be able to execute arbitrary
   * JS in the API process (Function/eval escape via constructor chains), so
   * this delegates to a whitelist-only parser instead of `new Function`.
   */
  private safeEvalExpression(expr: string, ctx: Record<string, any>) {
    return evaluateSafeExpression(expr, ctx);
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
