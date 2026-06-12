# Item Requests Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Suppliers can request new catalog items; admins review with approve/merge/reject; supplier is notified and creates their listing manually on approval.

**Architecture:** New `ItemRequest` Prisma model + new NestJS module `item-requests` (controller/service/DTOs mirroring `supplier-listings`), notifications via existing `NotificationsService`, one new dashboard page in each of frontend-trader and frontend-admin.

**Tech Stack:** NestJS + Prisma (MySQL), Jest unit + supertest e2e (real MySQL test DB on 3307 via `db push`), Next.js App Router + shadcn/ui + axios apiClient + react-hot-toast. Trader app is bilingual (lib/i18n/translations.ts); admin app is English-only.

**Working directory:** `/Users/mahmoodmakhloof/Projects/elevator-ecommerce/.claude/worktrees/feature-item-requests` — all paths below are relative to it. Backend commands run from `backend/`.

**Spec:** `docs/superpowers/specs/2026-06-12-item-requests-design.md`

**DB note:** This repo's supported schema-sync path is `prisma db push`, NOT `migrate deploy` (see comment in `backend/test/global-setup.ts`). The e2e global setup pushes the schema to the test DB automatically. Do not create migration files.

---

### Task 1: Prisma schema — ItemRequest model + notification types

**Files:**
- Modify: `backend/prisma/schema.prisma`

- [ ] **Step 1: Add enum values to `NotificationType`** (around line 734, after `RETURN_STATUS_UPDATED`)

```prisma
enum NotificationType {
  ORDER_CREATED
  ORDER_STATUS_CHANGED
  ORDER_CANCELLED
  SUPPORT_TICKET_CREATED
  SUPPORT_TICKET_UPDATED
  PRODUCT_LOW_STOCK
  PAYMENT_RECEIVED
  SYSTEM_ALERT
  RETURN_REQUESTED
  RETURN_STATUS_UPDATED
  ITEM_REQUEST_SUBMITTED
  ITEM_REQUEST_REVIEWED
}
```

- [ ] **Step 2: Add `ItemRequestStatus` enum and `ItemRequest` model** at the end of `schema.prisma`

```prisma
// Item Request Model (suppliers propose new catalog items; admin reviews)
enum ItemRequestStatus {
  PENDING
  APPROVED
  MERGED
  REJECTED
  CANCELLED
}

model ItemRequest {
  id              String            @id @default(uuid())
  supplierId      String // traderId (FK to TraderProfile)
  name            String
  nameAr          String?
  description     String?           @db.Text
  descriptionAr   String?           @db.Text
  categoryId      String
  categoryNote    String? // supplier asks for a new/changed category in free text
  brand           String?
  specifications  Json?
  images          Json? // Array of image URLs
  status          ItemRequestStatus @default(PENDING)
  reviewedById    String? // admin User.id (no relation on purpose — audit field)
  reviewedAt      DateTime?
  rejectionReason String?           @db.Text
  resultingItemId String? // Item created on APPROVED or linked on MERGED
  createdAt       DateTime          @default(now())
  updatedAt       DateTime          @updatedAt

  // Relations
  supplier      TraderProfile @relation("ItemRequests", fields: [supplierId], references: [id], onDelete: Cascade)
  category      Category      @relation(fields: [categoryId], references: [id])
  resultingItem Item?         @relation(fields: [resultingItemId], references: [id])

  @@index([supplierId])
  @@index([status])
  @@map("item_requests")
}
```

- [ ] **Step 3: Add back-relations** on the three referenced models:

In `model TraderProfile` (next to the existing `supplierListings` relation list):
```prisma
  itemRequests ItemRequest[] @relation("ItemRequests")
```

In `model Category` (next to `items Item[]`):
```prisma
  itemRequests ItemRequest[]
```

In `model Item` (next to `supplierListings SupplierListing[]`):
```prisma
  itemRequests ItemRequest[]
```

- [ ] **Step 4: Validate schema and regenerate the client**

Run (from `backend/`): `npx prisma validate && npx prisma generate`
Expected: `The schema at prisma/schema.prisma is valid` then `Generated Prisma Client`.

- [ ] **Step 5: Commit**

```bash
git add backend/prisma/schema.prisma
git commit -m "feat(schema): ItemRequest model + item-request notification types"
```

---

### Task 2: DTOs for the item-requests module

**Files:**
- Create: `backend/src/item-requests/dto/create-item-request.dto.ts`
- Create: `backend/src/item-requests/dto/approve-item-request.dto.ts`
- Create: `backend/src/item-requests/dto/merge-item-request.dto.ts`
- Create: `backend/src/item-requests/dto/reject-item-request.dto.ts`

- [ ] **Step 1: Create `create-item-request.dto.ts`**

```typescript
import {
  IsArray,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class CreateItemRequestDto {
  @ApiProperty({ example: "Gearless Traction Machine 630kg" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(191)
  name: string;

  @ApiPropertyOptional({ example: "ماكينة جر بدون تروس 630 كجم" })
  @IsOptional()
  @IsString()
  @MaxLength(191)
  nameAr?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  descriptionAr?: string;

  @ApiProperty({ description: "Existing category id" })
  @IsString()
  @IsNotEmpty()
  categoryId: string;

  @ApiPropertyOptional({ description: "Free text: needs a new category, etc." })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  categoryNote?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(191)
  brand?: string;

  @ApiPropertyOptional({ description: "Flexible specs object" })
  @IsOptional()
  @IsObject()
  specifications?: Record<string, any>;

  @ApiPropertyOptional({ description: "Array of uploaded image URLs" })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  images?: string[];
}
```

- [ ] **Step 2: Create `approve-item-request.dto.ts`** (admin overrides; every field optional — request values are the defaults)

```typescript
import {
  IsArray,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
} from "class-validator";
import { ApiPropertyOptional } from "@nestjs/swagger";

export class ApproveItemRequestDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(191)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(191)
  nameAr?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  descriptionAr?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  categoryId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(191)
  brand?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  specifications?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  images?: string[];
}
```

- [ ] **Step 3: Create `merge-item-request.dto.ts`**

```typescript
import { IsNotEmpty, IsString } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";

export class MergeItemRequestDto {
  @ApiProperty({ description: "Existing item id to link this request to" })
  @IsString()
  @IsNotEmpty()
  itemId: string;
}
```

- [ ] **Step 4: Create `reject-item-request.dto.ts`**

```typescript
import { IsNotEmpty, IsString, MaxLength } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";

export class RejectItemRequestDto {
  @ApiProperty({ description: "Reason shown to the supplier" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  reason: string;
}
```

- [ ] **Step 5: Commit**

```bash
git add backend/src/item-requests/dto
git commit -m "feat(item-requests): DTOs"
```

---

### Task 3: ItemRequestsService — TDD

**Files:**
- Create: `backend/src/item-requests/item-requests.service.spec.ts`
- Create: `backend/src/item-requests/item-requests.service.ts`

The service depends on `PrismaService` and `NotificationsService`. Unit tests use the repo's `createMockPrisma` helper (`backend/test/helpers/prisma.mock.ts`) — note its `$transaction` mock already executes callback-style transactions against the same mock. NotificationsService is stubbed as `{ create: jest.fn() }`.

- [ ] **Step 1: Write the failing test file** `backend/src/item-requests/item-requests.service.spec.ts`

