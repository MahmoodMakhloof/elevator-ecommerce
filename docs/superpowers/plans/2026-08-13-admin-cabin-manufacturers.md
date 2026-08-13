# Admin Cabin Factory Management Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let an admin create, edit, activate, verify and delete cabin factories from the admin dashboard, and stop unquotable factories from reaching the storefront.

**Architecture:** A new `CabinManufacturersAdminService` in the existing cabin module holds admin reads and the delete guard, delegating creation to `AuthService.registerCabinManufacturer` and profile writes to `TradersService.updateByAdmin`. One shared module, `cabin-visibility.ts`, owns the "is this factory publicly listable" rule, consumed by both the public Prisma filter and the admin read that explains why a factory is hidden. Three new admin pages mirror the existing trader pages.

**Tech Stack:** NestJS 10 + Prisma (MySQL), Jest for backend unit and e2e tests, Next.js 16 App Router + shadcn/ui for `frontend-admin`.

## Global Constraints

- Admin never writes a factory's catalog or pricing. Materials, floors, door styles and the pricing profile stay `@Roles('CABIN_MANUFACTURER')`; admin reads them only.
- Every new route lives on the existing `@Controller('admin/cabin')` and inherits `@UseGuards(JwtAuthGuard, RolesGuard)` + `@Roles('ADMIN')`. Do not add per-route guards.
- Any route addressing a factory by id must 404 when that id is not a cabin manufacturer, so trader ids cannot be driven through cabin routes.
- Public visibility requires all of: `isCabinManufacturer && isActive && isVerified && cabinPricingProfile.isActive`.
- Deletion is refused with 409 when the factory has any `CabinOrder` or `CabinDesign`.
- No Prisma migration. No change to order, deposit-escrow or commission paths.
- Run backend tests from `backend/`: `npx jest <path>`. Frontend typecheck: `cd frontend-admin && npx tsc --noEmit`.

---

### Task 1: Visibility rule module

**Files:**
- Create: `backend/src/cabin/cabin-visibility.ts`
- Test: `backend/src/cabin/cabin-visibility.spec.ts`

**Interfaces:**
- Consumes: nothing.
- Produces: `PUBLIC_MANUFACTURER_WHERE` (Prisma `TraderProfileWhereInput`), `ManufacturerVisibilityState` interface `{ isActive: boolean; isVerified: boolean; hasActivePricing: boolean }`, `visibilityBlockers(state: ManufacturerVisibilityState): string[]`, `isPubliclyVisible(state: ManufacturerVisibilityState): boolean`.

- [ ] **Step 1: Write the failing test**

`backend/src/cabin/cabin-visibility.spec.ts`:

```ts
import {
  PUBLIC_MANUFACTURER_WHERE,
  isPubliclyVisible,
  visibilityBlockers,
} from './cabin-visibility';

describe('cabin visibility', () => {
  const visible = { isActive: true, isVerified: true, hasActivePricing: true };

  it('lists a factory only when active, verified and priced', () => {
    expect(isPubliclyVisible(visible)).toBe(true);
    expect(visibilityBlockers(visible)).toEqual([]);
  });

  it('names every failing condition', () => {
    expect(visibilityBlockers({ ...visible, isActive: false })).toEqual(['deactivated']);
    expect(visibilityBlockers({ ...visible, isVerified: false })).toEqual(['not verified']);
    expect(visibilityBlockers({ ...visible, hasActivePricing: false })).toEqual([
      'no active pricing profile',
    ]);
    expect(
      visibilityBlockers({ isActive: false, isVerified: false, hasActivePricing: false }),
    ).toEqual(['deactivated', 'not verified', 'no active pricing profile']);
  });

  it('exposes a prisma filter matching the same rule', () => {
    expect(PUBLIC_MANUFACTURER_WHERE).toEqual({
      isCabinManufacturer: true,
      isActive: true,
      isVerified: true,
      cabinPricingProfile: { is: { isActive: true } },
    });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && npx jest src/cabin/cabin-visibility.spec.ts`
Expected: FAIL — `Cannot find module './cabin-visibility'`

- [ ] **Step 3: Write minimal implementation**

`backend/src/cabin/cabin-visibility.ts`:

```ts
import { Prisma } from '@prisma/client';

/**
 * A cabin factory reaches the storefront only when a customer could actually
 * get a quote from it. Without the pricing check, a factory appears on
 * /design-cabin and fails at quote time with "has not configured cabin pricing
 * yet"; without the verified check, admin has no publish step.
 */
export interface ManufacturerVisibilityState {
  isActive: boolean;
  isVerified: boolean;
  hasActivePricing: boolean;
}

export const PUBLIC_MANUFACTURER_WHERE: Prisma.TraderProfileWhereInput = {
  isCabinManufacturer: true,
  isActive: true,
  isVerified: true,
  cabinPricingProfile: { is: { isActive: true } },
};

export function visibilityBlockers(state: ManufacturerVisibilityState): string[] {
  const blockers: string[] = [];
  if (!state.isActive) blockers.push('deactivated');
  if (!state.isVerified) blockers.push('not verified');
  if (!state.hasActivePricing) blockers.push('no active pricing profile');
  return blockers;
}

export function isPubliclyVisible(state: ManufacturerVisibilityState): boolean {
  return visibilityBlockers(state).length === 0;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend && npx jest src/cabin/cabin-visibility.spec.ts`
Expected: PASS, 3 tests

- [ ] **Step 5: Commit**

