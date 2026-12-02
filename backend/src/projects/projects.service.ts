import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
  Logger,
  Optional,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { NotificationsService } from "../notifications/notifications.service";
import { PricingEngineService } from "../pricing-engine/pricing-engine.service";
import { Prisma } from "@prisma/client";
import { toDecimal, toNumber, sum, gt, scaleToTarget } from "../common/money.util";
import {
  CreateProjectDto,
  CreateProjectSpecificationDto,
} from "./dto/create-project.dto";
import { UpdateProjectDto } from "./dto/update-project.dto";
import { CreateBomItemDto, UpdateBomItemDto } from "./dto/bom-item.dto";
import {
  ProjectStatus,
  ProjectQuoteStatus,
  BOMCategory,
  BOMUnit,
  Project,
  ProjectSpecification,
} from "@prisma/client";
import { MatchingService } from "./matching.service";
import { OffersService } from "./offers.service";
import { evaluateSafeExpression } from "../common/safe-expression";
import { buildFormulaContext as buildBomFormulaContext } from "./bom/bom-context";
import { BomResolverService } from "./bom/bom-resolver.service";
import { expandCandidates, parseAlternatives } from "./bom/alternatives";
import { pickAvailable } from "./bom/availability";
import {
  SUPPLIER_PROFILE_SELECT,
  anonymizeOfferForClient,
  customerProjectOrderView,
  isProjectRevealed,
  maskBomItemForClient,
  stripBomInternals,
  maskItemForClient,
  stripAwardedSupplier,
} from "./project-privacy";
import {
  stripInternalCostFields,
  stripSupplierIdentity,
} from "../common/supplier-privacy";
import { resolveItemRef } from "./item-token.util";
import { assertManagedAwardingAvailable, isManagedAwardingRetired } from "./managed-awarding";

/**
 * Relation-count filter for the award guard: only orders that are still live
 * freeze a project. A fully-cancelled award has already been reverted off
 * ORDERED by ProjectOrdersService, and must be re-quotable. Kept as one
 * constant so every pre-flight read and the in-transaction re-checks in
 * revertToDraft/acceptOffer agree on what "awarded" means.
 */
const LIVE_PROJECT_ORDERS = { where: { status: { not: "CANCELLED" } } } as const;

@Injectable()
export class ProjectsService {
  private readonly logger = new Logger(ProjectsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly matchingService: MatchingService,
    private readonly offersService: OffersService,
    @Optional() private readonly notificationsService?: NotificationsService,
    // The storefront's price path. Optional only so hand-built test
    // instances keep compiling; the module always provides it.
    @Optional() private readonly pricingEngine?: PricingEngineService,
    @Optional() private readonly bomResolverService?: BomResolverService
  ) {}

  private get bomResolver(): BomResolverService {
    return this.bomResolverService ?? new BomResolverService(this.prisma);
  }