```typescript
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { ItemRequestsService } from './item-requests.service';
import { createMockPrisma } from '../../test/helpers/prisma.mock';

const TRADER_USER = { id: 'u1', role: 'TRADER', traderProfile: { id: 'tp1' } };
const OTHER_TRADER_USER = { id: 'u3', role: 'TRADER', traderProfile: { id: 'tp2' } };
const CUSTOMER_USER = { id: 'u2', role: 'CUSTOMER', traderProfile: null };

const PENDING_REQ = {
  id: 'r1',
  supplierId: 'tp1',
  name: 'Gearless Machine',
  nameAr: null,
  description: null,
  descriptionAr: null,
  categoryId: 'c1',
  categoryNote: null,
  brand: 'Montanari',
  specifications: null,
  images: null,
  status: 'PENDING',
};

describe('ItemRequestsService', () => {
  let prisma: ReturnType<typeof createMockPrisma>;
  let notifications: { create: jest.Mock };
  let service: ItemRequestsService;

  beforeEach(() => {
    prisma = createMockPrisma(['user', 'item', 'category', 'itemRequest']);
    notifications = { create: jest.fn() };
    service = new ItemRequestsService(prisma as any, notifications as any);
  });

  describe('create', () => {
    const dto = { name: 'Gearless Machine', categoryId: 'c1' };

    it('forbids users without a trader profile', async () => {
      prisma.user.findUnique.mockResolvedValue(CUSTOMER_USER);
      await expect(service.create('u2', dto as any)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      expect(prisma.itemRequest.create).not.toHaveBeenCalled();
    });

    it('404s for a missing category', async () => {
      prisma.user.findUnique.mockResolvedValue(TRADER_USER);
      prisma.category.findUnique.mockResolvedValue(null);
      await expect(service.create('u1', dto as any)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('creates a PENDING request bound to the caller profile and notifies admins', async () => {
      prisma.user.findUnique.mockResolvedValue(TRADER_USER);
      prisma.category.findUnique.mockResolvedValue({ id: 'c1' });
      prisma.itemRequest.create.mockResolvedValue({ ...PENDING_REQ });

      const result = await service.create('u1', dto as any);

      expect(prisma.itemRequest.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ supplierId: 'tp1', name: 'Gearless Machine' }),
        }),
      );
      expect(notifications.create).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'ITEM_REQUEST_SUBMITTED' }),
      );
      // admin notification => neither userId nor traderId
      expect(notifications.create.mock.calls[0][0].userId).toBeUndefined();
      expect(notifications.create.mock.calls[0][0].traderId).toBeUndefined();
      expect(result.id).toBe('r1');
    });
  });

  describe('findMine', () => {
    it('forbids non-traders', async () => {
      prisma.user.findUnique.mockResolvedValue(CUSTOMER_USER);
      await expect(service.findMine('u2')).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('lists only own requests, newest first', async () => {
      prisma.user.findUnique.mockResolvedValue(TRADER_USER);
      prisma.itemRequest.findMany.mockResolvedValue([PENDING_REQ]);
      await service.findMine('u1');
      expect(prisma.itemRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { supplierId: 'tp1' },
          orderBy: { createdAt: 'desc' },
        }),
      );
    });
  });

  describe('cancel', () => {
    it('404s on a missing request', async () => {
      prisma.user.findUnique.mockResolvedValue(TRADER_USER);
      prisma.itemRequest.findUnique.mockResolvedValue(null);
      await expect(service.cancel('u1', 'nope')).rejects.toBeInstanceOf(NotFoundException);
    });

    it("403s on another supplier's request (no IDOR)", async () => {
      prisma.user.findUnique.mockResolvedValue(OTHER_TRADER_USER);
      prisma.itemRequest.findUnique.mockResolvedValue({ ...PENDING_REQ });
      await expect(service.cancel('u3', 'r1')).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.itemRequest.update).not.toHaveBeenCalled();
    });

    it('409s when the request is not PENDING', async () => {
      prisma.user.findUnique.mockResolvedValue(TRADER_USER);
      prisma.itemRequest.findUnique.mockResolvedValue({ ...PENDING_REQ, status: 'APPROVED' });
      await expect(service.cancel('u1', 'r1')).rejects.toBeInstanceOf(ConflictException);
    });

    it('marks a PENDING own request CANCELLED', async () => {
      prisma.user.findUnique.mockResolvedValue(TRADER_USER);
      prisma.itemRequest.findUnique.mockResolvedValue({ ...PENDING_REQ });
      prisma.itemRequest.update.mockResolvedValue({ ...PENDING_REQ, status: 'CANCELLED' });
      const result = await service.cancel('u1', 'r1');
      expect(prisma.itemRequest.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'r1' }, data: { status: 'CANCELLED' } }),
      );
      expect(result.status).toBe('CANCELLED');
    });
  });

  describe('findSimilarItems', () => {
    it('rejects queries shorter than 2 chars', async () => {
      prisma.user.findUnique.mockResolvedValue(TRADER_USER);
      await expect(service.findSimilarItems('u1', 'a')).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('searches name, nameAr and brand with a limit', async () => {
      prisma.user.findUnique.mockResolvedValue(TRADER_USER);
      prisma.item.findMany.mockResolvedValue([]);
      await service.findSimilarItems('u1', 'gear');
      expect(prisma.item.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            OR: [
              { name: { contains: 'gear' } },
              { nameAr: { contains: 'gear' } },
              { brand: { contains: 'gear' } },
            ],
          },
          take: 8,
        }),
      );
    });
  });

  describe('findAllForAdmin', () => {
    it('passes the status filter through', async () => {
      prisma.itemRequest.findMany.mockResolvedValue([]);
      await service.findAllForAdmin('PENDING');
      expect(prisma.itemRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { status: 'PENDING' } }),
      );
    });

    it('omits the where clause without a filter', async () => {
      prisma.itemRequest.findMany.mockResolvedValue([]);
      await service.findAllForAdmin(undefined);
      expect(prisma.itemRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: {} }),
      );
    });
  });

  describe('approve', () => {
    it('404s on a missing request', async () => {
      prisma.itemRequest.findUnique.mockResolvedValue(null);
      await expect(service.approve('admin1', 'nope', {})).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('409s when the request is not PENDING', async () => {
      prisma.itemRequest.findUnique.mockResolvedValue({ ...PENDING_REQ, status: 'CANCELLED' });
      await expect(service.approve('admin1', 'r1', {})).rejects.toBeInstanceOf(
        ConflictException,
      );
    });

    it('creates the Item and marks the request APPROVED in one transaction, then notifies the supplier', async () => {
      prisma.itemRequest.findUnique.mockResolvedValue({ ...PENDING_REQ });
      prisma.category.findUnique.mockResolvedValue({ id: 'c1' });
      prisma.item.create.mockResolvedValue({ id: 'item9', name: 'Gearless Machine' });
      prisma.itemRequest.update.mockResolvedValue({
        ...PENDING_REQ,
        status: 'APPROVED',
        resultingItemId: 'item9',
      });

      const result = await service.approve('admin1', 'r1', {});

      expect(prisma.$transaction).toHaveBeenCalled();
      expect(prisma.item.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ name: 'Gearless Machine', categoryId: 'c1' }),
        }),
      );
      expect(prisma.itemRequest.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'r1' },
          data: expect.objectContaining({
            status: 'APPROVED',
            resultingItemId: 'item9',
            reviewedById: 'admin1',
          }),
        }),
      );
      expect(notifications.create).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'ITEM_REQUEST_REVIEWED', traderId: 'tp1' }),
      );
      expect(result.status).toBe('APPROVED');
    });

    it('applies admin overrides (and validates an overridden category)', async () => {
      prisma.itemRequest.findUnique.mockResolvedValue({ ...PENDING_REQ });
      prisma.category.findUnique.mockResolvedValue({ id: 'c2' });
      prisma.item.create.mockResolvedValue({ id: 'item9' });
      prisma.itemRequest.update.mockResolvedValue({ ...PENDING_REQ, status: 'APPROVED' });

      await service.approve('admin1', 'r1', { name: 'Fixed Name', categoryId: 'c2' });

      expect(prisma.category.findUnique).toHaveBeenCalledWith({ where: { id: 'c2' } });
      expect(prisma.item.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ name: 'Fixed Name', categoryId: 'c2' }),
        }),
      );
    });

    it('404s when an overridden category does not exist', async () => {
      prisma.itemRequest.findUnique.mockResolvedValue({ ...PENDING_REQ });
      prisma.category.findUnique.mockResolvedValue(null);
      await expect(
        service.approve('admin1', 'r1', { categoryId: 'ghost' }),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.item.create).not.toHaveBeenCalled();
    });
  });

  describe('merge', () => {
    it('404s when the target item does not exist', async () => {
      prisma.itemRequest.findUnique.mockResolvedValue({ ...PENDING_REQ });
      prisma.item.findUnique.mockResolvedValue(null);
      await expect(service.merge('admin1', 'r1', { itemId: 'ghost' })).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('409s when the request is not PENDING', async () => {
      prisma.itemRequest.findUnique.mockResolvedValue({ ...PENDING_REQ, status: 'REJECTED' });
      await expect(service.merge('admin1', 'r1', { itemId: 'i1' })).rejects.toBeInstanceOf(
        ConflictException,
      );
    });

    it('links the request to the existing item and notifies the supplier', async () => {
      prisma.itemRequest.findUnique.mockResolvedValue({ ...PENDING_REQ });
      prisma.item.findUnique.mockResolvedValue({ id: 'i1', name: 'Existing' });
      prisma.itemRequest.update.mockResolvedValue({
        ...PENDING_REQ,
        status: 'MERGED',
        resultingItemId: 'i1',
      });

      const result = await service.merge('admin1', 'r1', { itemId: 'i1' });

      expect(prisma.itemRequest.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'r1' },
          data: expect.objectContaining({
            status: 'MERGED',
            resultingItemId: 'i1',
            reviewedById: 'admin1',
          }),
        }),
      );
      expect(notifications.create).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'ITEM_REQUEST_REVIEWED', traderId: 'tp1' }),
      );
      expect(result.status).toBe('MERGED');
    });
  });

  describe('reject', () => {
    it('409s when the request is not PENDING', async () => {
      prisma.itemRequest.findUnique.mockResolvedValue({ ...PENDING_REQ, status: 'MERGED' });
      await expect(
        service.reject('admin1', 'r1', { reason: 'duplicate' }),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('stores the reason and notifies the supplier', async () => {
      prisma.itemRequest.findUnique.mockResolvedValue({ ...PENDING_REQ });
      prisma.itemRequest.update.mockResolvedValue({
        ...PENDING_REQ,
        status: 'REJECTED',
        rejectionReason: 'No demand',
      });

      const result = await service.reject('admin1', 'r1', { reason: 'No demand' });

      expect(prisma.itemRequest.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'r1' },
          data: expect.objectContaining({
            status: 'REJECTED',
            rejectionReason: 'No demand',
            reviewedById: 'admin1',
          }),
        }),
      );
      expect(notifications.create).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'ITEM_REQUEST_REVIEWED', traderId: 'tp1' }),
      );
      expect(result.status).toBe('REJECTED');
    });
  });
});
```

