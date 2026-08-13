# Admin Catalog Control Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the admin real control over products, product requests, and categories — a paged/sortable/multi-select product table with bulk actions, an enable/disable flag, enforced main→sub categorisation with a tree view, Excel import/export, and images on trader product requests.

**Architecture:** Two new backend services (`ItemsAdminService` for querying and bulk operations, `CatalogIoService` for Excel I/O) sit beside the existing `ItemsService`, which stays small because the order path consumes it. Writes route through `ItemsService` where an existing code path applies, so imported and bulk-created products get the same Arabic slug generation and activity logging as hand-created ones. The admin products page becomes a server-driven data table; bulk operations accept a *filter* rather than a list of ids so "select all 1,291 matching" is one small request.

**Tech Stack:** NestJS 10 + Prisma + MySQL, Jest (unit) + Jest/supertest against real MySQL on port 3307 (e2e), Next.js App Router + shadcn/ui + Tailwind (frontend-admin, frontend-trader), `xlsx` for Excel.

**Spec:** `docs/superpowers/specs/2026-08-13-admin-catalog-control-design.md`

## Global Constraints

- **Two-level taxonomy only.** Main = `parentId === null`; sub = `parentId !== null`. Items attach to subs only.
- **`isActive` filters customer-facing reads only.** Filter in `client-items`, `chat/tools`, `categories` counts, and the client sitemap. Never filter in `supplier-listings`, `projects/matching`, `shipping/shipping-cost`, `stock`, `admin` stats, or `sub-orders` — disabling a product must not break in-flight orders or supplier listings.
- **`GET /items/search` must be declared above `@Get(':id')`** in `items.controller.ts`, or Nest routes `search` into the id handler.
- **Do not change `GET /items`.** `apiClient.getItems()` has five consumers (three BOM-pattern pages, the item-requests merge picker, the items page); paginating it would silently truncate those pickers.
- **Product `slug` is never written by import or bulk operations.** Slugs are live Arabic SEO URLs already in the sitemap.
- **All new admin routes are `@Roles('ADMIN')`.** Every task's e2e test includes the 401/403 matrix.
- **Bulk operations are never all-or-nothing.** They return `{ affected, skipped: [{ id, name, reason }] }`.
- API global prefix is `/api/v1` (e2e specs use `const P = '/api/v1'`).
- e2e suites share DB state: `truncateAll` runs in `beforeAll`, not `beforeEach`. Write order-independent tests.
- Commands: `cd backend && npm test -- <pattern>` (unit), `npm run test:db:up` then `npm run test:e2e -- <pattern>` (e2e), `npx tsc --noEmit` in each frontend.

---

## File Structure

**Backend — create:**
- `backend/src/items/items-admin.service.ts` — paged/sorted/filtered search + bulk operations
- `backend/src/items/items-admin.service.spec.ts`
- `backend/src/items/dto/search-items.dto.ts` — query params, reused as the bulk `filter` shape
- `backend/src/items/dto/bulk-items.dto.ts`
- `backend/src/items/catalog-io.service.ts` — Excel export/import
- `backend/src/items/catalog-io.service.spec.ts`
- `backend/src/items/dto/import-items.dto.ts`
- `backend/test/e2e/items-admin.e2e-spec.ts`
- `backend/test/e2e/catalog-io.e2e-spec.ts`

**Backend — modify:**
- `backend/prisma/schema.prisma` — `Item.isActive` + index
- `backend/src/items/items.controller.ts` — new routes
- `backend/src/items/items.module.ts` — register new services
- `backend/src/items/items.service.ts` — sub-category rule, `isActive` passthrough
- `backend/src/items/dto/create-item.dto.ts`, `update-item.dto.ts` — `isActive`
- `backend/src/client-items/client-items.service.ts` — `isActive: true`
- `backend/src/chat/tools/chat-tools.service.ts` — `isActive: true`
- `backend/src/categories/categories.service.ts` — `isActive` in counts + `findTree()`
- `backend/src/categories/categories.controller.ts` — `GET /categories/tree`
- `backend/test/helpers/fixtures.ts` — `createSubCategory`

**Frontend-admin — create:**
- `frontend-admin/app/dashboard/items/ItemsTable.tsx`
- `frontend-admin/app/dashboard/items/BulkActionBar.tsx`
- `frontend-admin/app/dashboard/items/ImportDialog.tsx`
- `frontend-admin/components/ui/switch.tsx`
- `frontend-admin/components/ui/main-sub-category-select.tsx`
- `frontend-admin/app/dashboard/categories/CategoryTree.tsx`

**Frontend-admin — modify:**
- `frontend-admin/app/dashboard/items/page.tsx` — card grid → table
- `frontend-admin/app/dashboard/items/new/page.tsx`, `[id]/edit/page.tsx` — cascading picker + Active switch
- `frontend-admin/app/dashboard/categories/page.tsx` — tree
- `frontend-admin/app/dashboard/item-requests/page.tsx` — image gallery
- `frontend-admin/lib/api/client.ts`, `frontend-admin/lib/types.ts`

**Frontend-trader — modify:**
- `frontend-trader/app/dashboard/item-requests/page.tsx` — image upload, rejection reason
- `frontend-trader/lib/i18n/translations.ts`

---

## Phase 1 — `isActive`

### Task 1: Add `Item.isActive` and expose it on admin CRUD

**Files:**
- Modify: `backend/prisma/schema.prisma` (Item model, ~line 978)
- Modify: `backend/src/items/dto/create-item.dto.ts`, `backend/src/items/dto/update-item.dto.ts`
- Modify: `backend/src/items/items.service.ts` (`create`, `update`)
- Test: `backend/test/e2e/items.e2e-spec.ts`

**Interfaces:**
- Consumes: nothing
- Produces: `Item.isActive: boolean` (default `true`); `CreateItemDto.isActive?: boolean`; `UpdateItemDto` inherits it via `PartialType`

- [ ] **Step 1: Add the column to the schema**

In `backend/prisma/schema.prisma`, inside `model Item`, after `minStock`:

```prisma
  isActive       Boolean  @default(true) // hidden from the storefront when false
```

and add to the index block at the bottom of the model:

```prisma
  @@index([categoryId, isActive])
```

- [ ] **Step 2: Generate the migration**

**`prisma migrate dev` does not work in this repo** — it fails with `P3014`, because the dev user has no CREATE DATABASE grant and so Prisma cannot build a shadow database. Use the diff-and-resolve recipe instead, run from `backend/` with an **absolute** `cd` (a relative one can land in a different project if the shell cwd is stale):

```bash
cd /Users/mahmoodmakhloof/Projects/elevator-ecommerce/backend
mkdir -p prisma/migrations/20260813000000_add_item_is_active
npx prisma migrate diff \
  --from-url "$(grep '^DATABASE_URL' .env | cut -d'"' -f2)" \
  --to-schema-datamodel prisma/schema.prisma --script \
  > prisma/migrations/20260813000000_add_item_is_active/migration.sql
```

Read the generated SQL before applying it — `migrate diff --from-url` picks up *any* drift in the dev DB, not just your schema edit. It should contain exactly `ADD COLUMN \`isActive\` BOOLEAN NOT NULL DEFAULT true` and the new index. Then apply and record it:

```bash
URL=$(grep '^DATABASE_URL' .env | cut -d'"' -f2)
U=$(echo "$URL" | sed -E 's#mysql://([^:]+):.*#\1#')
PW=$(echo "$URL" | sed -E 's#mysql://[^:]+:([^@]+)@.*#\1#')
docker exec -i -e MYSQL_PWD="$PW" elevator-mysql-dev mysql -u"$U" elevator_dev \
  < prisma/migrations/20260813000000_add_item_is_active/migration.sql
npx prisma migrate resolve --applied 20260813000000_add_item_is_active
npx prisma generate
```

Every existing row backfills to `true`. The e2e suite does not need this — `test/global-setup.ts` runs `prisma db push` against the throwaway test DB.

If the dev DB is empty (a fresh `mysql_dev_data` volume), run `npx prisma migrate deploy` first to lay down the `0_init` baseline. The container runtime here is **colima**, not Docker Desktop: `colima start`, then `docker compose -f docker-compose.dev.yml up -d mysql`.

- [ ] **Step 3: Write the failing e2e test**

Append to `backend/test/e2e/items.e2e-spec.ts` inside the top-level `describe`:

```ts
  describe('isActive', () => {
    it('defaults to true on create', async () => {
      const res = await http()
        .post(`${P}/items`)
        .set(auth(admin))
        .send({ name: 'Active By Default', categoryId })
        .expect(201);
      expect(res.body.isActive).toBe(true);
    });

    it('can be set false on create and toggled back on update', async () => {
      const created = await http()
        .post(`${P}/items`)
        .set(auth(admin))
        .send({ name: 'Starts Hidden', categoryId, isActive: false })
        .expect(201);
      expect(created.body.isActive).toBe(false);

      const updated = await http()
        .patch(`${P}/items/${created.body.id}`)
        .set(auth(admin))
        .send({ isActive: true })
        .expect(200);
      expect(updated.body.isActive).toBe(true);
    });

    it('400 when isActive is not a boolean', async () => {
      await http()
        .post(`${P}/items`)
        .set(auth(admin))
        .send({ name: 'Bad Flag', categoryId, isActive: 'yes' })
        .expect(400);
    });
  });
```

- [ ] **Step 4: Run it and confirm it fails**

```bash
cd backend && npm run test:db:up && npm run test:e2e -- items.e2e-spec
```

Expected: FAIL — `isActive` is `undefined` on the response body.

- [ ] **Step 5: Add `isActive` to the DTO**

In `backend/src/items/dto/create-item.dto.ts`, add the import `IsBoolean` to the `class-validator` import list and append:

```ts
  @ApiPropertyOptional({ default: true, description: 'Hidden from the storefront when false' })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
```

`UpdateItemDto` extends `PartialType(CreateItemDto)`, so it picks this up automatically — verify that is the case and, if it declares fields explicitly, add the same block there.

- [ ] **Step 6: Persist it in the service**

In `backend/src/items/items.service.ts`, in `create`'s `prisma.item.create({ data: {...} })`, after `minStock: dto.minStock ?? 10,` add:

```ts
        isActive: dto.isActive ?? true,
```

`update` passes the DTO through, so confirm `isActive` reaches `prisma.item.update`; if `update` builds an explicit data object, add `isActive` to it the same way.

- [ ] **Step 7: Run the test to verify it passes**

```bash
cd backend && npm run test:e2e -- items.e2e-spec
```

Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add backend/prisma backend/src/items backend/test/e2e/items.e2e-spec.ts
git commit -m "feat(items): add isActive flag to products"
```

---

### Task 2: Hide disabled products from every customer-facing surface

**Files:**
- Modify: `backend/src/client-items/client-items.service.ts:66` (the `where` builder), plus the `findOne`/slug lookups around lines 153 and 177
- Modify: `backend/src/chat/tools/chat-tools.service.ts:54`
- Modify: `backend/src/categories/categories.service.ts` (`_count: { select: { items: true } }` → filtered count)
- Modify: `frontend-client/lib/catalog/server.ts` (`fetchAllItemsForSitemap`)
- Test: `backend/test/e2e/client-items.e2e-spec.ts`

**Interfaces:**
- Consumes: `Item.isActive` from Task 1
- Produces: nothing new — behavioural change only

- [ ] **Step 1: Write the failing e2e test**

Append to `backend/test/e2e/client-items.e2e-spec.ts`:

```ts
  describe('disabled products are hidden from the storefront', () => {
    let hidden: any;

    beforeAll(async () => {
      const prisma = getPrisma(app);
      hidden = await createItem(prisma, {
        name: 'Hidden Widget XYZ',
        slug: 'hidden-widget-xyz',
        isActive: false,
      });
    });

    it('is absent from the catalog list', async () => {
      const res = await http().get(`${P}/client-items?search=Hidden Widget XYZ`).expect(200);
      expect(res.body.data.map((i: any) => i.id)).not.toContain(hidden.id);
    });

    it('404s on direct id lookup', async () => {
      await http().get(`${P}/client-items/${hidden.id}`).expect(404);
    });

    it('404s on slug lookup', async () => {
      await http().get(`${P}/client-items/slug/hidden-widget-xyz`).expect(404);
    });

    it('is still readable by admin', async () => {
      await http().get(`${P}/items/${hidden.id}`).set(auth(admin)).expect(200);
    });
  });
```

Adjust the route paths and response envelope (`res.body.data` vs `res.body.items`) to match the existing assertions already in that file. If the suite has no `admin` actor, create one in `beforeAll` with `createActor(app, 'ADMIN')`.

- [ ] **Step 2: Run it and confirm it fails**

```bash
cd backend && npm run test:e2e -- client-items.e2e-spec
```

Expected: FAIL — the hidden item appears in the list and both lookups return 200.

- [ ] **Step 3: Filter the public catalog query**

In `backend/src/client-items/client-items.service.ts`, where the `where` object is built (~line 66), initialise it with the flag instead of empty:

```ts
    const where: any = { isActive: true };
```

Then add `isActive: true` to the `where` of the by-id lookup (~line 153) and the by-slug lookup (~line 177), converting `findUnique` to `findFirst` where a `where` with two fields is needed. Keep the existing `NotFoundException` so a disabled product 404s rather than leaking its existence.

- [ ] **Step 4: Filter the chatbot product search**

In `backend/src/chat/tools/chat-tools.service.ts:54`, add `isActive: true` to the `where` of that `prisma.item.findMany`.

- [ ] **Step 5: Filter category item counts**

In `backend/src/categories/categories.service.ts`, replace each `_count: { select: { items: true } }` with:

```ts
        _count: { select: { items: { where: { isActive: true } } } },
```

There are occurrences in `findAll` (both the `children` include and the top-level include) and in `findParents`. `rollUpItemCounts` needs no change — it sums whatever the counts report.

- [ ] **Step 6: Filter the sitemap**

In `frontend-client/lib/catalog/server.ts`, find `fetchAllItemsForSitemap` and confirm it calls the public client-items endpoint. If it does, Step 3 already fixed it — note that and move on. If it queries a different endpoint or the DB directly, add the same `isActive` filter there.

- [ ] **Step 7: Run the tests to verify they pass**

```bash
cd backend && npm run test:e2e -- "client-items|categories|chat"
```

Expected: PASS. If a categories test asserts an exact item count, it may need its fixture items marked active — they default to `true`, so a failure here means a fixture explicitly sets `isActive: false`.

- [ ] **Step 8: Confirm internal paths were NOT filtered**

```bash
cd backend && npm run test:e2e -- "orders|sub-orders|supplier-listings|stock|shipping-cost"
```

Expected: PASS, unchanged. This is the regression gate for the constraint that disabling must not break in-flight orders.

- [ ] **Step 9: Commit**

```bash
git add backend/src frontend-client/lib backend/test
git commit -m "feat(catalog): hide disabled products from storefront, search, and sitemap"
```

---

## Phase 2 — Paged, sorted, filtered product query

### Task 3: `GET /items/search`

**Files:**
- Create: `backend/src/items/dto/search-items.dto.ts`
- Create: `backend/src/items/items-admin.service.ts`
- Create: `backend/src/items/items-admin.service.spec.ts`
- Create: `backend/test/e2e/items-admin.e2e-spec.ts`
- Modify: `backend/src/items/items.controller.ts`, `backend/src/items/items.module.ts`
- Modify: `backend/test/helpers/fixtures.ts`

**Interfaces:**
- Consumes: `Item.isActive` (Task 1)
- Produces:
  - `SearchItemsDto { page?: number; limit?: number; search?: string; categoryId?: string; isActive?: boolean; orphanCategory?: boolean; sortBy?: 'name'|'nameAr'|'createdAt'|'updatedAt'|'category'; sortDir?: 'asc'|'desc' }`
  - `ItemsAdminService.buildWhere(dto: SearchItemsDto): Promise<Prisma.ItemWhereInput>`
  - `ItemsAdminService.search(dto: SearchItemsDto): Promise<{ data: Item[]; total: number; page: number; limit: number }>`
  - fixture `createSubCategory(prisma, parentId, overrides?)`

- [ ] **Step 1: Add the sub-category fixture**

In `backend/test/helpers/fixtures.ts`, after `createCategory`:

```ts
/** Creates a child category under `parentId` — items may only attach to these. */
export async function createSubCategory(
  prisma: PrismaClient,
  parentId: string,
  overrides: Record<string, any> = {},
) {
  return createCategory(prisma, { parentId, ...overrides });
}
```

- [ ] **Step 2: Write the DTO**

Create `backend/src/items/dto/search-items.dto.ts`:

```ts
import { Type } from 'class-transformer';
import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export const ITEM_SORT_FIELDS = ['name', 'nameAr', 'createdAt', 'updatedAt', 'category'] as const;
export type ItemSortField = (typeof ITEM_SORT_FIELDS)[number];

/** Parses 'true'/'false' query strings into booleans; leaves undefined alone. */
const toOptionalBoolean = ({ value }: { value: unknown }) => {
  if (value === undefined || value === '') return undefined;
  if (typeof value === 'boolean') return value;
  return value === 'true' || value === '1';
};

