import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { SupplierListingsService } from "../supplier-listings/supplier-listings.service";
import { PrismaService } from "../prisma/prisma.service";
import { NotificationsService } from "../notifications/notifications.service";
import { CreateItemRequestDto } from "./dto/create-item-request.dto";
import { ApproveItemRequestDto } from "./dto/approve-item-request.dto";
import { MergeItemRequestDto } from "./dto/merge-item-request.dto";
import { RejectItemRequestDto } from "./dto/reject-item-request.dto";
import { assertIsSubCategory } from "../common/category.util";

@Injectable()
export class ItemRequestsService {
  private readonly logger = new Logger(ItemRequestsService.name);

  constructor(
    private prisma: PrismaService,
    private notifications: NotificationsService,
    // Optional so specs that build the service by hand keep working.
    @Optional() private listings?: SupplierListingsService
  ) {}

  /** Resolves the caller's trader profile or throws 403. */
  private async getTraderProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { traderProfile: true },
    });
    if (!user || user.role !== "TRADER" || !user.traderProfile) {
      throw new ForbiddenException("Only suppliers can access item requests");
    }
    return user.traderProfile;
  }

  /**
   * Moves a request out of PENDING with a guarded write (status must still be
   * PENDING at write time). Two admins/suppliers racing on the same request:
   * exactly one wins, the other gets 409. Runs inside the caller's transaction.
   */
  private async claimPending(
    tx: Pick<PrismaService, "itemRequest">,
    id: string,
    data: Record<string, any>
  ) {
    const res = await tx.itemRequest.updateMany({
      where: { id, status: "PENDING" },
      data,
    });
    if (res.count === 0) {
      const current = await tx.itemRequest.findUnique({ where: { id } });
      throw new ConflictException(
        current
          ? `Item request was already ${current.status.toLowerCase()}`
          : "Item request was already processed"
      );
    }
  }

  /** Loads a request and enforces it is still PENDING (409 otherwise). */
  private async getPendingRequest(id: string) {
    const request = await this.prisma.itemRequest.findUnique({ where: { id } });
    if (!request) {
      throw new NotFoundException("Item request not found");
    }
    if (request.status !== "PENDING") {
      throw new ConflictException(
        `Item request was already ${request.status.toLowerCase()}`
      );
    }
    return request;
  }

  async create(userId: string, dto: CreateItemRequestDto) {
    const profile = await this.getTraderProfile(userId);

    const category = await this.prisma.category.findUnique({
      where: { id: dto.categoryId },
    });
    if (!category) {
      throw new NotFoundException("Category not found");
    }

    // Either name is enough. Item.name is required, so an Arabic-only request
    // stores the Arabic text there too (never romanised); the admin can add an
    // English name on approval.
    const name = dto.name?.trim() || "";
    const nameAr = dto.nameAr?.trim() || "";
    if (!name && !nameAr) {
      throw new BadRequestException("name or nameAr is required");
    }

    const request = await this.prisma.itemRequest.create({
      data: {
        supplierId: profile.id,
        name: name || nameAr,
        nameAr: nameAr || null,
        description: dto.description,
        descriptionAr: dto.descriptionAr,
        categoryId: dto.categoryId,
        categoryNote: dto.categoryNote,
        brand: dto.brand,
        specifications: dto.specifications,
        images: dto.images,
        price: dto.price ?? null,
        stock: dto.price != null ? dto.stock ?? 0 : dto.stock ?? null,
      },
      include: { category: true },
    });

    // Admin notification: neither userId nor traderId set
    await this.notifications.create({
      type: "ITEM_REQUEST_SUBMITTED",
      title: "طلب إضافة صنف جديد",
      message: `مورد طالب إضافة صنف جديد للكتالوج: ${nameAr || name}`,
      link: "/dashboard/item-requests",
      metadata: { itemRequestId: request.id },
    });

    return request;
  }

  async findMine(userId: string) {
    const profile = await this.getTraderProfile(userId);
    return this.prisma.itemRequest.findMany({
      where: { supplierId: profile.id },
      include: { category: true, resultingItem: true },
      orderBy: { createdAt: "desc" },
    });
  }

  async cancel(userId: string, id: string) {
    const profile = await this.getTraderProfile(userId);
    const request = await this.prisma.itemRequest.findUnique({ where: { id } });
    if (!request) {
      throw new NotFoundException("Item request not found");
    }
    if (request.supplierId !== profile.id) {
      throw new ForbiddenException("Not your item request");
    }
    if (request.status !== "PENDING") {
      throw new ConflictException(
        `Item request was already ${request.status.toLowerCase()}`
      );
    }
    return this.prisma.$transaction(async (tx) => {
      await this.claimPending(tx, id, { status: "CANCELLED" });
      return tx.itemRequest.findUniqueOrThrow({ where: { id } });
    });
  }

  async findSimilarItems(userId: string, query: string) {
    await this.getTraderProfile(userId);
    const q = (query || "").trim();
    if (q.length < 2) {
      throw new BadRequestException("Query must be at least 2 characters");
    }
    return this.prisma.item.findMany({
      where: {
        OR: [
          { name: { contains: q } },
          { nameAr: { contains: q } },
          { brand: { contains: q } },
        ],
      },
      include: { category: true },
      take: 8,
    });
  }

  async findAllForAdmin(status?: string) {
    const where: any = {};
    if (status) {
      where.status = status;
    }
    return this.prisma.itemRequest.findMany({
      where,
      include: {
        category: true,
        resultingItem: true,
        supplier: {
          select: {
            id: true,
            companyName: true,
            user: { select: { name: true, email: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });
  }

  async approve(adminUserId: string, id: string, dto: ApproveItemRequestDto) {
    const request = await this.getPendingRequest(id);

    const categoryId = dto.categoryId ?? request.categoryId;
    const category = await this.prisma.category.findUnique({
      where: { id: categoryId },
    });
    if (!category) {
      throw new NotFoundException("Category not found");
    }
    // Approving creates a real catalog item, so it is bound by the same rule as
    // admin item creation. Checked before the transaction so a rejected request
    // stays PENDING and the admin can retry with a real sub-category.
    assertIsSubCategory(category);

    const updated = await this.prisma.$transaction(async (tx) => {
      // Claim the request first so a concurrent approve/merge/reject/cancel
      // can't also act on it; the item is only created by the winner.
      await this.claimPending(tx, id, {
        status: "APPROVED",
        reviewedById: adminUserId,
        reviewedAt: new Date(),
      });
      const item = await tx.item.create({
        data: {
          name: dto.name ?? request.name,
          nameAr: dto.nameAr ?? request.nameAr,
          description: dto.description ?? request.description,
          descriptionAr: dto.descriptionAr ?? request.descriptionAr,
          categoryId,
          brand: dto.brand ?? request.brand,
          specifications:
            dto.specifications ?? request.specifications ?? undefined,
          images: dto.images ?? request.images ?? undefined,
        },
      });
      return tx.itemRequest.update({
        where: { id },
        data: { resultingItemId: item.id },
        include: { resultingItem: true },
      });
    });

    const listing = updated.resultingItemId ? await this.createProposedListing(request, updated.resultingItemId, adminUserId) : null;

    await this.notifications.create({
      traderId: request.supplierId,
      type: "ITEM_REQUEST_REVIEWED",
      title: "تمت الموافقة على طلب إضافة الصنف",
      message: listing
        ? `تمت الموافقة على طلبك لإضافة «${request.nameAr || request.name}»، وأُنشئ عرضك عليه بالسعر والمخزون اللذين أرسلتهما${listing.status === "PENDING_REVIEW" ? "، والسعر قيد مراجعة الإدارة" : ""}.`
        : `تمت الموافقة على طلبك لإضافة «${request.nameAr || request.name}». يمكنك الآن إضافة سعرك ومخزونك على الصنف.`,
      // Deep link: the new listing, or preselects the new item in the "add listing" form.
      link: listing
        ? "/dashboard/listings"
        : updated.resultingItemId
          ? `/dashboard/listings/new?itemId=${updated.resultingItemId}`
          : "/dashboard/listings",
      metadata: { itemRequestId: id, itemId: updated.resultingItemId, listingId: listing?.id ?? null },
    });

    return { ...updated, listing };
  }

  /**
   * The listing the supplier proposed with the request (price, stock), created
   * through the normal listing path (price guard, history) as if the supplier
   * added it. Best-effort: a failure leaves the approval done and the supplier
   * adds the listing by hand from the notice link.
   */
  private async createProposedListing(
    request: { supplierId: string; price?: unknown; stock?: number | null },
    itemId: string,
    adminUserId: string
  ): Promise<{ id: string; status: string } | null> {
    const price = request.price != null ? Number((request.price as any)?.toString?.() ?? request.price) : NaN;
    if (!this.listings || !Number.isFinite(price) || price <= 0) return null;
    try {
      const supplier = await this.prisma.traderProfile.findUnique({ where: { id: request.supplierId }, select: { userId: true } });
      if (!supplier?.userId) return null;
      const listing: any = await this.listings.create(
        supplier.userId,
        { itemId, supplierPrice: price, stock: Math.max(0, Math.floor(request.stock ?? 0)), leadTimeDays: 0 } as any,
        adminUserId
      );
      return listing ? { id: listing.id, status: listing.status } : null;
    } catch (error) {
      this.logger.warn(`Listing from item request for item ${itemId} not created: ${(error as Error).message}`);
      return null;
    }
  }

  async merge(adminUserId: string, id: string, dto: MergeItemRequestDto) {
    const request = await this.getPendingRequest(id);

    const item = await this.prisma.item.findUnique({
      where: { id: dto.itemId },
    });
    if (!item) {
      throw new NotFoundException("Item not found");
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      await this.claimPending(tx, id, {
        status: "MERGED",
        resultingItemId: item.id,
        reviewedById: adminUserId,
        reviewedAt: new Date(),
      });
      return tx.itemRequest.findUniqueOrThrow({
        where: { id },
        include: { resultingItem: true },
      });
    });

    await this.notifications.create({
      traderId: request.supplierId,
      type: "ITEM_REQUEST_REVIEWED",
      title: "الصنف موجود بالفعل في الكتالوج",
      message: `«${request.nameAr || request.name}» موجود بالفعل في الكتالوج باسم «${item.nameAr || item.name}». يمكنك إضافة سعرك عليه.`,
      link: `/dashboard/listings/new?itemId=${item.id}`,
      metadata: { itemRequestId: id, itemId: item.id },
    });

    return updated;
  }

  async reject(adminUserId: string, id: string, dto: RejectItemRequestDto) {
    const request = await this.getPendingRequest(id);

    const updated = await this.prisma.$transaction(async (tx) => {
      await this.claimPending(tx, id, {
        status: "REJECTED",
        rejectionReason: dto.reason,
        reviewedById: adminUserId,
        reviewedAt: new Date(),
      });
      return tx.itemRequest.findUniqueOrThrow({ where: { id } });
    });

    await this.notifications.create({
      traderId: request.supplierId,
      type: "ITEM_REQUEST_REVIEWED",
      title: "رُفض طلب إضافة الصنف",
      message: `رُفض طلبك لإضافة «${request.nameAr || request.name}». السبب: ${dto.reason}`,
      link: "/dashboard/item-requests",
      metadata: { itemRequestId: id },
    });

    return updated;
  }
}