```bash
git add backend/src/cabin/cabin-visibility.ts backend/src/cabin/cabin-visibility.spec.ts
git commit -m "feat(cabin): rule for when a factory is publicly listable"
```

---

### Task 2: Gate the public catalog reads

**Files:**
- Modify: `backend/src/cabin/cabin-catalog.service.ts` (`listManufacturers`, `getManufacturer`, `getCatalog`)
- Test: `backend/src/cabin/cabin-catalog.service.spec.ts` (existing suite; update two assertions)

**Interfaces:**
- Consumes: `PUBLIC_MANUFACTURER_WHERE` from Task 1.
- Produces: no signature change — the three methods keep their names and return shapes.

- [ ] **Step 1: Update the existing tests to the new rule**

In `backend/src/cabin/cabin-catalog.service.spec.ts`, replace the `listManufacturers` assertion inside `describe('public reads')`:

```ts
    it('listManufacturers only lists verified, priced, active factories', async () => {
      prisma.traderProfile.findMany.mockResolvedValue([{ id: manufacturerId }]);
      await service.listManufacturers();
      const arg = prisma.traderProfile.findMany.mock.calls[0][0];
      expect(arg.where).toEqual({
        isCabinManufacturer: true,
        isActive: true,
        isVerified: true,
        cabinPricingProfile: { is: { isActive: true } },
      });
      expect(arg.orderBy).toEqual({ rating: 'desc' });
    });

    it('getManufacturer applies the same public filter', async () => {
      prisma.traderProfile.findFirst.mockResolvedValue({ id: manufacturerId });
      await service.getManufacturer(manufacturerId);
      const arg = prisma.traderProfile.findFirst.mock.calls[0][0];
      expect(arg.where).toEqual({
        id: manufacturerId,
        isCabinManufacturer: true,
        isActive: true,
        isVerified: true,
        cabinPricingProfile: { is: { isActive: true } },
      });
    });
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend && npx jest src/cabin/cabin-catalog.service.spec.ts`
Expected: FAIL — received `where` is `{ isCabinManufacturer: true, isActive: true }`

- [ ] **Step 3: Apply the filter in the service**

In `backend/src/cabin/cabin-catalog.service.ts`, add the import:

```ts
import { PUBLIC_MANUFACTURER_WHERE } from './cabin-visibility';
```

Then replace the three `where` clauses:

```ts
  async listManufacturers() {
    const manufacturers = await this.prisma.traderProfile.findMany({
      where: PUBLIC_MANUFACTURER_WHERE,
      select: {
        ...MANUFACTURER_PUBLIC_SELECT,
        cabinPricingProfile: { select: { currency: true, leadTimeDays: true, basePrice: true } },
      },
      orderBy: { rating: 'desc' },
    });
    return manufacturers;
  }

  async getManufacturer(id: string) {
    const m = await this.prisma.traderProfile.findFirst({
      where: { id, ...PUBLIC_MANUFACTURER_WHERE },
      select: {
        ...MANUFACTURER_PUBLIC_SELECT,
        cabinPricingProfile: true,
      },
    });
    if (!m) throw new NotFoundException('Cabin manufacturer not found');
    return m;
  }
```

and in `getCatalog`, the manufacturer lookup:

```ts
    const manufacturer = await this.prisma.traderProfile.findFirst({
      where: { id: manufacturerId, ...PUBLIC_MANUFACTURER_WHERE },
      select: MANUFACTURER_PUBLIC_SELECT,
    });
```

- [ ] **Step 4: Run the cabin unit tests**

Run: `cd backend && npx jest src/cabin`
Expected: PASS — every cabin spec green

- [ ] **Step 5: Commit**

```bash
git add backend/src/cabin/cabin-catalog.service.ts backend/src/cabin/cabin-catalog.service.spec.ts
git commit -m "feat(cabin): hide factories that cannot quote from the storefront"
```

---

### Task 3: Admin read service (list + detail)

**Files:**
- Create: `backend/src/cabin/cabin-manufacturers-admin.service.ts`
- Create: `backend/src/cabin/cabin-manufacturers-admin.service.spec.ts`
- Modify: `backend/src/cabin/cabin.module.ts`

**Interfaces:**
- Consumes: `visibilityBlockers`, `isPubliclyVisible` from Task 1.
- Produces: `CabinManufacturersAdminService` with `list(search?: string)` and `getOne(id: string)`. `list` resolves to rows shaped `{ id, companyName, companySlug, city, governorate, isActive, isVerified, hasPricing, publiclyVisible, visibilityBlockers, counts: { materials, floorOptions, doorStyles, orders }, user: { id, name, email, phone }, createdAt }`. `getOne` resolves to `{ ...row, pricing, catalog: { materials, floorOptions, doorStyles }, recentOrders }`.

- [ ] **Step 1: Write the failing test**

`backend/src/cabin/cabin-manufacturers-admin.service.spec.ts`:

```ts
import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { CabinManufacturersAdminService } from './cabin-manufacturers-admin.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from '../auth/auth.service';
import { TradersService } from '../traders/traders.service';
import { createMockPrisma, MockPrisma } from '../../test/helpers/prisma.mock';

describe('CabinManufacturersAdminService', () => {
  let service: CabinManufacturersAdminService;
  let prisma: MockPrisma;
  const authService = { registerCabinManufacturer: jest.fn() };
  const tradersService = { updateByAdmin: jest.fn() };

  const row = {
    id: 'mfg-1',
    companyName: 'Cabin Co',
    companySlug: 'cabin-co',
    city: 'Cairo',
    governorate: 'Cairo',
    isActive: true,
    isVerified: false,
    createdAt: new Date('2026-01-01'),
    user: { id: 'u-1', name: 'Owner', email: 'owner@example.com', phone: '0100' },
    cabinPricingProfile: { isActive: true },
    _count: { cabinMaterials: 3, cabinFloorOptions: 1, cabinDoorStyles: 2, cabinOrders: 0 },
  };

  beforeEach(async () => {
    prisma = createMockPrisma([
      'traderProfile',
      'cabinMaterial',
      'cabinFloorOption',
      'cabinDoorStyle',
      'cabinPricingProfile',
      'cabinOrder',
      'cabinDesign',
      'user',
    ]);
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CabinManufacturersAdminService,
        { provide: PrismaService, useValue: prisma },
        { provide: AuthService, useValue: authService },
        { provide: TradersService, useValue: tradersService },
      ],
    }).compile();
    service = module.get(CabinManufacturersAdminService);
  });

  describe('list', () => {
    it('includes inactive and unverified factories and computes visibility', async () => {
      prisma.traderProfile.findMany.mockResolvedValue([row]);

      const result = await service.list();

      const arg = prisma.traderProfile.findMany.mock.calls[0][0];
      expect(arg.where).toEqual({ isCabinManufacturer: true });
      expect(result[0]).toMatchObject({
        id: 'mfg-1',
        hasPricing: true,
        publiclyVisible: false,
        visibilityBlockers: ['not verified'],
        counts: { materials: 3, floorOptions: 1, doorStyles: 2, orders: 0 },
      });
    });

    it('searches company name and account email', async () => {
      prisma.traderProfile.findMany.mockResolvedValue([]);

      await service.list('cairo');

      const arg = prisma.traderProfile.findMany.mock.calls[0][0];
      expect(arg.where).toEqual({
        isCabinManufacturer: true,
        OR: [
          { companyName: { contains: 'cairo' } },
          { user: { email: { contains: 'cairo' } } },
        ],
      });
    });
  });

  describe('getOne', () => {
    it('404s when the id is not a cabin manufacturer', async () => {
      prisma.traderProfile.findFirst.mockResolvedValue(null);
      await expect(service.getOne('trader-1')).rejects.toThrow(NotFoundException);
    });

    it('returns catalog, pricing and recent orders', async () => {
      prisma.traderProfile.findFirst.mockResolvedValue({
        ...row,
        cabinMaterials: [{ id: 'mat-1' }],
        cabinFloorOptions: [{ id: 'floor-1' }],
        cabinDoorStyles: [{ id: 'door-1' }],
        cabinOrders: [{ id: 'order-1' }],
      });

      const result = await service.getOne('mfg-1');

      expect(result.catalog).toEqual({
        materials: [{ id: 'mat-1' }],
        floorOptions: [{ id: 'floor-1' }],
        doorStyles: [{ id: 'door-1' }],
      });
      expect(result.recentOrders).toEqual([{ id: 'order-1' }]);
      expect(result.pricing).toEqual({ isActive: true });
      expect(result.visibilityBlockers).toEqual(['not verified']);
    });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && npx jest src/cabin/cabin-manufacturers-admin.service.spec.ts`
Expected: FAIL — `Cannot find module './cabin-manufacturers-admin.service'`

- [ ] **Step 3: Write the service**

`backend/src/cabin/cabin-manufacturers-admin.service.ts`:

```ts
import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from '../auth/auth.service';
import { TradersService } from '../traders/traders.service';
import { isPubliclyVisible, visibilityBlockers } from './cabin-visibility';

const USER_SELECT = { id: true, name: true, email: true, phone: true } as const;

const COUNT_SELECT = {
  cabinMaterials: true,
  cabinFloorOptions: true,
  cabinDoorStyles: true,
  cabinOrders: true,
} as const;

/**
 * Admin-side management of cabin factories. Unlike the public catalog service,
 * every read here includes deactivated and unverified factories — those are the
 * ones an admin needs to see and fix.
 */
@Injectable()
export class CabinManufacturersAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authService: AuthService,
    private readonly tradersService: TradersService,
  ) {}

  async list(search?: string) {
    const where: Prisma.TraderProfileWhereInput = {
      isCabinManufacturer: true,
      ...(search
        ? {
            OR: [
              { companyName: { contains: search } },
              { user: { email: { contains: search } } },
            ],
          }
        : {}),
    };

    const rows = await this.prisma.traderProfile.findMany({
      where,
      include: {
        user: { select: USER_SELECT },
        cabinPricingProfile: { select: { isActive: true, currency: true, leadTimeDays: true } },
        _count: { select: COUNT_SELECT },
      },
      orderBy: { createdAt: 'desc' },
    });

    return rows.map((row) => this.toRow(row));
  }

  async getOne(id: string) {
    const row = await this.prisma.traderProfile.findFirst({
      where: { id, isCabinManufacturer: true },
      include: {
        user: { select: USER_SELECT },
        cabinPricingProfile: true,
        _count: { select: COUNT_SELECT },
        cabinMaterials: { orderBy: [{ kind: 'asc' }, { sortOrder: 'asc' }] },
        cabinFloorOptions: { orderBy: { sortOrder: 'asc' } },
        cabinDoorStyles: { orderBy: { sortOrder: 'asc' } },
        cabinOrders: { orderBy: { createdAt: 'desc' }, take: 20 },
      },
    });
    if (!row) throw new NotFoundException('Cabin manufacturer not found');

    return {
      ...this.toRow(row),
      pricing: row.cabinPricingProfile ?? null,
      catalog: {
        materials: row.cabinMaterials,
        floorOptions: row.cabinFloorOptions,
        doorStyles: row.cabinDoorStyles,
      },
      recentOrders: row.cabinOrders,
    };
  }

  private toRow(row: any) {
    const state = {
      isActive: row.isActive,
      isVerified: row.isVerified,
      hasActivePricing: Boolean(row.cabinPricingProfile?.isActive),
    };
    return {
      id: row.id,
      companyName: row.companyName,
      companySlug: row.companySlug,
      description: row.description ?? null,
      commercialRecord: row.commercialRecord ?? null,
      taxId: row.taxId ?? null,
      phone: row.phone ?? null,
      address: row.address ?? null,
      city: row.city ?? null,
      governorate: row.governorate ?? null,
      isActive: row.isActive,
      isVerified: row.isVerified,
      hasPricing: state.hasActivePricing,
      publiclyVisible: isPubliclyVisible(state),
      visibilityBlockers: visibilityBlockers(state),
      counts: {
        materials: row._count?.cabinMaterials ?? 0,
        floorOptions: row._count?.cabinFloorOptions ?? 0,
        doorStyles: row._count?.cabinDoorStyles ?? 0,
        orders: row._count?.cabinOrders ?? 0,
      },
      user: row.user,
      createdAt: row.createdAt,
    };
  }
}
```