export class SearchItemsDto {
  @ApiPropertyOptional({ default: 1 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 50, maximum: 200 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200)
  limit?: number = 50;

  @ApiPropertyOptional({ description: 'Matches name, nameAr, or brand' })
  @IsOptional() @IsString()
  search?: string;

  @ApiPropertyOptional({ description: 'Matches this category AND its descendants' })
  @IsOptional() @IsString()
  categoryId?: string;

  @ApiPropertyOptional()
  @IsOptional() @Transform(toOptionalBoolean) @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ description: 'Only items sitting directly on a main category' })
  @IsOptional() @Transform(toOptionalBoolean) @IsBoolean()
  orphanCategory?: boolean;

  @ApiPropertyOptional({ enum: ITEM_SORT_FIELDS, default: 'createdAt' })
  @IsOptional() @IsIn(ITEM_SORT_FIELDS as unknown as string[])
  sortBy?: ItemSortField = 'createdAt';

  @ApiPropertyOptional({ enum: ['asc', 'desc'], default: 'desc' })
  @IsOptional() @IsIn(['asc', 'desc'])
  sortDir?: 'asc' | 'desc' = 'desc';
}
```

- [ ] **Step 3: Write the failing e2e test**

Create `backend/test/e2e/items-admin.e2e-spec.ts`:

```ts
import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createCategory, createSubCategory, createItem, createOrder } from '../helpers/fixtures';

const P = '/api/v1';

describe('Items admin search (e2e)', () => {
  let app: INestApplication;
  let admin: TestActor;
  let trader: TestActor;
  let mainId: string;
  let subAId: string;
  let subBId: string;

  beforeAll(async () => {
    app = await createTestApp();
    const prisma = getPrisma(app);
    await truncateAll(prisma);
    admin = await createActor(app, 'ADMIN');
    trader = await createActor(app, 'TRADER');

    const main = await createCategory(prisma, { name: 'Machines' });
    mainId = main.id;
    subAId = (await createSubCategory(prisma, mainId, { name: 'Traction' })).id;
    subBId = (await createSubCategory(prisma, mainId, { name: 'Hydraulic' })).id;

    await createItem(prisma, { name: 'Alpha Machine', categoryId: subAId, brand: 'Ziehl' });
    await createItem(prisma, { name: 'Beta Machine', categoryId: subBId, isActive: false });
    await createItem(prisma, { name: 'Orphan Machine', categoryId: mainId });
  });

  afterAll(async () => { await app.close(); });

  const http = () => request(app.getHttpServer());

  it('401 without a token', async () => {
    await http().get(`${P}/items/search`).expect(401);
  });

  it('403 as TRADER', async () => {
    await http().get(`${P}/items/search`).set(auth(trader)).expect(403);
  });

  it('returns a paged envelope', async () => {
    const res = await http().get(`${P}/items/search?page=1&limit=2`).set(auth(admin)).expect(200);
    expect(res.body.total).toBe(3);
    expect(res.body.data).toHaveLength(2);
    expect(res.body.page).toBe(1);
    expect(res.body.limit).toBe(2);
  });

  it('does NOT hide disabled items from admin', async () => {
    const res = await http().get(`${P}/items/search`).set(auth(admin)).expect(200);
    expect(res.body.data.map((i: any) => i.name)).toContain('Beta Machine');
  });

  it('filters by isActive', async () => {
    const res = await http().get(`${P}/items/search?isActive=false`).set(auth(admin)).expect(200);
    expect(res.body.data.map((i: any) => i.name)).toEqual(['Beta Machine']);
  });

  it('searches name and brand', async () => {
    const byName = await http().get(`${P}/items/search?search=Alpha`).set(auth(admin)).expect(200);
    expect(byName.body.total).toBe(1);
    const byBrand = await http().get(`${P}/items/search?search=Ziehl`).set(auth(admin)).expect(200);
    expect(byBrand.body.data.map((i: any) => i.name)).toEqual(['Alpha Machine']);
  });

  it('matches a main category AND its descendants', async () => {
    const res = await http().get(`${P}/items/search?categoryId=${mainId}`).set(auth(admin)).expect(200);
    expect(res.body.total).toBe(3); // 2 in subs + 1 sitting on the main itself
  });

  it('matches a sub category exactly', async () => {
    const res = await http().get(`${P}/items/search?categoryId=${subAId}`).set(auth(admin)).expect(200);
    expect(res.body.data.map((i: any) => i.name)).toEqual(['Alpha Machine']);
  });

  it('orphanCategory finds items sitting on a main category', async () => {
    const res = await http().get(`${P}/items/search?orphanCategory=true`).set(auth(admin)).expect(200);
    expect(res.body.data.map((i: any) => i.name)).toEqual(['Orphan Machine']);
  });

  it('sorts by name ascending', async () => {
    const res = await http().get(`${P}/items/search?sortBy=name&sortDir=asc`).set(auth(admin)).expect(200);
    expect(res.body.data.map((i: any) => i.name)).toEqual(['Alpha Machine', 'Beta Machine', 'Orphan Machine']);
  });

  it('400 on an unknown sort field', async () => {
    await http().get(`${P}/items/search?sortBy=price`).set(auth(admin)).expect(400);
  });
});
```

- [ ] **Step 4: Run it and confirm it fails**

```bash
cd backend && npm run test:e2e -- items-admin.e2e-spec
```

Expected: FAIL — 404 or a cast error, because `/items/search` currently falls through to `GET /items/:id`.

- [ ] **Step 5: Implement `ItemsAdminService`**

Create `backend/src/items/items-admin.service.ts`:

```ts
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SearchItemsDto } from './dto/search-items.dto';

@Injectable()
export class ItemsAdminService {
  constructor(private prisma: PrismaService) {}

  /**
   * Collects a category and all of its descendants. The taxonomy is two levels
   * deep, but this walks the tree generically so a future third level does not
   * silently drop products out of the filter.
   */
  private async categoryAndDescendants(categoryId: string): Promise<string[]> {
    const ids = [categoryId];
    let frontier = [categoryId];
    while (frontier.length) {
      const children = await this.prisma.category.findMany({
        where: { parentId: { in: frontier } },
        select: { id: true },
      });
      frontier = children.map((c) => c.id);
      ids.push(...frontier);
    }
    return ids;
  }

  /** Shared by search(), export, and bulk-by-filter so all three agree on what a filter selects. */
  async buildWhere(dto: SearchItemsDto): Promise<Prisma.ItemWhereInput> {
    const where: Prisma.ItemWhereInput = {};

    if (dto.search?.trim()) {
      const q = dto.search.trim();
      where.OR = [
        { name: { contains: q } },
        { nameAr: { contains: q } },
        { brand: { contains: q } },
      ];
    }

    if (dto.categoryId) {
      where.categoryId = { in: await this.categoryAndDescendants(dto.categoryId) };
    }

    if (dto.isActive !== undefined) {
      where.isActive = dto.isActive;
    }

    // "Orphan" = attached directly to a main category (one with no parent),
    // which the sub-only rule forbids for new writes but old data still has.
    if (dto.orphanCategory) {
      where.category = { parentId: null };
    }

    return where;
  }

  private orderBy(dto: SearchItemsDto): Prisma.ItemOrderByWithRelationInput {
    const dir = dto.sortDir ?? 'desc';
    if (dto.sortBy === 'category') return { category: { name: dir } };
    return { [dto.sortBy ?? 'createdAt']: dir } as Prisma.ItemOrderByWithRelationInput;
  }