  /**
   * Once a project has been awarded (status ORDERED or a *live* projectOrder
   * exists), its contract basis must remain immutable. Mutations that would
   * change specs, BOM, or delete the project are rejected so historical
   * supplier obligations and offers remain intact.
   *
   * "Live" is what makes this consistent with the in-transaction re-checks:
   * revertToDraft and acceptOffer both count `status: { not: "CANCELLED" }`,
   * and the cancellation path itself reverts a fully-cancelled project off
   * ORDERED precisely so it can be re-quoted. Counting cancelled rows here
   * used to make that state terminal — the pre-flight threw before
   * revertToDraft's lenient re-check was ever reached, so the customer could
   * not edit the BOM and admin could not re-publish. Every caller passes
   * `_count.projectOrders` selected with LIVE_PROJECT_ORDERS below.
   */
  private requireProjectMutable(project: { id: string; status: string; _count?: { projectOrders?: number } }) {
    const hasOrders = (project._count?.projectOrders ?? 0) > 0;
    if (project.status === ProjectStatus.ORDERED || hasOrders) {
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
        assignedTrader: { select: SUPPLIER_PROFILE_SELECT },
        projectOrders: {
          orderBy: { createdAt: "asc" },
          include: {
            items: {
              include: {
                item: true,
              },
            },
            trader: { select: SUPPLIER_PROFILE_SELECT },
          },
        },
      },
    });

    if (!project) {
      throw new NotFoundException("Project not found");
    }

    // Installer view: supplier prices are never exposed; before the project
    // is awarded, item identities and supplier identities are masked too
    // (disintermediation guard — see project-privacy.ts).
    const revealed = isProjectRevealed(project);
    // stripAwardedSupplier only drops trader/traderId — it leaves
    // ProjectOrder.commissionRate/commissionAmount/commissionAccrued (and
    // any other INTERNAL_COST_FIELDS) untouched, which is Montra's margin
    // on top of the supplier's price. stripInternalCostFields is the
    // sibling strip for that; both run on every customer-bound read.
    return stripInternalCostFields(
      stripAwardedSupplier({
        ...project,
        bomItems: revealed
          ? project.bomItems?.map(stripBomInternals)
          : project.bomItems?.map(maskBomItemForClient),
        // Offers are Montra's internal working material (2026-09-21): the
        // customer never sees them, not even anonymized. They read
        // GET /projects/:id/quote for the one published Montra quotation
        // instead (ProjectQuotesService). Admin's project detail view
        // (admin-projects.service.ts) is a separate code path and keeps them.
        offers: [],
        // Order lines are stored at supplier prices; the customer gets the
        // prices they actually pay, which add up to the order total.
        projectOrders: project.projectOrders?.map(customerProjectOrderView),
      })
    );
  }

  async update(id: string, installerId: string, dto: UpdateProjectDto) {
    // Ensure project belongs to installer
    const existing = await this.prisma.project.findFirst({
      where: { id, installerId },
      include: { _count: { select: { projectOrders: LIVE_PROJECT_ORDERS } } },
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
        // A spec change regenerates the BOM, which invalidates every offer
        // and any published quote built on it — deleting the BOM cascades
        // into the offer lines. Route through revertToDraft like every other
        // BOM edit: under the project lock it re-checks the award, supersedes
        // the live quote and clears bomConfirmedAt, and the spec write + BOM
        // wipe commit atomically with that revert.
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

        // Regenerate BOM from the new spec (project is DRAFT again, so no
        // quote can be accepted against the half-built BOM meanwhile).
        await this.generateBomForProject(project, updatedSpec);
      }
    }

    return this.findOne(id, installerId);
  }

  async remove(id: string, installerId: string) {
    const existing = await this.prisma.project.findFirst({
      where: { id, installerId },
      include: { _count: { select: { projectOrders: LIVE_PROJECT_ORDERS } } },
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
        _count: { select: { projectOrders: LIVE_PROJECT_ORDERS } },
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

    // Clear BOM confirmation when items are modified — reverts to DRAFT and
    // supersedes any live Montra quote, which was priced for the old BOM.
    // The create runs inside the same locked transaction as the revert, so
    // a concurrent award can never leave a half-applied edit on an awarded
    // project (see revertToDraft).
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
      include: { _count: { select: { projectOrders: LIVE_PROJECT_ORDERS } } },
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

    // Clear BOM confirmation when items are modified — reverts to DRAFT and
    // supersedes any live Montra quote, which was priced for the old BOM.
    // The update runs inside the same locked transaction as the revert (see
    // revertToDraft).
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
      include: { _count: { select: { projectOrders: LIVE_PROJECT_ORDERS } } },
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

    // Clear BOM confirmation when items are modified — reverts to DRAFT and
    // supersedes any live Montra quote, which was priced for the old BOM.
    // The delete runs inside the same locked transaction as the revert (see
    // revertToDraft).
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
        _count: { select: { projectOrders: LIVE_PROJECT_ORDERS } },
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

    // Idempotent re-confirm: the BOM hasn't changed since the last confirm
    // (any edit clears bomConfirmedAt — see addBomItem/updateBomItem/
    // removeBomItem/unconfirmBom below), so there is nothing new to
    // generate offers for. Without this, a customer re-POSTing confirm-bom
    // on a project admin has already quoted (or the customer has already
    // accepted) would drag it back into PENDING_QUOTES and regenerate on
    // top of a published quote, silently invalidating admin's work.
    if (project.bomConfirmedAt) {
      return this.confirmBomView(project);
    }

    // Only a fresh DRAFT project moves into the admin queue. bomConfirmedAt
    // is only ever null while status is DRAFT under the invariant the BOM
    // mutation methods below maintain (any edit resets both together), but
    // this is checked explicitly rather than assumed: PENDING_QUOTES/QUOTED
    // must never be silently overwritten here.
    if (project.status !== ProjectStatus.DRAFT) {
      return this.confirmBomView(project);
    }

    // Free BOM tool (2026-11-30, managed-awarding.ts): confirming only marks
    // the BOM as final for export / tender. The project stays DRAFT — it no
    // longer enters an admin quoting queue and no offers are generated.
    if (isManagedAwardingRetired()) {
      return this.prisma.project.update({
        where: { id: projectId },
        data: { bomConfirmedAt: new Date() },
      });
    }

    const updated = await this.prisma.project.update({
      where: { id: projectId },
      data: { bomConfirmedAt: new Date(), status: ProjectStatus.PENDING_QUOTES },
    });

    // Offers are Montra's internal working material — generated here, never
    // shown to the customer, who waits for one published quotation instead.
    try {
      await this.offersService.generateOffers(projectId, installerId);
    } catch (err) {
      // A project with no matching supplier is a normal state: it sits in
      // PENDING_QUOTES for admin to handle by hand.
      this.logger.warn(`Offer generation failed for project ${projectId}: ${err}`);
    }

    return updated;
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
      include: { _count: { select: { projectOrders: LIVE_PROJECT_ORDERS } } },
    });

    if (!project) {
      throw new NotFoundException("Project not found");
    }

    this.requireProjectMutable(project);

    return this.revertToDraft(projectId);
  }

  /**
   * A BOM edit invalidates everything downstream of it: any offers
   * generated from the old BOM are stale, and any Montra quote published
   * against those offers was priced for a BOM that no longer exists. Every
   * path that clears bomConfirmedAt (unconfirmBom, and add/update/remove
   * BOM item below) routes through here instead of a bare
   * `{ bomConfirmedAt: null }` update, so the project always lands back in
   * DRAFT with any live quote explicitly superseded rather than left
   * dangling in a QUOTED project with no quote a customer can act on.
   *
   * Locks the project row FOR UPDATE first and re-checks mutability inside
   * the transaction — the caller's own requireProjectMutable() call ran
   * against a pre-flight read that can be stale. Without the lock+re-check,
   * a concurrent acceptOffer (which also locks the project row, per
   * projects.service.ts's acceptOffer) can award the project in the gap
   * between our supersede/update statements: this transaction would then
   * resume and silently drag a just-ORDERED project back to DRAFT with
   * bomConfirmedAt null, and the caller's BOM edit would land on an
   * awarded project.
   *
   * `mutate`, when given, runs inside the same transaction and its result
   * is returned instead of the reverted project row — this is how
   * addBomItem/updateBomItem/removeBomItem make their own BOM write atomic
   * with the revert: if the in-tx re-check throws, the BOM write never
   * commits either.
   */
  private async revertToDraft<T = Project>(
    projectId: string,
    mutate?: (tx: Prisma.TransactionClient) => Promise<T>
  ): Promise<T> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM projects WHERE id = ${projectId} FOR UPDATE`;

      // Re-check mutability now that the lock is held (requireProjectMutable
      // semantics: only *live* orders block editing — a fully-cancelled
      // award has already reverted the project off ORDERED, same rule
      // OffersService.generateOffers uses).
      const liveOrders = await tx.projectOrder.count({
        where: { projectId, status: { not: "CANCELLED" } },
      });
      if (liveOrders > 0) {
        throw new BadRequestException(
          "Project has already been awarded and cannot be modified"
        );
      }

      // No-op when the project has no PUBLISHED quote (e.g. still
      // PENDING_QUOTES) — same status-machine transition
      // ProjectQuotesService.publish() itself uses to supersede a prior
      // quote.
      await tx.projectQuote.updateMany({
        where: { projectId, status: ProjectQuoteStatus.PUBLISHED },
        data: { status: ProjectQuoteStatus.SUPERSEDED },
      });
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

  async getMatchingItems(projectId: string, installerId: string) {
    // Ensure project belongs to installer
    const project = await this.prisma.project.findFirst({
      where: { id: projectId, installerId },
      include: {
        bomItems: true,
        projectOrders: { select: { id: true }, take: 1 },
      },
    });

    if (!project) {
      throw new NotFoundException("Project not found");
    }

    if (!project.bomConfirmedAt) {
      throw new BadRequestException(
        "BOM must be confirmed before browsing matching items"
      );
    }

    if (!project.bomItems || project.bomItems.length === 0) {
      throw new BadRequestException("Project must have BOM items");
    }

    // Get matching items for each BOM item
    const matchingItemsMap = new Map<string, any[]>();
    
    for (const bomItem of project.bomItems) {
      const candidates = await this.matchingService.matchItemsToBomItem(bomItem.id);
      matchingItemsMap.set(bomItem.id, candidates);
    }

    // Flatten and deduplicate items, keeping the best score for each item
    const itemScoreMap = new Map<string, { item: any; maxScore: number; bomCategories: string[] }>();
    
    for (const [bomItemId, candidates] of matchingItemsMap.entries()) {
      const bomItem = project.bomItems.find(b => b.id === bomItemId);
      
      for (const { item, score } of candidates) {
        const existing = itemScoreMap.get(item.id);
        
        if (!existing) {
          itemScoreMap.set(item.id, {
            item,
            maxScore: score,
            bomCategories: [bomItem?.category || 'UNKNOWN']
          });
        } else {
          // Keep the highest score and add category if not already present
          if (score > existing.maxScore) {
            existing.maxScore = score;
          }
          if (bomItem?.category && !existing.bomCategories.includes(bomItem.category)) {
            existing.bomCategories.push(bomItem.category);
          }
        }
      }
    }

    // The spec→item mapping is the platform's engineering value: until the
    // project is awarded, expose only generic identities (category-level)
    // alongside price/availability so selection stays possible.
    const revealed = isProjectRevealed(project);

    // Client prices carry the same markup as offers — raw supplier prices
    // here would let the customer derive the platform margin per item.
    const [projectRateSetting, platformRateSetting] = await Promise.all([
      this.prisma.systemSetting.findUnique({ where: { key: "project_commission_rate" } }),
      this.prisma.systemSetting.findUnique({ where: { key: "platform_commission_rate" } }),
    ]);
    // Clamp to [0, 25%] — same guard as offer generation, so a bad setting
    // value cannot silently inflate quoted prices.
    const rawCommissionRate = projectRateSetting
      ? parseFloat(projectRateSetting.value)
      : platformRateSetting
        ? parseFloat(platformRateSetting.value)
        : 0.03;
    const commissionRate = Number.isFinite(rawCommissionRate)
      ? Math.min(0.25, Math.max(0, rawCommissionRate))
      : 0.03;

    // Customer price per item through the same pricing engine the storefront
    // uses (commission bands, outlier filtering, verified-supplier filter),
    // so a part never shows one price here and another on its product page.
    // Falls back to the flat project markup only when the engine is absent
    // or cannot price the item.
    const flatPrice = (item: any) =>
      item.supplierListings?.length > 0
        ? Math.min(...item.supplierListings.map((l: any) => l.supplierPrice)) *
          (1 + commissionRate)
        : 0;
    const priceByItem = new Map<string, number>();
    for (const { item } of itemScoreMap.values()) {
      let price: number | undefined;
      if (this.pricingEngine) {
        try {
          price = toNumber(
            (await this.pricingEngine.getItemPrice(item.id, installerId)).finalPrice
          );
        } catch {
          price = 0; // no purchasable listing — same as the storefront
        }
      }
      priceByItem.set(item.id, price ?? flatPrice(item));
    }

    // Convert to array and sort by score
    const result = Array.from(itemScoreMap.values())
      .sort((a, b) => b.maxScore - a.maxScore)
      .map(({ item, maxScore, bomCategories }) => {
        // Listings carry supplierPrice and the supplier row: drop the key
        // outright (not `undefined`) and deep-strip identity/cost below.
        const { supplierListings: _listings, ...itemView } = revealed
          ? item
          : maskItemForClient(item, null, projectId);
        return stripInternalCostFields(
          stripSupplierIdentity({
            ...itemView,
            matchScore: maxScore,
            matchingBomCategories: bomCategories,
            // Customer price from the pricing engine — never a supplier price.
            finalPrice: priceByItem.get(item.id) ?? 0,
            stockAvailability: {
              totalStock:
                item.supplierListings?.reduce((sum: number, l: any) => sum + l.stock, 0) || 0,
              lowestLeadTime:
                item.supplierListings?.length > 0
                  ? Math.min(...item.supplierListings.map((l: any) => l.leadTimeDays))
                  : 999,
              isAvailable: item.supplierListings?.some((l: any) => l.stock > 0) || false,
            },
          }),
        );
      });

    return {
      projectId,
      bomConfirmedAt: project.bomConfirmedAt,
      totalBomItems: project.bomItems.length,
      matchingItems: result,
    };
  }

  async acceptOffer(projectId: string, installerId: string, quoteId: string) {
    // Retired 2026-11-30 (managed-awarding.ts): no new project orders.
    assertManagedAwardingAvailable();
    // Pre-flight reads (not authoritative — re-validated inside the transaction).
    // Ownership is checked before anything quote-related: looking up the
    // quote first would let a non-owner distinguish "no published quote"
    // (400) from "not your project" (404) without ever proving ownership —
    // a 400-vs-404 oracle. Confirming project ownership first closes that.
    const project = await this.prisma.project.findFirst({
      where: { id: projectId, installerId },
      include: {
        bomItems: {
          include: {
            item: true,
          },
        },
      },
    });

    if (!project) {
      throw new NotFoundException("Project not found");
    }

    // Check if BOM is confirmed
    if (!project.bomConfirmedAt) {
      throw new BadRequestException(
        "BOM must be confirmed before accepting an offer"
      );
    }

    // The customer accepts Montra's published quotation; which supplier sits
    // behind it was decided by admin (2026-09-20). This pre-flight lookup is
    // not authoritative — re-validated inside the transaction below.
    const publishedQuote = await this.prisma.projectQuote.findFirst({
      where: { projectId, status: ProjectQuoteStatus.PUBLISHED },
      orderBy: { publishedAt: "desc" },
    });
    if (!publishedQuote) {
      throw new BadRequestException("لا يوجد عرض سعر منشور لهذا المشروع");
    }
    if (publishedQuote.id !== quoteId) {
      throw new ConflictException({
        statusCode: 409,
        code: "QUOTE_CHANGED",
        message: "عرض السعر اتحدّث. راجع العرض الجديد قبل الموافقة.",
        quoteId: publishedQuote.id,
      });
    }
    const offerId = publishedQuote.offerId;

    // Get the offer with all details
    const offer = await this.prisma.supplierOffer.findFirst({
      where: {
        id: offerId,
        projectId,
      },
      include: {
        supplier: true,
        items: {
          include: {
            item: true,
            bomItem: true,
          },
        },
      },
    });

    if (!offer) {
      throw new NotFoundException("Offer not found");
    }

    // Group offer lines by fulfilling supplier. Composite offers carry the
    // supplier on each line; legacy/single offers fall back to the offer-level
    // supplier.
    const itemsBySupplier = new Map<string, typeof offer.items>();
    for (const item of offer.items) {
      const supplierId = item.supplierId || offer.supplierId;
      if (!supplierId) {
        throw new BadRequestException(
          "Offer is malformed (no supplier on offer or its items). Please regenerate offers."
        );
      }
      const group = itemsBySupplier.get(supplierId) || [];
      group.push(item);
      itemsBySupplier.set(supplierId, group);
    }

    const supplierGroups = Array.from(itemsBySupplier.entries());
    const singleSupplierId =
      supplierGroups.length === 1 ? supplierGroups[0][0] : null;

    // One ProjectOrder per supplier (composite offers create several), all in
    // one transaction together with the project award so a failure leaves no
    // partial award behind. The project row is locked so concurrent calls
    // serialize; the second call will see the first call's projectOrders and
    // fail cleanly instead of creating duplicates.
    const { createdOrders, updatedProject } = await this.prisma.$transaction(
      async (tx) => {
        // Lock the project row and re-read its order status inside the tx.
        await tx.$queryRaw`SELECT id FROM projects WHERE id = ${projectId} FOR UPDATE`;

        // The status read that decides the accept happens only now, after
        // the lock — the same idiom publish()/reject() use in
        // project-quotes.service.ts. A concurrent reject or re-publish flips
        // this exact quote row's status between the pre-flight read above
        // and here, so re-checking it under the lock means an accept can
        // never race either one.
        const currentQuote = await tx.projectQuote.findFirst({
          where: { id: publishedQuote.id, status: ProjectQuoteStatus.PUBLISHED },
        });
        if (!currentQuote) {
          throw new BadRequestException("لا يوجد عرض سعر منشور لهذا المشروع");
        }

        const freshProject = await tx.project.findUnique({
          where: { id: projectId },
          select: {
            // Cancelled orders void the award (the parent reverts to
            // PENDING_QUOTES), so only live orders block a re-award.
            projectOrders: {
              select: { id: true },
              where: { status: { not: "CANCELLED" } },
            },
          },
        });

        if ((freshProject?.projectOrders.length || 0) > 0) {
          throw new BadRequestException("Project already has an accepted offer");
        }

        // Re-validate stock after locking supplier listings.
        for (const [supplierId, items] of supplierGroups) {
          const itemIds = items.map((i) => i.itemId!).filter(Boolean);
          await tx.$queryRaw(
            Prisma.sql`SELECT id FROM supplier_listings WHERE supplierId = ${supplierId} AND itemId IN (${Prisma.join(itemIds)}) FOR UPDATE`
          );
          const listings = await tx.supplierListing.findMany({
            where: {
              supplierId,
              itemId: { in: itemIds },
              status: "ACTIVE",
              supplier: { isActive: true, isVerified: true },
            },
          });
          const listingByItem = new Map(listings.map((l) => [l.itemId, l]));
          for (const item of items) {
            const listing = listingByItem.get(item.itemId!);
            const available =
              (listing?.stock || 0) - (listing?.reservedStock || 0);
            if (!listing || available < item.quantity) {
              throw new BadRequestException(
                "This offer is no longer available (supplier stock changed). Please regenerate offers."
              );
            }
          }
        }

        // Montra's published quote may set a customer price that differs
        // from the offer's own markup total (spec Decision 2 — admin can
        // price the quote independently of what the offer computed). Bill
        // exactly what was published: scale every line's client total
        // proportionally so the lines — across every supplier group —
        // sum to currentQuote.customerPrice exactly, any rounding
        // remainder landing on the last line (scaleToTarget). Supplier
        // dues are untouched: groupSupplierTotal below still comes from
        // supplierTotalPrice, never from this scale, so what a trader is
        // owed cannot move because admin priced the customer differently.
        const originalLineTotals = offer.items.map((item) => toDecimal(item.totalPrice));
        if (!gt(sum(originalLineTotals), 0)) {
          throw new BadRequestException(
            "Offer has no priced items; please regenerate offers."
          );
        }
        const scaledLineTotals = scaleToTarget(
          originalLineTotals,
          toDecimal(currentQuote.customerPrice)
        );
        // Keyed by object identity, not item.id: supplierGroups was built by
        // grouping these exact offer.items elements (see itemsBySupplier
        // above), so identity lookup is safe and doesn't depend on `id`
        // being a selected/unique field on whatever fetched the offer.
        const customerTotalByItem = new Map(
          offer.items.map((item, idx) => [item, scaledLineTotals[idx]])
        );

        const year = new Date().getFullYear();
        const createdOrders = [];
        for (let i = 0; i < supplierGroups.length; i++) {
          const [supplierId, items] = supplierGroups[i];

          // Commission per order: the published (client) total for this
          // group's lines minus the supplier total — the platform's single
          // margin, unchanged in kind from before, just billed at the
          // published price instead of the offer's own price.
          const groupTotal = toNumber(
            sum(items.map((item) => customerTotalByItem.get(item)!))
          );
          const groupSupplierTotal = toNumber(
            sum(items.map((item) => item.supplierTotalPrice ?? item.totalPrice))
          );
          const commissionAmount = groupTotal - groupSupplierTotal;
          const commissionRate =
            groupSupplierTotal > 0
              ? (commissionAmount / groupSupplierTotal) * 100
              : 0;

          // Timestamp-based order numbers eliminate the race on the global
          // projectOrder.count() and guarantee uniqueness across concurrent awards.
          const orderNumber = `PRJ-${year}-${Date.now()}-${String(i).padStart(3, "0")}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;

          const projectOrder = await tx.projectOrder.create({
            data: {
              orderNumber,
              projectId: project.id,
              userId: installerId,
              traderId: supplierId,
              status: "PENDING",
              paymentStatus: "PENDING",
              total: groupTotal,
              currency: offer.currency,
              commissionRate,
              commissionAmount,
              items: {
                create: items.map((item) => ({
                  itemId: item.itemId!,
                  bomItemId: item.bomItemId,
                  quantity: item.quantity,
                  unitPrice: item.supplierUnitPrice || item.unitPrice, // Use supplier price for items
                  totalPrice: item.supplierTotalPrice || item.totalPrice,
                })),
              },
            },
            include: {
              items: {
                include: {
                  item: true,
                },
              },
            },
          });
          createdOrders.push(projectOrder);
        }

        // The BOM line's itemId is "the current pick" (spec §1): write back
        // the alternative actually awarded, so the revealed BOM and the
        // supplier's view match the ProjectOrder lines. Skipped when the
        // generation-time pick already is the awarded item.
        const currentPick = new Map(
          project.bomItems.map((b) => [b.id, b.itemId] as const)
        );
        for (const item of offer.items) {
          if (!item.bomItemId || !item.itemId) continue;
          if (currentPick.get(item.bomItemId) === item.itemId) continue;
          await tx.billOfMaterialItem.update({
            where: { id: item.bomItemId },
            data: { itemId: item.itemId },
          });
        }

        // Reserve stock for every project-order line so the supplier cannot
        // sell it to another customer while this project order is pending.
        // Listings were locked with FOR UPDATE above, so this increment is
        // serialized with concurrent awards and cannot oversell.
        for (const [supplierId, items] of supplierGroups) {
          for (const item of items) {
            await tx.supplierListing.updateMany({
              where: {
                supplierId,
                itemId: item.itemId!,
              },
              data: {
                reservedStock: { increment: item.quantity },
              },
            });
          }
        }

        // assignedTraderId is display-only: meaningful for single-supplier
        // awards, null for composite (suppliers live on the orders).
        const updatedProject = await tx.project.update({
          where: { id: projectId },
          data: {
            assignedTraderId: singleSupplierId,
            status: "ORDERED",
          },
          include: {
            projectOrders: true,
          },
        });

        await tx.projectQuote.update({
          where: { id: currentQuote.id },
          data: { status: ProjectQuoteStatus.ACCEPTED },
        });

        return { createdOrders, updatedProject };
      }
    );

    // Each awarded supplier hears about their new project order.
    if (this.notificationsService) {
      for (const projectOrder of createdOrders) {
        try {
          await this.notificationsService.create({
            traderId: projectOrder.traderId,
            type: "ORDER_CREATED",
            title: "تمت ترسية مشروع جديد عليك",
            message: `تم إنشاء طلب المشروع ${projectOrder.orderNumber} لمشروع "${project.name}". برجاء مراجعته وتأكيده.`,
            link: `/dashboard/project-orders/${projectOrder.id}`,
            metadata: { projectOrderId: projectOrder.id, projectId: project.id },
          });
        } catch (error) {
          this.logger.error(
            `Failed to notify trader ${projectOrder.traderId} about project order ${projectOrder.orderNumber}: ${(error as Error).message}`
          );
        }
      }
    }

    // Customer-facing response — the awarded supplier is never revealed,
    // even at the moment of award (see project-privacy.ts). The created rows
    // store SUPPLIER unit/total prices on their lines, so they go through the
    // same customer view getProjectOrders uses: lines re-priced to what the
    // customer pays (summing to the published quote), commission and any
    // supplier identity stripped.
    const orders = createdOrders.map((projectOrder) => {
      const view = stripInternalCostFields(
        stripSupplierIdentity(customerProjectOrderView(projectOrder))
      );
      return {
        id: view.id,
        orderNumber: view.orderNumber,
        total: view.total,
        currency: view.currency,
        status: view.status,
        items: view.items,
      };
    });

    return {
      success: true,
      message:
        orders.length === 1
          ? "Project order created successfully"
          : `Project awarded to ${orders.length} suppliers successfully`,
      // Kept for backward compatibility with existing consumers
      order: orders[0],
      orders,
      project: {
        id: updatedProject.id,
        status: updatedProject.status,
      },
    };
  }

  async getProjectOrders(projectId: string, installerId: string) {
    // Ensure project belongs to installer
    const project = await this.prisma.project.findFirst({
      where: { id: projectId, installerId },
      include: {
        projectOrders: {
          orderBy: { createdAt: "asc" },
          include: {
            items: {
              include: {
                item: {
                  include: {
                    category: true,
                  },
                },
              },
            },
            trader: { select: SUPPLIER_PROFILE_SELECT },
            project: {
              include: {
                specifications: true,
              },
            },
          },
        },
      },
    });

    if (!project) {
      throw new NotFoundException("Project not found");
    }

    if (project.projectOrders.length === 0) {
      throw new NotFoundException("Project order not found");
    }

    // Customer-facing read — the awarded supplier is never revealed, the
    // lines carry the prices the customer pays (not supplier cost), and
    // Montra's commission never leaves (stripInternalCostFields).
    return stripInternalCostFields(
      stripAwardedSupplier({
        projectOrders: project.projectOrders.map(customerProjectOrderView),
      })
    ).projectOrders;
  }
}