- [ ] **Step 4: Register the service and its dependencies**

In `backend/src/cabin/cabin.module.ts`, add the imports and provider:

```ts
import { AuthModule } from '../auth/auth.module';
import { TradersModule } from '../traders/traders.module';
import { CabinManufacturersAdminService } from './cabin-manufacturers-admin.service';
```

```ts
  imports: [PrismaModule, CommissionsModule, AuthModule, TradersModule],
```

and add `CabinManufacturersAdminService` to the `providers` array.

- [ ] **Step 5: Run the tests**

Run: `cd backend && npx jest src/cabin`
Expected: PASS — including the 4 new admin-service tests

- [ ] **Step 6: Commit**

```bash
git add backend/src/cabin/cabin-manufacturers-admin.service.ts backend/src/cabin/cabin-manufacturers-admin.service.spec.ts backend/src/cabin/cabin.module.ts
git commit -m "feat(cabin): admin reads for cabin factories"
```

---

### Task 4: Admin writes (create, update, guarded delete)

**Files:**
- Create: `backend/src/cabin/dto/admin-cabin-manufacturer.dto.ts`
- Modify: `backend/src/cabin/cabin-manufacturers-admin.service.ts`
- Modify: `backend/src/cabin/cabin-manufacturers-admin.service.spec.ts`

**Interfaces:**
- Consumes: `AuthService.registerCabinManufacturer(dto: RegisterTraderDto)` → `{ user, traderProfile, token }`; `TradersService.updateByAdmin(id, data)`.
- Produces: `UpdateCabinManufacturerDto`; service methods `create(dto: RegisterTraderDto)`, `update(id: string, dto: UpdateCabinManufacturerDto)`, `remove(id: string)`.

- [ ] **Step 1: Write the failing tests**

Append inside the top-level `describe` in `backend/src/cabin/cabin-manufacturers-admin.service.spec.ts`:

```ts
  describe('create', () => {
    it('delegates to the register flow and never returns the token', async () => {
      authService.registerCabinManufacturer.mockResolvedValue({
        user: { id: 'u-1', email: 'owner@example.com' },
        traderProfile: { id: 'mfg-1' },
        token: 'a.jwt.value',
      });

      const dto = {
        name: 'Owner',
        email: 'owner@example.com',
        password: 'password123',
        phone: '0100',
        companyName: 'Cabin Co',
      } as any;

      const result = await service.create(dto);

      expect(authService.registerCabinManufacturer).toHaveBeenCalledWith(dto);
      expect(result).toEqual({
        user: { id: 'u-1', email: 'owner@example.com' },
        traderProfile: { id: 'mfg-1' },
      });
      expect((result as any).token).toBeUndefined();
    });
  });

  describe('update', () => {
    it('404s when the id is not a cabin manufacturer', async () => {
      prisma.traderProfile.findFirst.mockResolvedValue(null);
      await expect(service.update('trader-1', { isActive: false })).rejects.toThrow(
        NotFoundException,
      );
      expect(tradersService.updateByAdmin).not.toHaveBeenCalled();
    });

    it('delegates to the trader admin update', async () => {
      prisma.traderProfile.findFirst.mockResolvedValue({ id: 'mfg-1' });
      tradersService.updateByAdmin.mockResolvedValue({ id: 'mfg-1', isVerified: true });

      await service.update('mfg-1', { isVerified: true });

      expect(tradersService.updateByAdmin).toHaveBeenCalledWith('mfg-1', { isVerified: true });
    });
  });

  describe('remove', () => {
    it('refuses to delete a factory that has orders or designs', async () => {
      prisma.traderProfile.findFirst.mockResolvedValue({ id: 'mfg-1', userId: 'u-1' });
      prisma.cabinOrder.count.mockResolvedValue(2);
      prisma.cabinDesign.count.mockResolvedValue(1);

      await expect(service.remove('mfg-1')).rejects.toThrow(ConflictException);
      expect(prisma.user.delete).not.toHaveBeenCalled();
    });

    it('deletes the account when nothing references it', async () => {
      prisma.traderProfile.findFirst.mockResolvedValue({ id: 'mfg-1', userId: 'u-1' });
      prisma.cabinOrder.count.mockResolvedValue(0);
      prisma.cabinDesign.count.mockResolvedValue(0);
      prisma.user.delete.mockResolvedValue({ id: 'u-1' });

      const result = await service.remove('mfg-1');

      expect(prisma.user.delete).toHaveBeenCalledWith({ where: { id: 'u-1' } });
      expect(result).toEqual({ deleted: true });
    });
  });
```