  async search(dto: SearchItemsDto) {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 50;
    const where = await this.buildWhere(dto);

    const [data, total] = await Promise.all([
      this.prisma.item.findMany({
        where,
        include: { category: { include: { parent: true } } },
        orderBy: this.orderBy(dto),
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.item.count({ where }),
    ]);

    return { data, total, page, limit };
  }
}
```

- [ ] **Step 6: Wire the route — above `:id`**

In `backend/src/items/items.controller.ts`, inject the service in the constructor:

```ts
  constructor(
    private readonly itemsService: ItemsService,
    private readonly itemsAdminService: ItemsAdminService,
  ) {}
```

and add this handler **immediately after `findAll` and before `@Get(':id')`**:

```ts
  @Get('search')
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Paged, sorted, filtered item list (Admin only)' })
  search(@Query() dto: SearchItemsDto) {
    return this.itemsAdminService.search(dto);
  }
```

Add `Query` to the `@nestjs/common` import and import `SearchItemsDto` and `ItemsAdminService`. Register `ItemsAdminService` in the `providers` array of `backend/src/items/items.module.ts`.

- [ ] **Step 7: Run the test to verify it passes**

```bash
cd backend && npm run test:e2e -- items-admin.e2e-spec
```

Expected: PASS, all 11 assertions.

- [ ] **Step 8: Confirm `GET /items` is unchanged**

```bash
cd backend && npm run test:e2e -- items.e2e-spec
```

Expected: PASS — the existing list route still returns a bare array.

- [ ] **Step 9: Commit**

```bash
git add backend/src/items backend/test
git commit -m "feat(items): paged, sorted, filtered admin search endpoint"
```

---

### Task 4: Products data table in the admin

**Files:**
- Create: `frontend-admin/components/ui/switch.tsx`
- Create: `frontend-admin/app/dashboard/items/ItemsTable.tsx`
- Modify: `frontend-admin/app/dashboard/items/page.tsx`
- Modify: `frontend-admin/lib/api/client.ts`, `frontend-admin/lib/types.ts`

**Interfaces:**
- Consumes: `GET /items/search` (Task 3)
- Produces:
  - `apiClient.searchItems(params: ItemSearchParams): Promise<Paged<Item>>`
  - `type Paged<T> = { data: T[]; total: number; page: number; limit: number }`
  - `type ItemSearchParams = { page?, limit?, search?, categoryId?, isActive?, orphanCategory?, sortBy?, sortDir? }`
  - `<ItemsTable items selected onSelectedChange sortBy sortDir onSortChange onToggleActive onDelete />`

- [ ] **Step 1: Add the types and API method**

In `frontend-admin/lib/types.ts` add `isActive: boolean;` to the `Item` interface, then add:

```ts
export type Paged<T> = { data: T[]; total: number; page: number; limit: number };

export type ItemSearchParams = {
  page?: number;
  limit?: number;
  search?: string;
  categoryId?: string;
  isActive?: boolean;
  orphanCategory?: boolean;
  sortBy?: 'name' | 'nameAr' | 'createdAt' | 'updatedAt' | 'category';
  sortDir?: 'asc' | 'desc';
};
```

In `frontend-admin/lib/api/client.ts`, beside the existing `getItems()` (~line 756), following that file's existing request style:

```ts
  async searchItems(params: ItemSearchParams = {}): Promise<Paged<Item>> {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '' && v !== null) qs.set(k, String(v));
    });
    const { data } = await this.client.get(`/items/search?${qs.toString()}`);
    return data;
  }
```

Match the surrounding methods' use of `this.client` / `axios` — copy whichever pattern `getItems()` uses.

- [ ] **Step 2: Add the Switch primitive**

`frontend-admin/components/ui/` has no `switch.tsx`. Add it with the project's shadcn generator if available, otherwise create it by hand:

```bash
cd frontend-admin && npx shadcn@latest add switch
```

If that command is unavailable offline, create `frontend-admin/components/ui/switch.tsx` as a thin wrapper over `@radix-ui/react-switch` mirroring the styling of `frontend-admin/components/ui/checkbox.tsx`.

- [ ] **Step 3: Build the table component**

Create `frontend-admin/app/dashboard/items/ItemsTable.tsx` using `Table` from `@/components/ui/table`, `Checkbox`, `Switch`, `Badge`, and `Image`. Columns in order: header checkbox (selects the page), 48px thumbnail, name with `nameAr` beneath in muted text, category path rendered as `parent.name › category.name` (falling back to just `category.name` when the item sits on a main category, with a `⚠` badge), brand, an inline `Switch` bound to `isActive`, and an actions cell with Edit and Delete. Sortable headers call `onSortChange(field)` and render a chevron for the active field.

- [ ] **Step 4: Rewrite the page**

Replace the card grid in `frontend-admin/app/dashboard/items/page.tsx`. Keep the header and New Item button. State: `page`, `limit` (50), `search` (debounced 300 ms), `categoryId`, `isActive`, `orphanCategory`, `sortBy`, `sortDir`, `selected: Set<string>`, `selectAllMatching: boolean`. On any state change call `apiClient.searchItems(...)`. Render the filter bar, `<ItemsTable/>`, and a pagination footer showing `Showing X–Y of TOTAL` with prev/next and a page-size select.

Toggling a row's switch calls `apiClient.updateItem(id, { isActive })`, updates the row optimistically, and reverts with a toast on failure.

- [ ] **Step 5: Typecheck and build**

```bash
cd frontend-admin && npx tsc --noEmit && npm run build
```

Expected: no errors.

- [ ] **Step 6: Verify in the running app**

Start the app, sign in as admin, open `/dashboard/items`. Confirm: 50 rows load, sorting by name reorders server-side (the page number resets to 1), the category filter narrows results, and the status switch persists after a refresh.

- [ ] **Step 7: Commit**

```bash
git add frontend-admin
git commit -m "feat(admin): products data table with server-side paging, sorting, and status toggle"
```

---

## Phase 3 — Multi-select and bulk actions

### Task 5: `POST /items/bulk`

**Files:**
- Create: `backend/src/items/dto/bulk-items.dto.ts`
- Modify: `backend/src/items/items-admin.service.ts`
- Modify: `backend/src/items/items.controller.ts`
- Test: `backend/test/e2e/items-admin.e2e-spec.ts`

**Interfaces:**
- Consumes: `ItemsAdminService.buildWhere` (Task 3)
- Produces:
  - `BulkItemsDto { action: 'enable'|'disable'|'delete'|'recategorize'; ids?: string[]; filter?: SearchItemsDto; categoryId?: string }`
  - `ItemsAdminService.bulk(adminUserId: string, dto: BulkItemsDto): Promise<{ affected: number; skipped: Array<{ id: string; name: string; reason: string }> }>`

- [ ] **Step 1: Write the DTO**

Create `backend/src/items/dto/bulk-items.dto.ts`:

```ts
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsOptional, IsString, ValidateNested } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SearchItemsDto } from './search-items.dto';

export const BULK_ACTIONS = ['enable', 'disable', 'delete', 'recategorize'] as const;
export type BulkAction = (typeof BULK_ACTIONS)[number];

export class BulkItemsDto {
  @ApiProperty({ enum: BULK_ACTIONS })
  @IsIn(BULK_ACTIONS as unknown as string[])
  action: BulkAction;

  @ApiPropertyOptional({ description: 'Explicit ids. Mutually exclusive with `filter`.' })
  @IsOptional() @IsArray() @IsString({ each: true }) @ArrayMaxSize(2000)
  ids?: string[];

  @ApiPropertyOptional({ description: 'Select every item matching this filter.' })
  @IsOptional() @ValidateNested() @Type(() => SearchItemsDto)
  filter?: SearchItemsDto;

  @ApiPropertyOptional({ description: 'Target sub-category. Required for recategorize.' })
  @IsOptional() @IsString()
  categoryId?: string;
}
```

- [ ] **Step 2: Write the failing e2e test**

Append to `backend/test/e2e/items-admin.e2e-spec.ts` a new `describe('POST /items/bulk')`. It needs its own fixtures so it does not disturb the search assertions above — create four fresh items in its `beforeAll`, one of which is referenced by an order item so it cannot be deleted:

```ts
  describe('POST /items/bulk', () => {
    let a: any, b: any, c: any, sold: any;

    beforeAll(async () => {
      const prisma = getPrisma(app);
      a = await createItem(prisma, { name: 'Bulk A', categoryId: subAId });
      b = await createItem(prisma, { name: 'Bulk B', categoryId: subAId });
      c = await createItem(prisma, { name: 'Bulk C', categoryId: subAId });
      sold = await createItem(prisma, { name: 'Bulk Sold', categoryId: subAId });

      // An order line referencing `sold` makes it undeletable.
      const customer = await createActor(app, 'CUSTOMER');
      const order = await createOrder(prisma, { userId: customer.id });
      await prisma.orderItem.create({
        data: { orderId: order.id, itemId: sold.id, quantity: 1, price: 100, subtotal: 100 },
      });
    });

    it('403 as TRADER', async () => {
      await http().post(`${P}/items/bulk`).set(auth(trader))
        .send({ action: 'disable', ids: [a.id] }).expect(403);
    });

    it('400 when neither ids nor filter is given', async () => {
      await http().post(`${P}/items/bulk`).set(auth(admin))
        .send({ action: 'disable' }).expect(400);
    });

    it('disables by ids', async () => {
      const res = await http().post(`${P}/items/bulk`).set(auth(admin))
        .send({ action: 'disable', ids: [a.id, b.id] }).expect(201);
      expect(res.body.affected).toBe(2);
      expect(res.body.skipped).toEqual([]);
      const prisma = getPrisma(app);
      expect((await prisma.item.findUnique({ where: { id: a.id } }))!.isActive).toBe(false);
    });

    it('enables by filter', async () => {
      const res = await http().post(`${P}/items/bulk`).set(auth(admin))
        .send({ action: 'enable', filter: { search: 'Bulk', isActive: false } }).expect(201);
      expect(res.body.affected).toBeGreaterThanOrEqual(2);
    });

    it('recategorize requires a sub-category', async () => {
      await http().post(`${P}/items/bulk`).set(auth(admin))
        .send({ action: 'recategorize', ids: [c.id], categoryId: mainId }).expect(400);
    });

    it('recategorizes into a sub-category', async () => {
      const res = await http().post(`${P}/items/bulk`).set(auth(admin))
        .send({ action: 'recategorize', ids: [c.id], categoryId: subBId }).expect(201);
      expect(res.body.affected).toBe(1);
      const prisma = getPrisma(app);
      expect((await prisma.item.findUnique({ where: { id: c.id } }))!.categoryId).toBe(subBId);
    });

    it('delete skips referenced items and reports why', async () => {
      const res = await http().post(`${P}/items/bulk`).set(auth(admin))
        .send({ action: 'delete', ids: [c.id, sold.id] }).expect(201);
      expect(res.body.affected).toBe(1);
      expect(res.body.skipped).toHaveLength(1);
      expect(res.body.skipped[0].id).toBe(sold.id);
      expect(res.body.skipped[0].reason).toMatch(/order/i);
      const prisma = getPrisma(app);
      expect(await prisma.item.findUnique({ where: { id: sold.id } })).not.toBeNull();
    });

    it('writes an activity log per bulk run', async () => {
      const prisma = getPrisma(app);
      const logs = await prisma.activityLog.findMany({ where: { type: 'ITEMS_BULK_UPDATED' } });
      expect(logs.length).toBeGreaterThan(0);
    });
  });