- [ ] **Step 2: Run it to make sure it fails**

Run (from `backend/`): `npx jest src/item-requests --verbose`
Expected: FAIL — `Cannot find module './item-requests.service'`.

- [ ] **Step 3: Implement the service** `backend/src/item-requests/item-requests.service.ts`

```typescript
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { NotificationsService } from "../notifications/notifications.service";
import { CreateItemRequestDto } from "./dto/create-item-request.dto";
import { ApproveItemRequestDto } from "./dto/approve-item-request.dto";
import { MergeItemRequestDto } from "./dto/merge-item-request.dto";
import { RejectItemRequestDto } from "./dto/reject-item-request.dto";

@Injectable()
export class ItemRequestsService {
  constructor(
    private prisma: PrismaService,
    private notifications: NotificationsService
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

    const request = await this.prisma.itemRequest.create({
      data: {
        supplierId: profile.id,
        name: dto.name,
        nameAr: dto.nameAr,
        description: dto.description,
        descriptionAr: dto.descriptionAr,
        categoryId: dto.categoryId,
        categoryNote: dto.categoryNote,
        brand: dto.brand,
        specifications: dto.specifications,
        images: dto.images,
      },
      include: { category: true },
    });

    // Admin notification: neither userId nor traderId set
    await this.notifications.create({
      type: "ITEM_REQUEST_SUBMITTED",
      title: "New item request",
      message: `Supplier requested a new catalog item: ${dto.name}`,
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
    return this.prisma.itemRequest.update({
      where: { id },
      data: { status: "CANCELLED" },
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

    const updated = await this.prisma.$transaction(async (tx) => {
      const item = await tx.item.create({
        data: {
          name: dto.name ?? request.name,
          nameAr: dto.nameAr ?? request.nameAr,
          description: dto.description ?? request.description,
          descriptionAr: dto.descriptionAr ?? request.descriptionAr,
          categoryId,
          brand: dto.brand ?? request.brand,
          specifications: dto.specifications ?? request.specifications ?? undefined,
          images: dto.images ?? request.images ?? undefined,
        },
      });
      return tx.itemRequest.update({
        where: { id },
        data: {
          status: "APPROVED",
          resultingItemId: item.id,
          reviewedById: adminUserId,
          reviewedAt: new Date(),
        },
        include: { resultingItem: true },
      });
    });

    await this.notifications.create({
      traderId: request.supplierId,
      type: "ITEM_REQUEST_REVIEWED",
      title: "Item request approved",
      message: `Your item request "${request.name}" was approved. You can now add your listing.`,
      link: "/dashboard/listings",
      metadata: { itemRequestId: id, itemId: updated.resultingItemId },
    });

    return updated;
  }

  async merge(adminUserId: string, id: string, dto: MergeItemRequestDto) {
    const request = await this.getPendingRequest(id);

    const item = await this.prisma.item.findUnique({
      where: { id: dto.itemId },
    });
    if (!item) {
      throw new NotFoundException("Item not found");
    }

    const updated = await this.prisma.itemRequest.update({
      where: { id },
      data: {
        status: "MERGED",
        resultingItemId: item.id,
        reviewedById: adminUserId,
        reviewedAt: new Date(),
      },
      include: { resultingItem: true },
    });

    await this.notifications.create({
      traderId: request.supplierId,
      type: "ITEM_REQUEST_REVIEWED",
      title: "Item request merged",
      message: `"${request.name}" already exists in the catalog as "${item.name}". You can add your listing to it.`,
      link: "/dashboard/listings",
      metadata: { itemRequestId: id, itemId: item.id },
    });

    return updated;
  }

  async reject(adminUserId: string, id: string, dto: RejectItemRequestDto) {
    const request = await this.getPendingRequest(id);

    const updated = await this.prisma.itemRequest.update({
      where: { id },
      data: {
        status: "REJECTED",
        rejectionReason: dto.reason,
        reviewedById: adminUserId,
        reviewedAt: new Date(),
      },
    });

    await this.notifications.create({
      traderId: request.supplierId,
      type: "ITEM_REQUEST_REVIEWED",
      title: "Item request rejected",
      message: `Your item request "${request.name}" was rejected: ${dto.reason}`,
      link: "/dashboard/item-requests",
      metadata: { itemRequestId: id },
    });

    return updated;
  }
}
```

- [ ] **Step 4: Run the tests and make sure they pass**

Run: `npx jest src/item-requests --verbose`
Expected: PASS, all tests green.

- [ ] **Step 5: Commit**

```bash
git add backend/src/item-requests
git commit -m "feat(item-requests): service with TDD unit coverage"
```

---

### Task 4: Controller + module wiring

**Files:**
- Create: `backend/src/item-requests/item-requests.controller.ts`
- Create: `backend/src/item-requests/item-requests.module.ts`
- Modify: `backend/src/app.module.ts` (import + register the module)

- [ ] **Step 1: Create the controller** — note the trader GET routes (`mine`, `similar`) come before nothing parameterized at GET level, but keep them above any future `:id` route anyway.