Add `ConflictException` to the `@nestjs/common` import at the top of the spec.

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend && npx jest src/cabin/cabin-manufacturers-admin.service.spec.ts`
Expected: FAIL — `service.create is not a function`

- [ ] **Step 3: Write the update DTO**

`backend/src/cabin/dto/admin-cabin-manufacturer.dto.ts`:

```ts
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsString } from 'class-validator';

/**
 * The global pipe runs with implicit conversion, which turns the string
 * "false" into `true`. Parse the two boolean spellings explicitly instead.
 */
const booleanish = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.toLowerCase() === 'true' : value;

/** Admin-editable fields on a cabin factory. Catalog and pricing are excluded on purpose. */
export class UpdateCabinManufacturerDto {
  @ApiPropertyOptional({ example: 'مصنع الكبائن' })
  @IsOptional()
  @IsString()
  companyName?: string;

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
  commercialRecord?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  taxId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  address?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  city?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  governorate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  logo?: string;

  @ApiPropertyOptional({ description: 'Deactivated factories disappear from the storefront' })
  @IsOptional()
  // Implicit conversion turns the string "false" into true; booleanish parses it correctly.
  @Transform(booleanish)
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ description: 'Publish switch: unverified factories are never listed' })
  @IsOptional()
  @Transform(booleanish)
  @IsBoolean()
  isVerified?: boolean;
}
```

- [ ] **Step 4: Add the write methods to the service**

Extend the `@nestjs/common` import with `ConflictException`, add:

```ts
import { RegisterTraderDto } from '../auth/dto/register-trader.dto';
import { UpdateCabinManufacturerDto } from './dto/admin-cabin-manufacturer.dto';
```

and append these methods to `CabinManufacturersAdminService`:

```ts
  /**
   * Creating a factory is the same operation a public signup performs, so it
   * goes through AuthService rather than duplicating the user + profile write.
   * The JWT that flow mints belongs to the factory, not to the admin calling
   * this, so it is dropped here.
   */
  async create(dto: RegisterTraderDto) {
    const { token, ...rest } = await this.authService.registerCabinManufacturer(dto);
    return rest;
  }

  async update(id: string, dto: UpdateCabinManufacturerDto) {
    await this.requireManufacturer(id);
    return this.tradersService.updateByAdmin(id, dto);
  }

  /**
   * Orders and designs carry money and history, so a factory that has any is
   * never deleted — deactivate it instead. With none, deleting the User
   * cascades to the profile and every catalog row.
   */
  async remove(id: string) {
    const profile = await this.requireManufacturer(id);

    const [orders, designs] = await Promise.all([
      this.prisma.cabinOrder.count({ where: { manufacturerId: id } }),
      this.prisma.cabinDesign.count({ where: { manufacturerId: id } }),
    ]);
    if (orders > 0 || designs > 0) {
      throw new ConflictException(
        `Cannot delete this factory: ${orders} order(s) and ${designs} design(s) reference it. Deactivate it instead.`,
      );
    }

    await this.prisma.user.delete({ where: { id: profile.userId } });
    return { deleted: true };
  }

  private async requireManufacturer(id: string) {
    const profile = await this.prisma.traderProfile.findFirst({
      where: { id, isCabinManufacturer: true },
      select: { id: true, userId: true },
    });
    if (!profile) throw new NotFoundException('Cabin manufacturer not found');
    return profile;
  }
```

- [ ] **Step 5: Run the tests**

Run: `cd backend && npx jest src/cabin`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add backend/src/cabin/cabin-manufacturers-admin.service.ts backend/src/cabin/cabin-manufacturers-admin.service.spec.ts backend/src/cabin/dto/admin-cabin-manufacturer.dto.ts
git commit -m "feat(cabin): admin create, update and guarded delete for factories"
```

---

### Task 5: Admin routes

**Files:**
- Modify: `backend/src/cabin/cabin-admin.controller.ts`
- Test: `backend/test/e2e/cabin-admin.e2e-spec.ts`

**Interfaces:**
- Consumes: every `CabinManufacturersAdminService` method from Tasks 3-4.
- Produces: `GET|POST /admin/cabin/manufacturers`, `GET|PATCH|DELETE /admin/cabin/manufacturers/:id`.

- [ ] **Step 1: Write the failing e2e tests**

Append a new `describe` block inside the top-level describe of `backend/test/e2e/cabin-admin.e2e-spec.ts`:

```ts
  describe('manufacturer management', () => {
    it('lists factories that the public API hides', async () => {
      const hidden = await seedCabinManufacturer(prisma, { isVerified: false });

      const adminList = await request(app.getHttpServer())
        .get(`${P}/admin/cabin/manufacturers`)
        .set(auth(admin))
        .expect(200);
      const publicList = await request(app.getHttpServer())
        .get(`${P}/cabin/manufacturers`)
        .expect(200);

      const adminIds = adminList.body.map((m: any) => m.id);
      const publicIds = publicList.body.map((m: any) => m.id);
      expect(adminIds).toContain(hidden.manufacturerId);
      expect(publicIds).not.toContain(hidden.manufacturerId);

      const row = adminList.body.find((m: any) => m.id === hidden.manufacturerId);
      expect(row.publiclyVisible).toBe(false);
      expect(row.visibilityBlockers).toContain('not verified');
    });

    it('creates a factory, which appears publicly once verified', async () => {
      const email = `factory-${Date.now()}@test.local`;
      const created = await request(app.getHttpServer())
        .post(`${P}/admin/cabin/manufacturers`)
        .set(auth(admin))
        .send({
          name: 'Factory Owner',
          email,
          password: 'password123',
          phone: '01000000000',
          companyName: `Factory ${Date.now()}`,
        })
        .expect(201);

      expect(created.body.token).toBeUndefined();
      const id = created.body.traderProfile.id;

      // No pricing profile yet, so it stays hidden even after verifying.
      await request(app.getHttpServer())
        .patch(`${P}/admin/cabin/manufacturers/${id}`)
        .set(auth(admin))
        .send({ isVerified: true })
        .expect(200);

      const beforePricing = await request(app.getHttpServer())
        .get(`${P}/admin/cabin/manufacturers/${id}`)
        .set(auth(admin))
        .expect(200);
      expect(beforePricing.body.publiclyVisible).toBe(false);
      expect(beforePricing.body.visibilityBlockers).toContain('no active pricing profile');

      await prisma.cabinPricingProfile.create({ data: { manufacturerId: id } });

      const afterPricing = await request(app.getHttpServer())
        .get(`${P}/admin/cabin/manufacturers/${id}`)
        .set(auth(admin))
        .expect(200);
      expect(afterPricing.body.publiclyVisible).toBe(true);

      const publicList = await request(app.getHttpServer())
        .get(`${P}/cabin/manufacturers`)
        .expect(200);
      expect(publicList.body.map((m: any) => m.id)).toContain(id);
    });

    it('404s for a trader id and 409s when orders exist', async () => {
      await request(app.getHttpServer())
        .get(`${P}/admin/cabin/manufacturers/${NIL}`)
        .set(auth(admin))
        .expect(404);

      await request(app.getHttpServer())
        .delete(`${P}/admin/cabin/manufacturers/${mfgA.manufacturerId}`)
        .set(auth(admin))
        .expect(409);
    });

    it('rejects non-admin callers', async () => {
      await request(app.getHttpServer())
        .get(`${P}/admin/cabin/manufacturers`)
        .set(auth(customer))
        .expect(403);
      await request(app.getHttpServer()).get(`${P}/admin/cabin/manufacturers`).expect(401);
    });
  });
```

- [ ] **Step 2: Run the e2e suite to verify it fails**

Run: `cd backend && npm run test:db:up && npx jest --config ./test/jest-e2e.json cabin-admin`
Expected: FAIL — 404s on the new routes

- [ ] **Step 3: Add the routes**

In `backend/src/cabin/cabin-admin.controller.ts`, extend the `@nestjs/common` import with `Post` and `Delete`, add:

```ts
import { RegisterTraderDto } from '../auth/dto/register-trader.dto';
import { CabinManufacturersAdminService } from './cabin-manufacturers-admin.service';
import { UpdateCabinManufacturerDto } from './dto/admin-cabin-manufacturer.dto';
```

Inject the service in the constructor:

```ts
    private readonly manufacturersService: CabinManufacturersAdminService,
```

Replace the existing `listManufacturers` route and add the rest:

```ts
  @Get('manufacturers')
  @ApiOperation({ summary: 'List cabin factories, including hidden and unverified ones' })
  listManufacturers(@Query('search') search?: string) {
    return this.manufacturersService.list(search);
  }

  @Get('manufacturers/:id')
  @ApiOperation({ summary: 'Get one cabin factory with catalog, pricing and recent orders' })
  getManufacturer(@Param('id', ParseUUIDPipe) id: string) {
    return this.manufacturersService.getOne(id);
  }

  @Post('manufacturers')
  @ApiOperation({ summary: 'Create a cabin factory account' })
  createManufacturer(@Body() dto: RegisterTraderDto) {
    return this.manufacturersService.create(dto);
  }

  @Patch('manufacturers/:id')
  @ApiOperation({ summary: 'Update a cabin factory profile or status' })
  updateManufacturer(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCabinManufacturerDto,
  ) {
    return this.manufacturersService.update(id, dto);
  }

  @Delete('manufacturers/:id')
  @ApiOperation({ summary: 'Delete a cabin factory that has no orders or designs' })
  deleteManufacturer(@Param('id', ParseUUIDPipe) id: string) {
    return this.manufacturersService.remove(id);
  }
```

- [ ] **Step 4: Run the e2e suite**

Run: `cd backend && npx jest --config ./test/jest-e2e.json cabin-admin`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add backend/src/cabin/cabin-admin.controller.ts backend/test/e2e/cabin-admin.e2e-spec.ts
git commit -m "feat(cabin): admin routes for managing cabin factories"
```

---

### Task 6: Admin API client

**Files:**
- Modify: `frontend-admin/lib/api/client.ts`
- Create: `frontend-admin/lib/types/cabin-manufacturer.ts`

**Interfaces:**
- Consumes: the five routes from Task 5.
- Produces: types `CabinManufacturerRow`, `CabinManufacturerDetail`, `CreateCabinManufacturerInput`; client methods `getCabinManufacturers(search?)`, `getCabinManufacturer(id)`, `createCabinManufacturer(data)`, `updateCabinManufacturer(id, data)`, `deleteCabinManufacturer(id)`.

- [ ] **Step 1: Write the types**

`frontend-admin/lib/types/cabin-manufacturer.ts`:

```ts
export interface CabinManufacturerRow {
  id: string;
  companyName: string;
  companySlug: string;
  description: string | null;
  commercialRecord: string | null;
  taxId: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  governorate: string | null;
  isActive: boolean;
  isVerified: boolean;
  hasPricing: boolean;
  publiclyVisible: boolean;
  visibilityBlockers: string[];
  counts: { materials: number; floorOptions: number; doorStyles: number; orders: number };
  user: { id: string; name: string; email: string; phone: string | null };
  createdAt: string;
}