```

- [ ] **Step 3: Run it and confirm it fails**

```bash
cd backend && npm run test:e2e -- items-admin.e2e-spec
```

Expected: FAIL — 404 on `/items/bulk`.

- [ ] **Step 4: Implement `bulk`**

Add to `backend/src/items/items-admin.service.ts` (inject `ActivityLogsService` in the constructor alongside `PrismaService`):

```ts
  /** Resolves the operation's target ids from either an explicit list or a filter. */
  private async resolveTargetIds(dto: BulkItemsDto): Promise<string[]> {
    if (dto.ids?.length) return dto.ids;
    if (dto.filter) {
      const rows = await this.prisma.item.findMany({
        where: await this.buildWhere(dto.filter),
        select: { id: true },
      });
      return rows.map((r) => r.id);
    }
    throw new BadRequestException('Provide either ids or filter');
  }

  async bulk(adminUserId: string, dto: BulkItemsDto) {
    const ids = await this.resolveTargetIds(dto);
    if (!ids.length) return { affected: 0, skipped: [] };

    const skipped: Array<{ id: string; name: string; reason: string }> = [];
    let affected = 0;

    if (dto.action === 'enable' || dto.action === 'disable') {
      const result = await this.prisma.item.updateMany({
        where: { id: { in: ids } },
        data: { isActive: dto.action === 'enable' },
      });
      affected = result.count;
    }

    if (dto.action === 'recategorize') {
      if (!dto.categoryId) {
        throw new BadRequestException('categoryId is required for recategorize');
      }
      const target = await this.prisma.category.findUnique({ where: { id: dto.categoryId } });
      if (!target) throw new NotFoundException('Category not found');
      if (!target.parentId) {
        throw new BadRequestException('Items must be assigned to a sub-category');
      }
      const result = await this.prisma.item.updateMany({
        where: { id: { in: ids } },
        data: { categoryId: dto.categoryId },
      });
      affected = result.count;
    }

    if (dto.action === 'delete') {
      // A product that has ever been sold, quoted, listed, or requested must
      // survive: deleting it would orphan an order line or a supplier listing.
      const items = await this.prisma.item.findMany({
        where: { id: { in: ids } },
        select: {
          id: true,
          name: true,
          _count: {
            select: {
              orderItems: true,
              bomItems: true,
              supplierListings: true,
              itemRequests: true,
            },
          },
        },
      });

      const deletable: string[] = [];
      for (const item of items) {
        const blockers: string[] = [];
        if (item._count.orderItems) blockers.push('orders');
        if (item._count.bomItems) blockers.push('BOMs');
        if (item._count.supplierListings) blockers.push('supplier listings');
        if (item._count.itemRequests) blockers.push('item requests');
        if (blockers.length) {
          skipped.push({ id: item.id, name: item.name, reason: `used in ${blockers.join(', ')}` });
        } else {
          deletable.push(item.id);
        }
      }

      if (deletable.length) {
        const result = await this.prisma.item.deleteMany({ where: { id: { in: deletable } } });
        affected = result.count;
      }
    }

    await this.activityLogs.create({
      userId: adminUserId,
      type: 'ITEMS_BULK_UPDATED',
      entityType: 'item',
      entityId: ids[0],
      action: dto.action,
      description: `Admin ran bulk ${dto.action} on ${affected} item(s)`,
      metadata: { action: dto.action, affected, skipped: skipped.length, targetCount: ids.length },
    });

    return { affected, skipped };
  }
```

Import `BadRequestException` and `NotFoundException` from `@nestjs/common` and `BulkItemsDto`.

- [ ] **Step 5: Wire the route**

In `backend/src/items/items.controller.ts`, after the `search` handler:

```ts
  @Post('bulk')
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Bulk enable/disable/delete/recategorize (Admin only)' })
  bulk(@CurrentUser('id') adminUserId: string, @Body() dto: BulkItemsDto) {
    return this.itemsAdminService.bulk(adminUserId, dto);
  }
```

- [ ] **Step 6: Run the test to verify it passes**

```bash
cd backend && npm run test:e2e -- items-admin.e2e-spec
```

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add backend/src/items backend/test
git commit -m "feat(items): bulk enable/disable/delete/recategorize with skip reporting"
```

---

### Task 6: Multi-select UI and bulk toolbar

**Files:**
- Create: `frontend-admin/app/dashboard/items/BulkActionBar.tsx`
- Modify: `frontend-admin/app/dashboard/items/page.tsx`, `frontend-admin/app/dashboard/items/ItemsTable.tsx`, `frontend-admin/lib/api/client.ts`

**Interfaces:**
- Consumes: `POST /items/bulk` (Task 5)
- Produces: `apiClient.bulkItems(body: { action; ids?; filter?; categoryId? }): Promise<{ affected: number; skipped: Array<{ id; name; reason }> }>`

- [ ] **Step 1: Add the API method**

In `frontend-admin/lib/api/client.ts`, matching the file's existing style:

```ts
  async bulkItems(body: {
    action: 'enable' | 'disable' | 'delete' | 'recategorize';
    ids?: string[];
    filter?: ItemSearchParams;
    categoryId?: string;
  }): Promise<{ affected: number; skipped: Array<{ id: string; name: string; reason: string }> }> {
    const { data } = await this.client.post('/items/bulk', body);
    return data;
  }
```

- [ ] **Step 2: Build the bulk bar**

Create `frontend-admin/app/dashboard/items/BulkActionBar.tsx` — a sticky bar that appears when `selectedCount > 0`, showing the count and buttons: Enable, Disable, Change category (opens a sub-category picker dialog), Export selected, Delete. Destructive actions confirm via `AlertDialog`. On success it toasts `"12 disabled, 3 skipped"` and, when `skipped.length > 0`, opens a dialog listing each skipped item's name and reason.

- [ ] **Step 3: Wire selection into the page**

In `page.tsx`, when `selected.size > 0` and the page is fully selected, render the banner: *"All 50 on this page selected — **Select all {total} matching this filter**"*. Clicking it sets `selectAllMatching = true`. Bulk calls then send `{ filter: currentFilterParams }` instead of `{ ids: [...] }`; otherwise they send `{ ids: Array.from(selected) }`. Clear the selection and refetch after every bulk call.

- [ ] **Step 4: Typecheck and build**

```bash
cd frontend-admin && npx tsc --noEmit && npm run build
```

Expected: no errors.

- [ ] **Step 5: Verify in the running app**

Select three rows → Disable → confirm the toast reports 3 and the rows show as hidden. Then click "select all matching" with a category filter applied and disable — confirm the count matches the filter total, not the page size.

- [ ] **Step 6: Commit**

```bash
git add frontend-admin
git commit -m "feat(admin): multi-select and bulk actions on the products table"
```

---

## Phase 4 — Category tree and the sub-only rule

### Task 7: `GET /categories/tree` and the sub-category rule

**Files:**
- Modify: `backend/src/categories/categories.service.ts`, `backend/src/categories/categories.controller.ts`
- Modify: `backend/src/items/items.service.ts` (`create`, `update`)
- Test: `backend/test/e2e/categories.e2e-spec.ts`, `backend/test/e2e/items.e2e-spec.ts`

**Interfaces:**
- Consumes: nothing
- Produces: `CategoriesService.findTree(): Promise<Array<Category & { children: Category[]; _count: { items: number } }>>` — direct counts, includes inactive

- [ ] **Step 1: Write the failing e2e tests**

In `backend/test/e2e/categories.e2e-spec.ts`:

```ts
  describe('GET /categories/tree', () => {
    it('403 as CUSTOMER', async () => {
      await http().get(`${P}/categories/tree`).set(auth(customer)).expect(403);
    });

    it('returns mains with their children and DIRECT item counts', async () => {
      const prisma = getPrisma(app);
      const main = await createCategory(prisma, { name: 'Tree Main' });
      const sub = await createSubCategory(prisma, main.id, { name: 'Tree Sub' });
      await createItem(prisma, { categoryId: sub.id });

      const res = await http().get(`${P}/categories/tree`).set(auth(admin)).expect(200);
      const node = res.body.find((c: any) => c.id === main.id);
      expect(node.children.map((c: any) => c.id)).toContain(sub.id);
      expect(node._count.items).toBe(0); // direct count, NOT rolled up
      expect(node.children.find((c: any) => c.id === sub.id)._count.items).toBe(1);
    });

    it('includes inactive categories', async () => {
      const prisma = getPrisma(app);
      const hidden = await createCategory(prisma, { name: 'Hidden Main', isActive: false });
      const res = await http().get(`${P}/categories/tree`).set(auth(admin)).expect(200);
      expect(res.body.map((c: any) => c.id)).toContain(hidden.id);
    });
  });
```

In `backend/test/e2e/items.e2e-spec.ts`:

```ts
  describe('sub-category rule', () => {
    it('400 when creating an item on a main category', async () => {
      const res = await http().post(`${P}/items`).set(auth(admin))
        .send({ name: 'On A Main', categoryId }) // `categoryId` is a root category
        .expect(400);
      expect(res.body.message).toMatch(/sub-category/i);
    });

    it('201 when creating an item on a sub category', async () => {
      const prisma = getPrisma(app);
      const sub = await createSubCategory(prisma, categoryId);
      await http().post(`${P}/items`).set(auth(admin))
        .send({ name: 'On A Sub', categoryId: sub.id })
        .expect(201);
    });
  });
```

- [ ] **Step 2: Run them and confirm they fail**

```bash
cd backend && npm run test:e2e -- "categories.e2e-spec|items.e2e-spec"
```

Expected: FAIL — `/categories/tree` 404s, and creating on a main category still returns 201.

- [ ] **Step 3: Implement `findTree`**

In `backend/src/categories/categories.service.ts`:

```ts
  /**
   * Admin view of the taxonomy: every main category with its children, including
   * inactive ones, and DIRECT item counts per node. Deliberately does not use
   * rollUpItemCounts — the admin needs to see which node actually holds products.
   */
  async findTree() {
    return this.prisma.category.findMany({
      where: { parentId: null },
      include: {
        children: {
          include: { _count: { select: { items: true } } },
          orderBy: { order: 'asc' },
        },
        _count: { select: { items: true } },
      },
      orderBy: { order: 'asc' },
    });
  }
```

- [ ] **Step 4: Add the route above any `:id` route**

In `backend/src/categories/categories.controller.ts`, add the handler before `@Get(':id')` (and before `@Get(':slug')` if one exists):

```ts
  @Get('tree')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Full category tree with direct item counts (Admin only)' })
  findTree() {
    return this.categoriesService.findTree();
  }
```

Match the guard style already used in that controller — if the class is globally guarded and public routes are marked `@Public()`, simply omit `@UseGuards` and keep `@Roles('ADMIN')`.

- [ ] **Step 5: Enforce the sub-category rule**

In `backend/src/items/items.service.ts`, both in `create` (after the category lookup at ~line 55) and in `update` (after the lookup at ~line 147):

```ts
    if (!category.parentId) {
      throw new BadRequestException('Items must be assigned to a sub-category');
    }
```

Import `BadRequestException` from `@nestjs/common`.

- [ ] **Step 6: Fix the fixtures the rule now breaks**

The rule is service-level, so fixtures writing via Prisma are unaffected. But any existing e2e test that `POST`s an item with a root `categoryId` will now 400. Find them:

```bash
cd backend && grep -rn "post(\`\${P}/items\`)" test/e2e | grep -v items-admin
```

For each suite, change its `beforeAll` to create a sub-category (`createSubCategory(prisma, main.id)`) and point `categoryId` at that instead of the root.

- [ ] **Step 7: Run the full e2e suite**

```bash
cd backend && npm run test:e2e
```

Expected: PASS. This step is the real gate — the sub-only rule touches every suite that creates items through the API.

- [ ] **Step 8: Commit**

```bash
git add backend/src backend/test
git commit -m "feat(categories): admin tree endpoint and sub-category-only rule for items"
```

---

### Task 8: Category tree page and the cascading picker

**Files:**
- Create: `frontend-admin/components/ui/main-sub-category-select.tsx`
- Create: `frontend-admin/app/dashboard/categories/CategoryTree.tsx`
- Modify: `frontend-admin/app/dashboard/categories/page.tsx`
- Modify: `frontend-admin/app/dashboard/items/new/page.tsx`, `frontend-admin/app/dashboard/items/[id]/edit/page.tsx`
- Modify: `frontend-admin/lib/api/client.ts`

**Interfaces:**
- Consumes: `GET /categories/tree` (Task 7)
- Produces:
  - `apiClient.getCategoryTree(): Promise<CategoryTreeNode[]>`
  - `<MainSubCategorySelect value onChange tree />` — `value` is the **sub**-category id; the component derives the main from `parent`

- [ ] **Step 1: Add the API method**

```ts
  async getCategoryTree(): Promise<CategoryTreeNode[]> {
    const { data } = await this.client.get('/categories/tree');
    return data;
  }
```

with `export type CategoryTreeNode = Category & { children: CategoryTreeNode[]; _count: { items: number } };` in `frontend-admin/lib/types.ts`.

- [ ] **Step 2: Build the cascading picker**

Create `frontend-admin/components/ui/main-sub-category-select.tsx`: two `Select`s side by side. The first lists main categories; the second lists the selected main's children and is disabled until a main is chosen. `onChange` fires only with a sub-category id. When `value` is supplied, pre-select the main by finding the parent of that sub. Show `nameAr` beside `name` where present. This replaces the flat `CategorySelect` **on item forms only** — the category form keeps `CategorySelect` for choosing a parent.

- [ ] **Step 3: Use it on both item forms**

In `items/new/page.tsx` and `items/[id]/edit/page.tsx`, swap the flat category `Select` for `<MainSubCategorySelect/>` and add an Active `Switch` bound to `isActive` (defaulting to `true` on the new-item form).

- [ ] **Step 4: Build the tree page**

Create `frontend-admin/app/dashboard/categories/CategoryTree.tsx` — main rows with an expand chevron, name (EN + AR), a direct item-count badge, an Active/Inactive badge, Edit and "Add sub-category" actions; children render indented with the same actions. Render it from `categories/page.tsx` in place of the flat list, fed by `getCategoryTree()`.

- [ ] **Step 5: Typecheck and build**

```bash
cd frontend-admin && npx tsc --noEmit && npm run build
```

Expected: no errors.

- [ ] **Step 6: Verify in the running app**

Open `/dashboard/categories` and confirm the tree expands with counts. Then open `/dashboard/items/new` and confirm choosing a main filters the sub list, and that saving without a sub is blocked. Finally, on `/dashboard/items`, use the **⚠ On a main category** filter and bulk-recategorize the results into a sub.

- [ ] **Step 7: Commit**

```bash
git add frontend-admin
git commit -m "feat(admin): category tree view and cascading main/sub picker"
```

---

## Phase 5 — Import / export

### Task 9: Excel export

**Files:**
- Create: `backend/src/items/catalog-io.service.ts`, `backend/src/items/catalog-io.service.spec.ts`
- Create: `backend/test/e2e/catalog-io.e2e-spec.ts`
- Modify: `backend/src/items/items.controller.ts`, `backend/src/items/items.module.ts`

**Interfaces:**
- Consumes: `ItemsAdminService.buildWhere` (Task 3)
- Produces:
  - `CATALOG_COLUMNS: readonly string[]` — the exact export header row
  - `CatalogIoService.toRows(items): CatalogRow[]`
  - `CatalogIoService.export(dto: SearchItemsDto, ids?: string[]): Promise<Buffer>`

- [ ] **Step 1: Write the failing unit test**

Create `backend/src/items/catalog-io.service.spec.ts`:

```ts
import * as XLSX from 'xlsx';
import { CatalogIoService, CATALOG_COLUMNS } from './catalog-io.service';

describe('CatalogIoService.toRows', () => {
  const service = new CatalogIoService({} as any, {} as any, {} as any);

  const item = {
    id: 'item-1',
    name: 'Traction Machine',
    nameAr: 'ماكينة جر',
    slug: 'ماكينة-جر',
    description: 'desc',
    descriptionAr: 'وصف',
    brand: 'Ziehl',
    isActive: true,
    minStock: 5,
    length: 1, width: 2, height: 3, weight: 4,
    images: ['https://cdn/a.jpg', 'https://cdn/b.jpg'],
    specifications: { power: '5kW' },
    category: { slug: 'traction' },
  } as any;

  it('emits every catalog column', () => {
    const [row] = service.toRows([item]);
    expect(Object.keys(row)).toEqual([...CATALOG_COLUMNS]);
  });

  it('flattens images to a comma-separated list and specs to JSON', () => {
    const [row] = service.toRows([item]);
    expect(row.images).toBe('https://cdn/a.jpg,https://cdn/b.jpg');
    expect(JSON.parse(row.specifications)).toEqual({ power: '5kW' });
  });

  it('writes the category slug, not its id', () => {
    const [row] = service.toRows([item]);
    expect(row.categorySlug).toBe('traction');
  });

  it('preserves Arabic text through an xlsx round-trip', () => {
    const rows = service.toRows([item]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Items');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    const back = XLSX.utils.sheet_to_json(XLSX.read(buf, { type: 'buffer' }).Sheets.Items) as any[];
    expect(back[0].nameAr).toBe('ماكينة جر');
  });
});
```

- [ ] **Step 2: Run it and confirm it fails**

```bash
cd backend && npm test -- catalog-io
```

Expected: FAIL — module not found.

- [ ] **Step 3: Implement export**

Create `backend/src/items/catalog-io.service.ts`:

```ts
import { Injectable } from '@nestjs/common';
import * as XLSX from 'xlsx';
import { PrismaService } from '../prisma/prisma.service';
import { ItemsService } from './items.service';
import { ItemsAdminService } from './items-admin.service';
import { SearchItemsDto } from './dto/search-items.dto';

/**
 * The import/export contract. `slug` is exported for reference and IGNORED on
 * import: product slugs are live Arabic SEO URLs already in the sitemap, and a
 * stray paste must not silently break them.
 */
export const CATALOG_COLUMNS = [
  'id', 'name', 'nameAr', 'slug', 'description', 'descriptionAr',
  'categorySlug', 'brand', 'isActive', 'minStock',
  'length', 'width', 'height', 'weight', 'images', 'specifications',
] as const;

export type CatalogRow = Record<(typeof CATALOG_COLUMNS)[number], any>;

@Injectable()
export class CatalogIoService {
  constructor(
    private prisma: PrismaService,
    private itemsService: ItemsService,
    private itemsAdmin: ItemsAdminService,
  ) {}

  toRows(items: any[]): CatalogRow[] {
    return items.map((i) => ({
      id: i.id,
      name: i.name,
      nameAr: i.nameAr ?? '',
      slug: i.slug ?? '',
      description: i.description ?? '',
      descriptionAr: i.descriptionAr ?? '',
      categorySlug: i.category?.slug ?? '',
      brand: i.brand ?? '',
      isActive: i.isActive ? 'TRUE' : 'FALSE',
      minStock: i.minStock ?? 0,
      length: i.length ?? '',
      width: i.width ?? '',
      height: i.height ?? '',
      weight: i.weight ?? '',
      images: Array.isArray(i.images) ? i.images.join(',') : '',
      specifications: i.specifications ? JSON.stringify(i.specifications) : '',
    }));
  }

  async export(dto: SearchItemsDto, ids?: string[]): Promise<Buffer> {
    const where = ids?.length
      ? { id: { in: ids } }
      : await this.itemsAdmin.buildWhere(dto);

    const items = await this.prisma.item.findMany({
      where,
      include: { category: true },
      orderBy: { name: 'asc' },
    });

    const worksheet = XLSX.utils.json_to_sheet(this.toRows(items), {
      header: [...CATALOG_COLUMNS],
    });
    worksheet['!cols'] = CATALOG_COLUMNS.map(() => ({ wch: 22 }));

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Items');
    return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  }
}
```

- [ ] **Step 4: Run the unit test to verify it passes**

```bash
cd backend && npm test -- catalog-io
```

Expected: PASS.

- [ ] **Step 5: Wire the route**

In `items.controller.ts`, above `@Get(':id')`:

```ts
  @Get('export')
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Export items to Excel (Admin only)' })
  async export(@Query() dto: SearchItemsDto, @Query('ids') ids: string, @Res() res: Response) {
    const buffer = await this.catalogIo.export(dto, ids ? ids.split(',') : undefined);
    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="items.xlsx"',
      'Content-Length': String(buffer.length),
    });
    res.end(buffer);
  }
```

Import `Res` from `@nestjs/common` and `Response` from `express`. Register `CatalogIoService` in `items.module.ts`.

- [ ] **Step 6: Write and run the e2e test**

Create `backend/test/e2e/catalog-io.e2e-spec.ts` with the 401/403 matrix for `GET /items/export` and:

```ts
  it('returns an xlsx whose rows match the filter', async () => {
    const res = await http()
      .get(`${P}/items/export?categoryId=${subAId}`)
      .set(auth(admin))
      .expect(200)
      .buffer()
      .parse((r, cb) => {
        const chunks: Buffer[] = [];
        r.on('data', (c) => chunks.push(Buffer.from(c)));
        r.on('end', () => cb(null, Buffer.concat(chunks)));
      });

    expect(res.headers['content-type']).toMatch(/spreadsheetml/);
    const sheet = XLSX.read(res.body, { type: 'buffer' });
    const rows = XLSX.utils.sheet_to_json(sheet.Sheets.Items) as any[];
    expect(rows.map((r) => r.name).sort()).toEqual(['Alpha Machine']);
  });
```

```bash
cd backend && npm run test:e2e -- catalog-io
```

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add backend/src/items backend/test
git commit -m "feat(items): Excel export of the filtered catalog"
```

---

### Task 10: Excel import with dry run

**Files:**
- Modify: `backend/src/items/catalog-io.service.ts`, `backend/src/items/catalog-io.service.spec.ts`
- Modify: `backend/src/items/items.controller.ts`
- Create: `backend/src/items/dto/import-items.dto.ts`
- Test: `backend/test/e2e/catalog-io.e2e-spec.ts`

**Interfaces:**
- Consumes: `CATALOG_COLUMNS`, `toRows` (Task 9)
- Produces:
  - `ImportRowResult { row: number; action: 'create'|'update'|'error'; itemId?: string; name?: string; error?: string; payload?: CreateItemDto | UpdateItemDto }` — `payload` is the validated, Prisma-ready field set the commit pass hands to `ItemsService`; it is stripped from the HTTP response by `summarise`
  - `CatalogIoService.parseRows(buffer: Buffer): Promise<ImportRowResult[]>`
  - `CatalogIoService.summarise(rows: ImportRowResult[], dryRun: boolean): ImportReport`
  - `ImportReport { dryRun: boolean; total: number; created: number; updated: number; errors: number; rows: ImportRowResult[] }`
  - `CatalogIoService.import(adminUserId: string, buffer: Buffer, dryRun: boolean): Promise<ImportReport>`

- [ ] **Step 1: Write the failing unit tests for parsing**

Append to `catalog-io.service.spec.ts` a `describe('parseRows')` covering: `isActive` accepting `TRUE/false/1/0/نعم/لا`; `images` splitting on commas and trimming; `specifications` rejecting malformed JSON with a readable error; blank `id` → `create`; present `id` → `update`; a missing `name` on a create row → error; a `categorySlug` that resolves to a main category → error mentioning "sub-category".

- [ ] **Step 2: Run and confirm failure**

```bash
cd backend && npm test -- catalog-io
```

Expected: FAIL — `parseRows` is not defined.

- [ ] **Step 3: Implement parsing and import**

Add to `CatalogIoService`. Parse with `XLSX.utils.sheet_to_json(sheet, { defval: '' })`, then validate each row into an `ImportRowResult`. Rules:

- reject the file with `400` if it has more than 2,000 data rows;
- `id` blank → create, requires `name` and a `categorySlug` resolving to a category with `parentId !== null`;
- `id` present → must exist, else `error: 'No item with id <x>'`;
- `isActive`: `TRUE/true/1/نعم` → `true`; `FALSE/false/0/لا` → `false`; blank → leave unchanged (or `true` on create);
- numeric fields: blank → unchanged; non-numeric or negative → error;
- `images`: split on `,`, trim, drop empties;
- `specifications`: blank → unchanged; otherwise `JSON.parse` inside a `try/catch` producing `error: 'specifications is not valid JSON'`;
- **`slug` is read and discarded.**

Then:

```ts
  async import(adminUserId: string, buffer: Buffer, dryRun: boolean): Promise<ImportReport> {
    const parsed = await this.parseRows(buffer);

    if (dryRun) {
      return this.summarise(parsed, true);
    }

    for (const row of parsed) {
      if (row.action === 'error') continue;
      try {
        if (row.action === 'create') {
          // Routed through ItemsService so the item gets its Arabic slug and an
          // activity-log entry, exactly like a hand-created product.
          const created = await this.itemsService.create(adminUserId, row.payload);
          row.itemId = created.id;
        } else {
          await this.itemsService.update(adminUserId, row.itemId!, row.payload);
        }
      } catch (e: any) {
        row.action = 'error';
        row.error = e?.message ?? 'Failed to save';
      }
    }

    return this.summarise(parsed, false);
  }