```typescript
import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { ItemRequestsService } from "./item-requests.service";
import { CreateItemRequestDto } from "./dto/create-item-request.dto";
import { ApproveItemRequestDto } from "./dto/approve-item-request.dto";
import { MergeItemRequestDto } from "./dto/merge-item-request.dto";
import { RejectItemRequestDto } from "./dto/reject-item-request.dto";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { Roles } from "../common/decorators/roles.decorator";
import { CurrentUser } from "../common/decorators/current-user.decorator";

@ApiTags("Item Requests")
@Controller("item-requests")
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class ItemRequestsController {
  constructor(private readonly itemRequestsService: ItemRequestsService) {}

  // ---- Trader endpoints ----

  @Post()
  @Roles("TRADER")
  @ApiOperation({ summary: "Request a new catalog item" })
  create(@CurrentUser("id") userId: string, @Body() dto: CreateItemRequestDto) {
    return this.itemRequestsService.create(userId, dto);
  }

  @Get("mine")
  @Roles("TRADER")
  @ApiOperation({ summary: "List my item requests" })
  findMine(@CurrentUser("id") userId: string) {
    return this.itemRequestsService.findMine(userId);
  }

  @Get("similar")
  @Roles("TRADER")
  @ApiOperation({ summary: "Find existing items similar to a query (duplicate detection)" })
  findSimilar(@CurrentUser("id") userId: string, @Query("q") q: string) {
    return this.itemRequestsService.findSimilarItems(userId, q);
  }

  @Patch(":id/cancel")
  @Roles("TRADER")
  @ApiOperation({ summary: "Cancel my pending item request" })
  cancel(@CurrentUser("id") userId: string, @Param("id") id: string) {
    return this.itemRequestsService.cancel(userId, id);
  }

  // ---- Admin endpoints ----

  @Get()
  @Roles("ADMIN")
  @ApiOperation({ summary: "List item requests (optionally filtered by status)" })
  findAll(@Query("status") status?: string) {
    return this.itemRequestsService.findAllForAdmin(status);
  }

  @Patch(":id/approve")
  @Roles("ADMIN")
  @ApiOperation({ summary: "Approve: create the catalog item (with optional field overrides)" })
  approve(
    @CurrentUser("id") adminUserId: string,
    @Param("id") id: string,
    @Body() dto: ApproveItemRequestDto
  ) {
    return this.itemRequestsService.approve(adminUserId, id, dto);
  }

  @Patch(":id/merge")
  @Roles("ADMIN")
  @ApiOperation({ summary: "Merge: link the request to an existing catalog item" })
  merge(
    @CurrentUser("id") adminUserId: string,
    @Param("id") id: string,
    @Body() dto: MergeItemRequestDto
  ) {
    return this.itemRequestsService.merge(adminUserId, id, dto);
  }

  @Patch(":id/reject")
  @Roles("ADMIN")
  @ApiOperation({ summary: "Reject the request with a reason" })
  reject(
    @CurrentUser("id") adminUserId: string,
    @Param("id") id: string,
    @Body() dto: RejectItemRequestDto
  ) {
    return this.itemRequestsService.reject(adminUserId, id, dto);
  }
}
```

- [ ] **Step 2: Create the module** `backend/src/item-requests/item-requests.module.ts`

```typescript
import { Module } from "@nestjs/common";
import { ItemRequestsController } from "./item-requests.controller";
import { ItemRequestsService } from "./item-requests.service";
import { NotificationsModule } from "../notifications/notifications.module";

@Module({
  imports: [NotificationsModule],
  controllers: [ItemRequestsController],
  providers: [ItemRequestsService],
})
export class ItemRequestsModule {}
```

Check first that `backend/src/notifications/notifications.module.ts` exports `NotificationsService`; if it does not, add `exports: [NotificationsService]` there (other modules likely already rely on this — verify with `grep -rn "NotificationsModule" backend/src --include=*.module.ts`).

- [ ] **Step 3: Register in `backend/src/app.module.ts`** — add the import and append `ItemRequestsModule` to the `imports` array, following the pattern of the existing entries (e.g. right after the supplier-listings/items modules):

```typescript
import { ItemRequestsModule } from "./item-requests/item-requests.module";
// ... inside @Module({ imports: [ ..., ItemRequestsModule ] })
```

- [ ] **Step 4: Verify it compiles and existing tests still pass**

Run: `npx tsc --noEmit -p tsconfig.json && npm test 2>&1 | tail -5`
Expected: type-check clean; all unit suites pass.

- [ ] **Step 5: Commit**

```bash
git add backend/src/item-requests backend/src/app.module.ts backend/src/notifications
git commit -m "feat(item-requests): controller, module, app wiring"
```

---

### Task 5: E2E tests (real MySQL test DB)

**Files:**
- Create: `backend/test/e2e/item-requests.e2e-spec.ts`

Prereq: test DB up — `npm run test:db:up` (MySQL on 3307; the e2e global setup runs `prisma db push` automatically, which applies the new table/enum).

- [ ] **Step 1: Write the e2e spec**