export interface CabinManufacturerDetail extends CabinManufacturerRow {
  pricing: {
    currency: string;
    basePrice: string | number;
    pricePerCubicMeter: string | number;
    pricePerExtraDoor: string | number;
    leadTimeDays: number;
    isActive: boolean;
  } | null;
  catalog: {
    materials: Array<{ id: string; name: string; kind: string; isActive: boolean }>;
    floorOptions: Array<{ id: string; name: string; isActive: boolean }>;
    doorStyles: Array<{ id: string; name: string; isActive: boolean }>;
  };
  recentOrders: Array<{
    id: string;
    orderNumber?: string;
    status: string;
    totalPrice: string | number;
    createdAt: string;
  }>;
}

export interface CreateCabinManufacturerInput {
  name: string;
  email: string;
  password: string;
  phone: string;
  companyName: string;
  description?: string;
  commercialRecord?: string;
  taxId?: string;
  address?: string;
  city?: string;
  governorate?: string;
}
```

- [ ] **Step 2: Add the client methods**

In `frontend-admin/lib/api/client.ts`, add near the other cabin methods:

```ts
  // ── Cabin factories ──

  async getCabinManufacturers(search?: string) {
    const response = await this.client.get("/admin/cabin/manufacturers", {
      params: search ? { search } : undefined,
    });
    return response.data;
  }

  async getCabinManufacturer(id: string) {
    const response = await this.client.get(`/admin/cabin/manufacturers/${id}`);
    return response.data;
  }

  async createCabinManufacturer(data: {
    name: string;
    email: string;
    password: string;
    phone: string;
    companyName: string;
    description?: string;
    commercialRecord?: string;
    taxId?: string;
    address?: string;
    city?: string;
    governorate?: string;
  }) {
    const response = await this.client.post("/admin/cabin/manufacturers", data);
    return response.data;
  }

  async updateCabinManufacturer(
    id: string,
    data: {
      companyName?: string;
      description?: string;
      descriptionAr?: string;
      commercialRecord?: string;
      taxId?: string;
      phone?: string;
      address?: string;
      city?: string;
      governorate?: string;
      isActive?: boolean;
      isVerified?: boolean;
    }
  ) {
    const response = await this.client.patch(`/admin/cabin/manufacturers/${id}`, data);
    return response.data;
  }

  async deleteCabinManufacturer(id: string) {
    const response = await this.client.delete(`/admin/cabin/manufacturers/${id}`);
    return response.data;
  }
```

- [ ] **Step 3: Typecheck**

Run: `cd frontend-admin && npx tsc --noEmit`
Expected: no output

- [ ] **Step 4: Commit**

```bash
git add frontend-admin/lib/api/client.ts frontend-admin/lib/types/cabin-manufacturer.ts
git commit -m "feat(admin): api client for cabin factory management"
```

---

### Task 7: Factory list page and nav entry

**Files:**
- Create: `frontend-admin/app/dashboard/cabin-manufacturers/page.tsx`
- Modify: `frontend-admin/app/dashboard/layout.tsx`

**Interfaces:**
- Consumes: `apiClient.getCabinManufacturers`, `apiClient.updateCabinManufacturer`, `CabinManufacturerRow`.
- Produces: route `/dashboard/cabin-manufacturers`.

- [ ] **Step 1: Build the page**

`frontend-admin/app/dashboard/cabin-manufacturers/page.tsx` — a client component that:

- loads rows via `apiClient.getCabinManufacturers(search)` in a `useEffect` keyed on a debounced `search` state
- renders a search `Input`, a "New factory" `Button` linking to `/dashboard/cabin-manufacturers/new`, and one `Card` per row
- per row shows company name, owner email, city, and badges: `Active`/`Inactive`, `Verified` when `isVerified`, `Pricing set` when `hasPricing`, and `Visible to customers` (green) or `Hidden` (amber) from `publiclyVisible`; when hidden, renders `visibilityBlockers.join(", ")` as muted text
- per row shows counts: materials, floors, door styles, orders
- has an activate/deactivate button calling `apiClient.updateCabinManufacturer(id, { isActive: !row.isActive })` then reloading, with `toast.success`/`toast.error`
- links the card title to `/dashboard/cabin-manufacturers/${id}`
- renders an empty state with the "New factory" call to action when the list is empty

Follow the structure of `frontend-admin/app/dashboard/traders/page.tsx` (same imports, same `Card`/`Badge`/`Button` usage, same `toast` handling).

- [ ] **Step 2: Add the nav entry**

In `frontend-admin/app/dashboard/layout.tsx`, add directly after the `Cabin Orders` entry:

```tsx
  {
    name: "Cabin Factories",
    href: "/dashboard/cabin-manufacturers",
    icon: Factory,
    key: "cabin-manufacturers",
  },