```

Valid rows apply even when others fail — the dry run already showed the errors.

- [ ] **Step 4: Run the unit tests to verify they pass**

```bash
cd backend && npm test -- catalog-io
```

Expected: PASS.

- [ ] **Step 5: Wire the route**

```ts
  @Post('import')
  @Roles('ADMIN')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024, files: 1 } }))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Import items from Excel; pass dryRun=true to preview (Admin only)' })
  import(
    @CurrentUser('id') adminUserId: string,
    @UploadedFile() file: Express.Multer.File,
    @Body('dryRun') dryRun: string,
  ) {
    if (!file) throw new BadRequestException('No file uploaded');
    return this.catalogIo.import(adminUserId, file.buffer, dryRun === 'true');
  }
```

- [ ] **Step 6: Write the round-trip idempotency e2e test**

This is the strongest guarantee in the plan — append to `catalog-io.e2e-spec.ts`:

```ts
  it('round-trips: export then re-import unchanged makes no modifications', async () => {
    const prisma = getPrisma(app);
    const before = await prisma.item.findMany({ orderBy: { id: 'asc' } });

    const exported = await http().get(`${P}/items/export`).set(auth(admin))
      .expect(200).buffer().parse(collectBuffer);

    const report = await http().post(`${P}/items/import`).set(auth(admin))
      .attach('file', exported.body, 'items.xlsx')
      .field('dryRun', 'false')
      .expect(201);

    expect(report.body.created).toBe(0);
    expect(report.body.errors).toBe(0);

    const after = await prisma.item.findMany({ orderBy: { id: 'asc' } });
    expect(after.map((i) => ({ ...i, updatedAt: undefined })))
      .toEqual(before.map((i) => ({ ...i, updatedAt: undefined })));
  });

  it('dryRun writes nothing', async () => {
    const prisma = getPrisma(app);
    const countBefore = await prisma.item.count();
    const buf = buildSheet([{ name: 'Dry Run Product', categorySlug: subASlug }]);

    const res = await http().post(`${P}/items/import`).set(auth(admin))
      .attach('file', buf, 'new.xlsx').field('dryRun', 'true').expect(201);

    expect(res.body.created).toBe(1);
    expect(await prisma.item.count()).toBe(countBefore);
  });

  it('applies valid rows and reports invalid ones', async () => {
    const buf = buildSheet([
      { name: 'Good Product', categorySlug: subASlug },
      { name: '', categorySlug: subASlug },
      { name: 'Bad Category', categorySlug: mainSlug },
    ]);

    const res = await http().post(`${P}/items/import`).set(auth(admin))
      .attach('file', buf, 'mixed.xlsx').field('dryRun', 'false').expect(201);

    expect(res.body.created).toBe(1);
    expect(res.body.errors).toBe(2);
    expect(res.body.rows.find((r: any) => r.row === 3).error).toMatch(/sub-category/i);
  });
```

Define `collectBuffer` (the `.parse` callback from Task 9) and a `buildSheet(rows)` helper at the top of the file that writes a sheet named `Items` with `CATALOG_COLUMNS` headers.

- [ ] **Step 7: Run the e2e tests**

```bash
cd backend && npm run test:e2e -- catalog-io
```

Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add backend/src/items backend/test
git commit -m "feat(items): Excel import with dry-run preview and per-row reporting"
```

---

### Task 11: Import/export UI

**Files:**
- Create: `frontend-admin/app/dashboard/items/ImportDialog.tsx`
- Modify: `frontend-admin/app/dashboard/items/page.tsx`, `frontend-admin/lib/api/client.ts`

**Interfaces:**
- Consumes: `GET /items/export`, `POST /items/import` (Tasks 9–10)
- Produces: `apiClient.exportItems(params, ids?): Promise<Blob>`, `apiClient.importItems(file: File, dryRun: boolean): Promise<ImportReport>`

- [ ] **Step 1: Add the API methods**

`exportItems` must request `responseType: 'blob'` and the caller triggers a download via an object URL. `importItems` builds `FormData` with `file` and `dryRun`.

- [ ] **Step 2: Build the dialog**

Create `ImportDialog.tsx`: a file input accepting `.xlsx`, which on selection immediately calls `importItems(file, true)` and renders the report — three count chips (create / update / error) above a scrollable table of `row · action · name · error`. The Confirm button is disabled while every row is an error, and calls `importItems(file, false)`, then toasts the result and refetches the list.

- [ ] **Step 3: Wire the header buttons**

Add Import and Export buttons to the products page header. Export sends the current filter params; when a selection is active it sends `ids` instead.

- [ ] **Step 4: Typecheck and build**

```bash
cd frontend-admin && npx tsc --noEmit && npm run build
```

Expected: no errors.

- [ ] **Step 5: Verify in the running app**

Export the catalog, open the file, change one product's `nameAr`, re-import: the preview must show exactly one update and zero errors, and the change must be visible in the table afterwards.

- [ ] **Step 6: Commit**

```bash
git add frontend-admin
git commit -m "feat(admin): catalog import dialog with dry-run preview and export button"
```

---

## Phase 6 — Product request images

### Task 12: Trader image upload and admin gallery

**Files:**
- Modify: `frontend-trader/app/dashboard/item-requests/page.tsx`, `frontend-trader/lib/i18n/translations.ts`
- Modify: `frontend-admin/app/dashboard/item-requests/page.tsx`

**Interfaces:**
- Consumes: `POST /upload/image` (already JWT-only, no role restriction), `CreateItemRequestDto.images?: string[]` (already accepted)
- Produces: nothing backend-side — UI only

- [ ] **Step 1: Add the upload control to the trader form**

In `frontend-trader/app/dashboard/item-requests/page.tsx`, add `images: string[]` to the form state. Render a drop zone plus a file input accepting `image/jpeg,image/png,image/webp,image/gif`, max 5 files. Each selected file posts to `/upload/image` through the trader `apiClient` (the same helper `frontend-trader/app/dashboard/settings/page.tsx` already uses), and the returned `url` is appended to `images`. Show thumbnails with a remove button and a per-file uploading spinner. Include `images` in the create payload.

- [ ] **Step 2: Add the AR/EN strings**

In `frontend-trader/lib/i18n/translations.ts`, add keys for the drop-zone label, "Add photos", "Max 5 images", the per-file error, and "Rejection reason" — with both Arabic and English values, matching the file's existing shape.

- [ ] **Step 3: Show images and the rejection reason in the trader list**

Render each request's `images` as a thumbnail strip. On rows with `status === 'REJECTED'`, show `rejectionReason` in a destructive-styled callout rather than as plain body text.

- [ ] **Step 4: Show the gallery in the admin review page**

In `frontend-admin/app/dashboard/item-requests/page.tsx`, render `req.images` as a thumbnail row inside the request card (click to open full size in a `Dialog`), and repeat it inside the approve dialog so the reviewer sees what they are approving. No payload change is needed — `approve` already falls through to `request.images`.

- [ ] **Step 5: Typecheck and build both apps**

```bash
cd frontend-trader && npx tsc --noEmit && npm run build
cd ../frontend-admin && npx tsc --noEmit && npm run build
```

Expected: no errors.

- [ ] **Step 6: Verify the flow end to end**

As a trader, submit a request with two photos. As an admin, confirm both appear in the review card, approve it, then confirm the created product carries both images on `/dashboard/items`.

- [ ] **Step 7: Commit**

```bash
git add frontend-trader frontend-admin
git commit -m "feat(item-requests): trader image upload and admin image gallery"
```

---

## Final verification

- [ ] **Full backend unit suite**

```bash
cd backend && npm test
```

- [ ] **Full backend e2e suite against real MySQL**

```bash
cd backend && npm run test:db:up && npm run test:e2e
```

- [ ] **Typecheck all three frontends**

```bash
cd frontend-admin && npx tsc --noEmit
cd ../frontend-trader && npx tsc --noEmit
cd ../frontend-client && npx tsc --noEmit
```

- [ ] **Verify the orphan count against production, not localhost**

The local dev DB holds ~43 items; production holds 1,291. Before announcing the category cleanup as done, run the ⚠ orphan filter against production data and record the real count.

- [ ] **Deploy order**

The `isActive` migration must run before the storefront filter code goes live, or the filter references a column that does not exist. Deploy the migration through the existing pipeline first, then the application.