```typescript
import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createCategory, createItem } from '../helpers/fixtures';

const P = '/api/v1';
const NIL = '00000000-0000-0000-0000-000000000000';

describe('Item Requests (e2e)', () => {
  let app: INestApplication;
  let admin: TestActor;
  let traderA: TestActor;
  let traderB: TestActor;
  let customer: TestActor;
  let categoryId: string;
  let existingItemId: string;

  beforeAll(async () => {
    app = await createTestApp();
    const prisma = getPrisma(app);
    await truncateAll(prisma);
    admin = await createActor(app, 'ADMIN');
    traderA = await createActor(app, 'TRADER');
    traderB = await createActor(app, 'TRADER');
    customer = await createActor(app, 'CUSTOMER');
    const category = await createCategory(prisma);
    categoryId = category.id;
    const item = await createItem(prisma, {
      name: 'Gearless Traction Machine',
      brand: 'Montanari',
      categoryId,
    });
    existingItemId = item.id;
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  const validBody = () => ({
    name: 'Door Operator VVVF',
    nameAr: 'مشغل أبواب',
    categoryId,
    brand: 'Fermator',
    categoryNote: 'might need a Door Systems category',
  });

  describe('POST /item-requests (trader)', () => {
    it('401 without a token', async () => {
      await http().post(`${P}/item-requests`).send(validBody()).expect(401);
    });

    it('403 for customers and admins', async () => {
      await http().post(`${P}/item-requests`).set(auth(customer)).send(validBody()).expect(403);
      await http().post(`${P}/item-requests`).set(auth(admin)).send(validBody()).expect(403);
    });

    it('400 without a name or category', async () => {
      await http()
        .post(`${P}/item-requests`)
        .set(auth(traderA))
        .send({ categoryId })
        .expect(400);
      await http()
        .post(`${P}/item-requests`)
        .set(auth(traderA))
        .send({ name: 'X-thing' })
        .expect(400);
    });

    it('404 for a non-existent category', async () => {
      await http()
        .post(`${P}/item-requests`)
        .set(auth(traderA))
        .send({ ...validBody(), categoryId: NIL })
        .expect(404);
    });

    it('201 creates a PENDING request and an admin notification', async () => {
      const res = await http()
        .post(`${P}/item-requests`)
        .set(auth(traderA))
        .send(validBody())
        .expect(201);
      expect(res.body.status).toBe('PENDING');
      expect(res.body.supplierId).toBe(traderA.traderProfileId);

      const prisma = getPrisma(app);
      const notif = await prisma.notification.findFirst({
        where: { type: 'ITEM_REQUEST_SUBMITTED', userId: null, traderId: null },
      });
      expect(notif).toBeTruthy();
    });
  });

  describe('GET /item-requests/mine + IDOR', () => {
    it("returns only the caller's requests", async () => {
      const res = await http().get(`${P}/item-requests/mine`).set(auth(traderA)).expect(200);
      expect(res.body.length).toBeGreaterThan(0);
      for (const r of res.body) {
        expect(r.supplierId).toBe(traderA.traderProfileId);
      }

      const resB = await http().get(`${P}/item-requests/mine`).set(auth(traderB)).expect(200);
      expect(resB.body).toHaveLength(0);
    });
  });

  describe('GET /item-requests/similar', () => {
    it('400 for a too-short query', async () => {
      await http().get(`${P}/item-requests/similar?q=a`).set(auth(traderA)).expect(400);
    });

    it('matches by name and by brand', async () => {
      const byName = await http()
        .get(`${P}/item-requests/similar?q=Gearless`)
        .set(auth(traderA))
        .expect(200);
      expect(byName.body.map((i: any) => i.id)).toContain(existingItemId);

      const byBrand = await http()
        .get(`${P}/item-requests/similar?q=Montanari`)
        .set(auth(traderA))
        .expect(200);
      expect(byBrand.body.map((i: any) => i.id)).toContain(existingItemId);
    });
  });

  describe('PATCH /item-requests/:id/cancel', () => {
    let requestId: string;

    beforeAll(async () => {
      const res = await http()
        .post(`${P}/item-requests`)
        .set(auth(traderA))
        .send({ ...validBody(), name: 'Cancellable Widget' })
        .expect(201);
      requestId = res.body.id;
    });

    it("403 cancelling another trader's request (IDOR)", async () => {
      await http().patch(`${P}/item-requests/${requestId}/cancel`).set(auth(traderB)).expect(403);
    });

    it('200 cancels own pending request, then 409 on a second cancel', async () => {
      const res = await http()
        .patch(`${P}/item-requests/${requestId}/cancel`)
        .set(auth(traderA))
        .expect(200);
      expect(res.body.status).toBe('CANCELLED');

      await http().patch(`${P}/item-requests/${requestId}/cancel`).set(auth(traderA)).expect(409);
    });
  });

  describe('GET /item-requests (admin)', () => {
    it('403 for traders', async () => {
      await http().get(`${P}/item-requests`).set(auth(traderA)).expect(403);
    });

    it('200 lists requests with supplier info, filterable by status', async () => {
      const res = await http()
        .get(`${P}/item-requests?status=PENDING`)
        .set(auth(admin))
        .expect(200);
      expect(res.body.length).toBeGreaterThan(0);
      for (const r of res.body) {
        expect(r.status).toBe('PENDING');
        expect(r.supplier).toBeTruthy();
        expect(r.category).toBeTruthy();
      }
    });
  });

  describe('approve / merge / reject lifecycle', () => {
    const submit = async (name: string) => {
      const res = await http()
        .post(`${P}/item-requests`)
        .set(auth(traderA))
        .send({ ...validBody(), name })
        .expect(201);
      return res.body.id as string;
    };

    it('approve: creates the Item, links it, notifies the supplier; admin override applied', async () => {
      const id = await submit('Approvable Encoder');
      const res = await http()
        .patch(`${P}/item-requests/${id}/approve`)
        .set(auth(admin))
        .send({ name: 'Encoder (corrected)' })
        .expect(200);

      expect(res.body.status).toBe('APPROVED');
      expect(res.body.resultingItemId).toBeTruthy();

      const prisma = getPrisma(app);
      const item = await prisma.item.findUnique({ where: { id: res.body.resultingItemId } });
      expect(item?.name).toBe('Encoder (corrected)');

      const notif = await prisma.notification.findFirst({
        where: { type: 'ITEM_REQUEST_REVIEWED', traderId: traderA.traderProfileId },
      });
      expect(notif).toBeTruthy();

      // second decision on the same request → 409
      await http()
        .patch(`${P}/item-requests/${id}/reject`)
        .set(auth(admin))
        .send({ reason: 'late' })
        .expect(409);
    });

    it('merge: links to an existing item; 404 for a ghost item', async () => {
      const id = await submit('Mergeable Machine');
      await http()
        .patch(`${P}/item-requests/${id}/merge`)
        .set(auth(admin))
        .send({ itemId: NIL })
        .expect(404);

      const res = await http()
        .patch(`${P}/item-requests/${id}/merge`)
        .set(auth(admin))
        .send({ itemId: existingItemId })
        .expect(200);
      expect(res.body.status).toBe('MERGED');
      expect(res.body.resultingItemId).toBe(existingItemId);
    });

    it('reject: requires a reason and stores it', async () => {
      const id = await submit('Rejectable Gadget');
      await http()
        .patch(`${P}/item-requests/${id}/reject`)
        .set(auth(admin))
        .send({})
        .expect(400);

      const res = await http()
        .patch(`${P}/item-requests/${id}/reject`)
        .set(auth(admin))
        .send({ reason: 'Out of marketplace scope' })
        .expect(200);
      expect(res.body.status).toBe('REJECTED');
      expect(res.body.rejectionReason).toBe('Out of marketplace scope');
    });

    it('admin decision endpoints are 403 for traders', async () => {
      const id = await submit('Forbidden Probe');
      await http()
        .patch(`${P}/item-requests/${id}/approve`)
        .set(auth(traderA))
        .send({})
        .expect(403);
    });
  });
});
```

- [ ] **Step 2: Run the new e2e suite**