```

and add `Factory` to the `lucide-react` import list.

- [ ] **Step 3: Typecheck and build**

Run: `cd frontend-admin && npx tsc --noEmit && npx next build`
Expected: typecheck silent; build succeeds and lists `/dashboard/cabin-manufacturers` among the routes

- [ ] **Step 4: Commit**

```bash
git add frontend-admin/app/dashboard/cabin-manufacturers/page.tsx frontend-admin/app/dashboard/layout.tsx
git commit -m "feat(admin): cabin factories list page"
```

---

### Task 8: Create factory page

**Files:**
- Create: `frontend-admin/app/dashboard/cabin-manufacturers/new/page.tsx`

**Interfaces:**
- Consumes: `apiClient.createCabinManufacturer`, `CreateCabinManufacturerInput`.
- Produces: route `/dashboard/cabin-manufacturers/new`.

- [ ] **Step 1: Build the form**

Copy the structure of `frontend-admin/app/dashboard/traders/new/page.tsx` and change:

- the zod schema keeps `name`, `email`, `password` (min 8), `phone`, `companyName` required and `description`, `commercialRecord`, `taxId`, `address`, `city`, `governorate` optional
- the submit handler calls `apiClient.createCabinManufacturer(data)`
- on success: `toast.success("Cabin factory created")` and `router.push("/dashboard/cabin-manufacturers")`
- on failure: `toast.error(error?.response?.data?.message || "Failed to create cabin factory")`, where an array message is joined with `", "` (the backend returns a field list for 400s)
- the header reads "New Cabin Factory" with a back link to `/dashboard/cabin-manufacturers`
- below the form, a muted note: "The factory sets up its own materials, floors, door styles and pricing from the supplier portal. It stays hidden from customers until it is verified and has pricing."

- [ ] **Step 2: Typecheck and build**

Run: `cd frontend-admin && npx tsc --noEmit && npx next build`
Expected: typecheck silent; build succeeds

- [ ] **Step 3: Commit**

```bash
git add frontend-admin/app/dashboard/cabin-manufacturers/new/page.tsx
git commit -m "feat(admin): create cabin factory page"
```

---

### Task 9: Factory detail page

**Files:**
- Create: `frontend-admin/app/dashboard/cabin-manufacturers/[id]/page.tsx`

**Interfaces:**
- Consumes: `apiClient.getCabinManufacturer`, `apiClient.updateCabinManufacturer`, `apiClient.deleteCabinManufacturer`, `CabinManufacturerDetail`.
- Produces: route `/dashboard/cabin-manufacturers/[id]`.

- [ ] **Step 1: Build the page**

A client component modelled on `frontend-admin/app/dashboard/traders/[id]/page.tsx`, with these cards:

1. **Storefront status** — `publiclyVisible` badge; when hidden, a list of `visibilityBlockers`; `Active` and `Verified` toggle buttons, each calling `apiClient.updateCabinManufacturer(id, { isActive })` / `({ isVerified })` and reloading the record.
2. **Company information** — editable `companyName`, `description`, `commercialRecord`, `taxId`, saved with `updateCabinManufacturer`.
3. **Contact information** — editable `phone`, `address`, `city`, `governorate`; the owner's name and email are shown read-only (they live on `User`, which this screen does not edit).
4. **Catalog (read-only)** — counts plus the material / floor / door-style names, each with an `Inactive` badge when `isActive` is false, and the note "Managed by the factory in the supplier portal."
5. **Pricing (read-only)** — when `pricing` is null, "No pricing profile — this factory cannot quote yet."; otherwise currency, base price, price per m³, price per extra door, lead time, and an `Inactive` badge when `pricing.isActive` is false.
6. **Recent cabin orders** — up to 20 rows: id (or order number), status badge, total, created date, each linking to `/dashboard/cabin-orders/${order.id}`; empty state "No cabin orders yet."
7. **Danger zone** — Delete button behind a `window.confirm`. On a 409 the API message is shown verbatim with `toast.error`, since it names the order and design counts that block deletion.

- [ ] **Step 2: Typecheck and build**

Run: `cd frontend-admin && npx tsc --noEmit && npx next build`
Expected: typecheck silent; build succeeds and lists `/dashboard/cabin-manufacturers/[id]`

- [ ] **Step 3: Commit**

```bash
git add frontend-admin/app/dashboard/cabin-manufacturers/\[id\]/page.tsx
git commit -m "feat(admin): cabin factory detail page"
```

---

### Task 10: Full verification and deploy

**Files:** none

- [ ] **Step 1: Run the whole backend unit suite**

Run: `cd backend && npx jest`
Expected: PASS — the pre-change baseline was 864 passing, 1 skipped; the new specs add to it

- [ ] **Step 2: Run the cabin e2e suites**

Run: `cd backend && npx jest --config ./test/jest-e2e.json cabin`
Expected: PASS — `cabin-admin`, `cabin-public`, `cabin-client`, `cabin-manufacturer` all green (the shared fixture already seeds `isVerified: true` with a pricing profile, so the new gate does not hide fixture factories)

- [ ] **Step 3: Typecheck and build the admin frontend**

Run: `cd frontend-admin && npx tsc --noEmit && npx next build`
Expected: both succeed

- [ ] **Step 4: Merge into the integration branch and deploy to staging**

```bash
git push origin HEAD:test
```

Wait for the GitHub Actions run on `test` to complete, then create a factory end-to-end at `https://test-admin.montralift.com/dashboard/cabin-manufacturers` and confirm it stays out of `https://test-api.montralift.com/api/v1/cabin/manufacturers` until verified and priced.

- [ ] **Step 5: Deploy to production**

```bash
git push origin HEAD:master
```

Verify the run succeeds and `https://api.montralift.com/api/v1/cabin/manufacturers` still responds 200.