Run: `npm run test:db:up && npx jest --config ./test/jest-e2e.json item-requests --verbose`
Expected: PASS. (If the auth helper's `auth()` signature differs — check `backend/test/helpers/auth.helper.ts` — adjust `.set(auth(actor))` to match how `categories.e2e-spec.ts` uses it.)

- [ ] **Step 3: Run the FULL e2e suite to catch regressions**

Run: `npm run test:e2e 2>&1 | tail -6`
Expected: all suites pass (~1004+ tests).

- [ ] **Step 4: Commit**

```bash
git add backend/test/e2e/item-requests.e2e-spec.ts
git commit -m "test(item-requests): e2e lifecycle, roles, IDOR coverage"
```

---

### Task 6: Trader frontend — request page + duplicate detection

**Files:**
- Modify: `frontend-trader/lib/api/client.ts` (add methods; also confirm a categories getter exists — if not, add one)
- Modify: `frontend-trader/lib/i18n/translations.ts` (nav key + new `itemRequests` section, both locales)
- Modify: `frontend-trader/components/layout/Sidebar.tsx` (nav item)
- Create: `frontend-trader/app/dashboard/item-requests/page.tsx`
- Modify: `frontend-trader/app/dashboard/listings/page.tsx` (entry-point button)

- [ ] **Step 1: Add API client methods** to `frontend-trader/lib/api/client.ts` (inside the class, near the listings methods):

```typescript
  // ---- Item Requests ----
  async getMyItemRequests() {
    const response = await this.client.get("/item-requests/mine");
    return response.data;
  }

  async createItemRequest(data: {
    name: string;
    nameAr?: string;
    description?: string;
    descriptionAr?: string;
    categoryId: string;
    categoryNote?: string;
    brand?: string;
    images?: string[];
  }) {
    const response = await this.client.post("/item-requests", data);
    return response.data;
  }

  async cancelItemRequest(id: string) {
    const response = await this.client.patch(`/item-requests/${id}/cancel`);
    return response.data;
  }

  async getSimilarItems(q: string) {
    const response = await this.client.get("/item-requests/similar", {
      params: { q },
    });
    return response.data;
  }
```

Also check the client for an existing categories getter (`grep -n "categories" frontend-trader/lib/api/client.ts`). If missing, add:

```typescript
  async getCategories() {
    const response = await this.client.get("/categories");
    return response.data;
  }
```

- [ ] **Step 2: Add translations** in `frontend-trader/lib/i18n/translations.ts`. In **both** `ar` and `en` objects: add `itemRequests: '...'` to the `nav` section, and a new top-level `itemRequests` section:

```typescript
  // ar
  nav: { /* existing keys... */ itemRequests: 'طلبات الأصناف' },
  itemRequests: {
    title: 'طلبات إضافة أصناف',
    subtitle: 'اطلب إضافة منتجات غير موجودة في الكتالوج',
    requestNew: 'طلب صنف جديد',
    name: 'اسم الصنف (إنجليزي)',
    nameAr: 'اسم الصنف (عربي)',
    description: 'الوصف',
    category: 'الفئة',
    categoryNote: 'ملاحظة عن الفئة (اختياري)',
    categoryNotePlaceholder: 'مثال: محتاج فئة جديدة باسم...',
    brand: 'الماركة',
    submit: 'إرسال الطلب',
    cancel: 'إلغاء',
    cancelRequest: 'سحب الطلب',
    similarFound: 'أصناف مشابهة موجودة بالفعل — أضف عرضك عليها بدلاً من طلب جديد:',
    addListingInstead: 'أضف عرضك على هذا الصنف',
    status: 'الحالة',
    statusPending: 'قيد المراجعة',
    statusApproved: 'تمت الموافقة',
    statusMerged: 'موجود بالفعل (تم الدمج)',
    statusRejected: 'مرفوض',
    statusCancelled: 'ملغي',
    rejectionReason: 'سبب الرفض',
    viewItem: 'عرض الصنف',
    empty: 'لا توجد طلبات بعد',
    submitted: 'تم إرسال الطلب بنجاح',
    cancelled: 'تم سحب الطلب',
    requiredFields: 'اسم الصنف والفئة مطلوبان',
  },

  // en
  nav: { /* existing keys... */ itemRequests: 'Item Requests' },
  itemRequests: {
    title: 'Item Requests',
    subtitle: 'Request products that are not in the catalog yet',
    requestNew: 'Request New Item',
    name: 'Item name (English)',
    nameAr: 'Item name (Arabic)',
    description: 'Description',
    category: 'Category',
    categoryNote: 'Category note (optional)',
    categoryNotePlaceholder: 'e.g. needs a new category called...',
    brand: 'Brand',
    submit: 'Submit Request',
    cancel: 'Cancel',
    cancelRequest: 'Withdraw Request',
    similarFound: 'Similar items already exist — add your listing instead:',
    addListingInstead: 'Add your listing to this item',
    status: 'Status',
    statusPending: 'Pending Review',
    statusApproved: 'Approved',
    statusMerged: 'Already exists (merged)',
    statusRejected: 'Rejected',
    statusCancelled: 'Cancelled',
    rejectionReason: 'Rejection reason',
    viewItem: 'View item',
    empty: 'No requests yet',
    submitted: 'Request submitted successfully',
    cancelled: 'Request withdrawn',
    requiredFields: 'Item name and category are required',
  },
```

Match the exact existing key style of the file (check whether sections use flat strings as above — adjust to the file's actual shape).

- [ ] **Step 3: Add the sidebar nav item** in `frontend-trader/components/layout/Sidebar.tsx` — append to `navigationItems` after the `listings` entry:

```typescript
    {
      key: 'itemRequests',
      href: '/dashboard/item-requests',
      icon: PackagePlus,
    },
```

and add `PackagePlus` to the existing `lucide-react` import.

- [ ] **Step 4: Create the page** `frontend-trader/app/dashboard/item-requests/page.tsx`

```tsx
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import {
  Loader2,
  PackagePlus,
  Plus,
  Search,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { apiClient } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n/context";

interface Category {
  id: string;
  name: string;
  nameAr?: string | null;
  children?: Category[];
}

interface SimilarItem {
  id: string;
  name: string;
  nameAr?: string | null;
  brand?: string | null;
  category?: { name: string; nameAr?: string | null };
}

interface ItemRequest {
  id: string;
  name: string;
  nameAr?: string | null;
  brand?: string | null;
  status: "PENDING" | "APPROVED" | "MERGED" | "REJECTED" | "CANCELLED";
  rejectionReason?: string | null;
  resultingItemId?: string | null;
  category?: { name: string; nameAr?: string | null };
  createdAt: string;
}

const statusVariant: Record<ItemRequest["status"], string> = {
  PENDING: "bg-orange-500",
  APPROVED: "bg-green-600",
  MERGED: "bg-blue-500",
  REJECTED: "bg-red-500",
  CANCELLED: "bg-gray-400",
};

export default function ItemRequestsPage() {
  const { t, locale } = useI18n();
  const [requests, setRequests] = useState<ItemRequest[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [similar, setSimilar] = useState<SimilarItem[]>([]);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [form, setForm] = useState({
    name: "",
    nameAr: "",
    description: "",
    categoryId: "",
    categoryNote: "",
    brand: "",
  });

  const statusLabel = (s: ItemRequest["status"]) =>
    ({
      PENDING: t.itemRequests.statusPending,
      APPROVED: t.itemRequests.statusApproved,
      MERGED: t.itemRequests.statusMerged,
      REJECTED: t.itemRequests.statusRejected,
      CANCELLED: t.itemRequests.statusCancelled,
    })[s];

  const loadData = useCallback(async () => {
    try {
      const [reqs, cats] = await Promise.all([
        apiClient.getMyItemRequests(),
        apiClient.getCategories(),
      ]);
      setRequests(reqs);
      setCategories(cats);
    } catch (error: any) {
      toast.error(error?.response?.data?.message || t.common.error);
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Duplicate detection: debounce the name field against /item-requests/similar
  const onNameChange = (value: string) => {
    setForm((f) => ({ ...f, name: value }));
    if (searchTimer.current) clearTimeout(searchTimer.current);
    if (value.trim().length < 2) {
      setSimilar([]);
      return;
    }
    searchTimer.current = setTimeout(async () => {
      try {
        const items = await apiClient.getSimilarItems(value.trim());
        setSimilar(items);
      } catch {
        setSimilar([]);
      }
    }, 400);
  };

  const handleSubmit = async () => {
    if (!form.name.trim() || !form.categoryId) {
      toast.error(t.itemRequests.requiredFields);
      return;
    }
    setSubmitting(true);
    try {
      await apiClient.createItemRequest({
        name: form.name.trim(),
        nameAr: form.nameAr.trim() || undefined,
        description: form.description.trim() || undefined,
        categoryId: form.categoryId,
        categoryNote: form.categoryNote.trim() || undefined,
        brand: form.brand.trim() || undefined,
      });
      toast.success(t.itemRequests.submitted);
      setShowForm(false);
      setForm({ name: "", nameAr: "", description: "", categoryId: "", categoryNote: "", brand: "" });
      setSimilar([]);
      await loadData();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || t.common.error);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async (id: string) => {
    setCancellingId(id);
    try {
      await apiClient.cancelItemRequest(id);
      toast.success(t.itemRequests.cancelled);
      await loadData();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || t.common.error);
    } finally {
      setCancellingId(null);
    }
  };

  const catName = (c?: { name: string; nameAr?: string | null }) =>
    !c ? "" : locale === "ar" && c.nameAr ? c.nameAr : c.name;

  const flatCategories: Category[] = categories.flatMap((c) => [c, ...(c.children || [])]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">{t.itemRequests.title}</h1>
          <p className="text-muted-foreground">{t.itemRequests.subtitle}</p>
        </div>
        <Button onClick={() => setShowForm((v) => !v)}>
          <Plus className="h-4 w-4 me-2" />
          {t.itemRequests.requestNew}
        </Button>
      </div>

      {showForm && (
        <Card>
          <CardHeader>
            <CardTitle>{t.itemRequests.requestNew}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="text-sm font-medium">{t.itemRequests.name} *</label>
                <Input value={form.name} onChange={(e) => onNameChange(e.target.value)} />
              </div>
              <div>
                <label className="text-sm font-medium">{t.itemRequests.nameAr}</label>
                <Input
                  value={form.nameAr}
                  onChange={(e) => setForm((f) => ({ ...f, nameAr: e.target.value }))}
                  dir="rtl"
                />
              </div>
              <div>
                <label className="text-sm font-medium">{t.itemRequests.category} *</label>
                <select
                  className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
                  value={form.categoryId}
                  onChange={(e) => setForm((f) => ({ ...f, categoryId: e.target.value }))}
                >
                  <option value="">—</option>
                  {flatCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {catName(c)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-sm font-medium">{t.itemRequests.brand}</label>
                <Input
                  value={form.brand}
                  onChange={(e) => setForm((f) => ({ ...f, brand: e.target.value }))}
                />
              </div>
              <div className="md:col-span-2">
                <label className="text-sm font-medium">{t.itemRequests.description}</label>
                <textarea
                  className="w-full min-h-[80px] rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                />
              </div>
              <div className="md:col-span-2">
                <label className="text-sm font-medium">{t.itemRequests.categoryNote}</label>
                <Input
                  placeholder={t.itemRequests.categoryNotePlaceholder}
                  value={form.categoryNote}
                  onChange={(e) => setForm((f) => ({ ...f, categoryNote: e.target.value }))}
                />
              </div>
            </div>

            {similar.length > 0 && (
              <div className="rounded-md border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-3 space-y-2">
                <p className="text-sm font-medium flex items-center gap-2">
                  <Search className="h-4 w-4" />
                  {t.itemRequests.similarFound}
                </p>
                {similar.map((item) => (
                  <div key={item.id} className="flex items-center justify-between text-sm">
                    <span>
                      {locale === "ar" && item.nameAr ? item.nameAr : item.name}
                      {item.brand ? ` — ${item.brand}` : ""}
                      {item.category ? ` (${catName(item.category)})` : ""}
                    </span>
                    <Link href={`/dashboard/listings?itemId=${item.id}`}>
                      <Button variant="outline" size="sm">
                        {t.itemRequests.addListingInstead}
                      </Button>
                    </Link>
                  </div>
                ))}
              </div>
            )}

            <div className="flex gap-2">
              <Button onClick={handleSubmit} disabled={submitting}>
                {submitting && <Loader2 className="h-4 w-4 me-2 animate-spin" />}
                {t.itemRequests.submit}
              </Button>
              <Button variant="outline" onClick={() => setShowForm(false)}>
                {t.itemRequests.cancel}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {requests.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <PackagePlus className="h-12 w-12 text-muted-foreground mb-3" />
            <p className="text-muted-foreground">{t.itemRequests.empty}</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {requests.map((req) => (
            <Card key={req.id}>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
                <div className="min-w-0">
                  <p className="font-medium">
                    {locale === "ar" && req.nameAr ? req.nameAr : req.name}
                    {req.brand ? ` — ${req.brand}` : ""}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {catName(req.category)} ·{" "}
                    {new Date(req.createdAt).toLocaleDateString(locale === "ar" ? "ar-EG" : "en-US")}
                  </p>
                  {req.status === "REJECTED" && req.rejectionReason && (
                    <p className="text-sm text-red-600 mt-1">
                      {t.itemRequests.rejectionReason}: {req.rejectionReason}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Badge className={statusVariant[req.status]}>{statusLabel(req.status)}</Badge>
                  {(req.status === "APPROVED" || req.status === "MERGED") &&
                    req.resultingItemId && (
                      <Link href={`/dashboard/listings?itemId=${req.resultingItemId}`}>
                        <Button variant="outline" size="sm">
                          {t.itemRequests.addListingInstead}
                        </Button>
                      </Link>
                    )}
                  {req.status === "PENDING" && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={cancellingId === req.id}
                      onClick={() => handleCancel(req.id)}
                    >
                      {cancellingId === req.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <XCircle className="h-4 w-4 me-1" />
                      )}
                      {t.itemRequests.cancelRequest}
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
```

Adjust imports/props to the app's actual shadcn component exports if they differ (check a neighboring page like `app/dashboard/listings/page.tsx` and reuse its exact imports). If the listings page does not support an `itemId` query param, keep the link as plain `/dashboard/listings` — do not build new listing-creation UI in this task.

- [ ] **Step 5: Entry-point button** in `frontend-trader/app/dashboard/listings/page.tsx` — next to the existing "add listing" button in the header, add:

```tsx
<Link href="/dashboard/item-requests">
  <Button variant="outline">
    <PackagePlus className="h-4 w-4 me-2" />
    {t.itemRequests.requestNew}
  </Button>
</Link>
```

(plus the `PackagePlus` and `Link` imports if missing).

- [ ] **Step 6: Type-check**

Run (from `frontend-trader/`): `npx tsc --noEmit`
Expected: clean.

- [ ] **Step 7: Commit**

```bash
git add frontend-trader
git commit -m "feat(trader): item-requests page with duplicate detection + nav"
```

---

### Task 7: Admin frontend — review queue

**Files:**
- Modify: `frontend-admin/lib/api/client.ts` (add methods)
- Modify: `frontend-admin/app/dashboard/layout.tsx` (nav item)
- Create: `frontend-admin/app/dashboard/item-requests/page.tsx`

- [ ] **Step 1: Add API client methods** to `frontend-admin/lib/api/client.ts`:

```typescript
  // ---- Item Requests ----
  async getItemRequests(status?: string) {
    const response = await this.client.get("/item-requests", {
      params: status ? { status } : {},
    });
    return response.data;
  }

  async approveItemRequest(
    id: string,
    overrides: {
      name?: string;
      nameAr?: string;
      description?: string;
      descriptionAr?: string;
      categoryId?: string;
      brand?: string;
    } = {}
  ) {
    const response = await this.client.patch(`/item-requests/${id}/approve`, overrides);
    return response.data;
  }

  async mergeItemRequest(id: string, itemId: string) {
    const response = await this.client.patch(`/item-requests/${id}/merge`, { itemId });
    return response.data;
  }

  async rejectItemRequest(id: string, reason: string) {
    const response = await this.client.patch(`/item-requests/${id}/reject`, { reason });
    return response.data;
  }
```

- [ ] **Step 2: Add the nav item** in `frontend-admin/app/dashboard/layout.tsx` — append to the `navigation` array after the Items entry:

```typescript
  { name: "Item Requests", href: "/dashboard/item-requests", icon: PackagePlus, key: "item-requests" },
```

with `PackagePlus` added to the `lucide-react` import.

- [ ] **Step 3: Create the page** `frontend-admin/app/dashboard/item-requests/page.tsx`

```tsx
"use client";

import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { CheckCircle, Loader2, Merge, PackagePlus, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { apiClient } from "@/lib/api/client";

interface Category {
  id: string;
  name: string;
  children?: Category[];
}

interface CatalogItem {
  id: string;
  name: string;
  brand?: string | null;
}

interface ItemRequest {
  id: string;
  name: string;
  nameAr?: string | null;
  description?: string | null;
  descriptionAr?: string | null;
  brand?: string | null;
  categoryId: string;
  categoryNote?: string | null;
  status: "PENDING" | "APPROVED" | "MERGED" | "REJECTED" | "CANCELLED";
  rejectionReason?: string | null;
  resultingItemId?: string | null;
  createdAt: string;
  category?: { id: string; name: string };
  supplier?: { id: string; companyName?: string | null; user?: { name?: string; email?: string } };
}

const statusColors: Record<string, string> = {
  PENDING: "bg-orange-500",
  APPROVED: "bg-green-600",
  MERGED: "bg-blue-500",
  REJECTED: "bg-red-500",
  CANCELLED: "bg-gray-400",
};

const STATUSES = ["PENDING", "APPROVED", "MERGED", "REJECTED", "CANCELLED"] as const;

type ActionMode = { type: "approve" | "merge" | "reject"; request: ItemRequest } | null;

export default function AdminItemRequestsPage() {
  const [requests, setRequests] = useState<ItemRequest[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("PENDING");
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState(false);
  const [mode, setMode] = useState<ActionMode>(null);

  // approve-mode editable fields
  const [edit, setEdit] = useState({ name: "", nameAr: "", brand: "", categoryId: "" });
  // merge-mode picker
  const [mergeItemId, setMergeItemId] = useState("");
  const [itemFilter, setItemFilter] = useState("");
  // reject-mode reason
  const [reason, setReason] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [reqs, cats, allItems] = await Promise.all([
        apiClient.getItemRequests(statusFilter || undefined),
        apiClient.getCategories(),
        apiClient.getItems(),
      ]);
      setRequests(reqs);
      setCategories(cats);
      setItems(allItems);
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Failed to load item requests");
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const openAction = (type: "approve" | "merge" | "reject", request: ItemRequest) => {
    setMode({ type, request });
    setEdit({
      name: request.name,
      nameAr: request.nameAr || "",
      brand: request.brand || "",
      categoryId: request.categoryId,
    });
    setMergeItemId("");
    setItemFilter("");
    setReason("");
  };

  const runAction = async () => {
    if (!mode) return;
    setActing(true);
    try {
      if (mode.type === "approve") {
        await apiClient.approveItemRequest(mode.request.id, {
          name: edit.name.trim() || undefined,
          nameAr: edit.nameAr.trim() || undefined,
          brand: edit.brand.trim() || undefined,
          categoryId: edit.categoryId || undefined,
        });
        toast.success("Request approved — item created");
      } else if (mode.type === "merge") {
        if (!mergeItemId) {
          toast.error("Pick the existing item to merge into");
          setActing(false);
          return;
        }
        await apiClient.mergeItemRequest(mode.request.id, mergeItemId);
        toast.success("Request merged into existing item");
      } else {
        if (!reason.trim()) {
          toast.error("Rejection reason is required");
          setActing(false);
          return;
        }
        await apiClient.rejectItemRequest(mode.request.id, reason.trim());
        toast.success("Request rejected");
      }
      setMode(null);
      await load();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Action failed");
    } finally {
      setActing(false);
    }
  };

  const flatCategories: Category[] = categories.flatMap((c) => [c, ...(c.children || [])]);
  const filteredItems = itemFilter.trim()
    ? items.filter((i) =>
        `${i.name} ${i.brand || ""}`.toLowerCase().includes(itemFilter.toLowerCase())
      )
    : items;

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Item Requests</h1>
          <p className="text-muted-foreground">Supplier-proposed catalog items awaiting review</p>
        </div>
        <select
          className="h-10 rounded-md border border-input bg-background px-3 text-sm"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">All statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {requests.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <PackagePlus className="h-12 w-12 text-muted-foreground mb-3" />
            <p className="text-muted-foreground">No item requests</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {requests.map((req) => (
            <Card key={req.id}>
              <CardContent className="py-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-medium">
                      {req.name}
                      {req.nameAr ? ` / ${req.nameAr}` : ""}
                      {req.brand ? ` — ${req.brand}` : ""}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {req.category?.name} · {req.supplier?.companyName || req.supplier?.user?.name}{" "}
                      · {new Date(req.createdAt).toLocaleString()}
                    </p>
                    {req.description && <p className="text-sm mt-1">{req.description}</p>}
                    {req.categoryNote && (
                      <p className="text-sm text-amber-700 mt-1">
                        Category note: {req.categoryNote}
                      </p>
                    )}
                    {req.rejectionReason && (
                      <p className="text-sm text-red-600 mt-1">Rejected: {req.rejectionReason}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge className={statusColors[req.status]}>{req.status}</Badge>
                    {req.status === "PENDING" && (
                      <>
                        <Button size="sm" onClick={() => openAction("approve", req)}>
                          <CheckCircle className="h-4 w-4 mr-1" /> Approve
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => openAction("merge", req)}>
                          <Merge className="h-4 w-4 mr-1" /> Merge
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => openAction("reject", req)}
                        >
                          <XCircle className="h-4 w-4 mr-1" /> Reject
                        </Button>
                      </>
                    )}
                  </div>
                </div>

                {mode?.request.id === req.id && (
                  <div className="rounded-md border p-4 space-y-3 bg-muted/30">
                    {mode.type === "approve" && (
                      <div className="grid gap-3 md:grid-cols-2">
                        <div>
                          <label className="text-sm font-medium">Name (EN)</label>
                          <Input
                            value={edit.name}
                            onChange={(e) => setEdit((s) => ({ ...s, name: e.target.value }))}
                          />
                        </div>
                        <div>
                          <label className="text-sm font-medium">Name (AR)</label>
                          <Input
                            dir="rtl"
                            value={edit.nameAr}
                            onChange={(e) => setEdit((s) => ({ ...s, nameAr: e.target.value }))}
                          />
                        </div>
                        <div>
                          <label className="text-sm font-medium">Brand</label>
                          <Input
                            value={edit.brand}
                            onChange={(e) => setEdit((s) => ({ ...s, brand: e.target.value }))}
                          />
                        </div>
                        <div>
                          <label className="text-sm font-medium">Category</label>
                          <select
                            className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
                            value={edit.categoryId}
                            onChange={(e) =>
                              setEdit((s) => ({ ...s, categoryId: e.target.value }))
                            }
                          >
                            {flatCategories.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    )}

                    {mode.type === "merge" && (
                      <div className="space-y-2">
                        <label className="text-sm font-medium">Merge into existing item</label>
                        <Input
                          placeholder="Filter items..."
                          value={itemFilter}
                          onChange={(e) => setItemFilter(e.target.value)}
                        />
                        <select
                          className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
                          value={mergeItemId}
                          onChange={(e) => setMergeItemId(e.target.value)}
                        >
                          <option value="">— pick item —</option>
                          {filteredItems.slice(0, 50).map((i) => (
                            <option key={i.id} value={i.id}>
                              {i.name}
                              {i.brand ? ` — ${i.brand}` : ""}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {mode.type === "reject" && (
                      <div>
                        <label className="text-sm font-medium">Rejection reason *</label>
                        <textarea
                          className="w-full min-h-[80px] rounded-md border border-input bg-background px-3 py-2 text-sm"
                          value={reason}
                          onChange={(e) => setReason(e.target.value)}
                        />
                      </div>
                    )}

                    <div className="flex gap-2">
                      <Button size="sm" onClick={runAction} disabled={acting}>
                        {acting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                        Confirm {mode.type}
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => setMode(null)}>
                        Cancel
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
```

Check that `apiClient.getItems()` and `apiClient.getCategories()` exist in the admin client (`grep -n "getItems\|getCategories" frontend-admin/lib/api/client.ts`) — the items page already uses both, so they should. If `Merge` is not exported by the installed lucide-react version, use `GitMerge` instead.

- [ ] **Step 4: Type-check**

Run (from `frontend-admin/`): `npx tsc --noEmit`
Expected: clean.

- [ ] **Step 5: Commit**

```bash
git add frontend-admin
git commit -m "feat(admin): item-requests review queue (approve/merge/reject)"
```

---

### Task 8: Full verification

- [ ] **Step 1: Backend** — from `backend/`: `npm test 2>&1 | tail -4` then `npm run test:e2e 2>&1 | tail -6`
Expected: all unit + e2e suites pass.

- [ ] **Step 2: Frontends** — `npx tsc --noEmit` in `frontend-trader/` and `frontend-admin/`.
Expected: clean.

- [ ] **Step 3: Lint** the new backend files: from `backend/`: `npx eslint src/item-requests --fix`

- [ ] **Step 4: Final commit** of anything outstanding, then report status. Do NOT merge — finishing the branch is a separate decision (superpowers:finishing-a-development-branch).

---

## Deferred (do NOT implement now)

- Excel import: turning `Item not found` rows into draft requests.
- Structured new-category proposals (covered by `categoryNote`).
- Auto-creating the supplier listing on approval (user chose manual).
- Sidebar pending-count badge for admin (the admin notifications bell already surfaces new requests; add the badge later if asked).
