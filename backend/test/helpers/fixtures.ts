import { PrismaClient } from '@prisma/client';

/**
 * Fixture factories for e2e tests. Each factory inserts a real row with
 * unique-safe defaults; pass `overrides` to pin specific fields.
 */

let counter = 0;
const uniq = () => `${Date.now()}-${++counter}-${process.pid}`;

export async function createCategory(
  prisma: PrismaClient,
  overrides: Record<string, any> = {},
) {
  const n = uniq();
  return prisma.category.create({
    data: {
      name: `Test Category ${n}`,
      slug: `test-category-${n}`,
      isActive: true,
      ...overrides,
    },
  });
}

/**
 * Creates a User (role TRADER) + TraderProfile pair directly in the DB.
 * `overrides` apply to the TraderProfile (e.g. isActive, isVerified).
 * Returns the profile with its user included.
 */
export async function createTrader(
  prisma: PrismaClient,
  overrides: Record<string, any> = {},
) {
  const n = uniq();
  const user = await prisma.user.create({
    data: {
      email: `fixture-trader-${n}@test.local`,
      password: 'not-a-real-hash',
      name: `Fixture Trader ${n}`,
      role: 'TRADER',
      isActive: true,
    },
  });
  return prisma.traderProfile.create({
    data: {
      userId: user.id,
      companyName: `Fixture Co ${n}`,
      companySlug: `fixture-co-${n}`,
      isActive: true,
      isVerified: true,
      ...overrides,
    },
    include: { user: true },
  });
}

export async function createSection(
  prisma: PrismaClient,
  overrides: Record<string, any> = {},
) {
  const n = uniq();
  // Section requires a Country; create one unless a countryId was provided.
  let countryId: string = overrides.countryId;
  if (!countryId) {
    const country = await prisma.country.create({
      data: {
        name: `Test Country ${n}`,
        code: `T-${n}`,
        isActive: true,
      },
    });
    countryId = country.id;
  }
  const { countryId: _ignored, ...rest } = overrides;
  return prisma.section.create({
    data: {
      name: `Test Section ${n}`,
      countryId,
      latitude: 30.0444,
      longitude: 31.2357,
      isActive: true,
      ...rest,
    },
  });
}

/**
 * Creates an Item. Creates a Category automatically unless `categoryId`
 * is provided in overrides.
 */
export async function createItem(
  prisma: PrismaClient,
  overrides: Record<string, any> = {},
) {
  const n = uniq();
  let categoryId: string = overrides.categoryId;
  if (!categoryId) {
    const category = await createCategory(prisma);
    categoryId = category.id;
  }
  const { categoryId: _ignored, ...rest } = overrides;
  return prisma.item.create({
    data: {
      name: `Test Item ${n}`,
      categoryId,
      ...rest,
    },
  });
}

/**
 * Creates a SupplierListing for an item. Requires `itemId` and `supplierId`
 * (TraderProfile id) in overrides; everything else has sane defaults.
 */
export async function createListing(
  prisma: PrismaClient,
  overrides: Record<string, any> & { itemId: string; supplierId: string },
) {
  return prisma.supplierListing.create({
    data: {
      supplierPrice: 100,
      stock: 10,
      leadTimeDays: 2,
      status: 'ACTIVE',
      ...overrides,
    },
  });
}

/**
 * Creates a SubOrder for an order. Requires `orderId` in overrides;
 * pass `traderId` to assign a trader (e.g. for review flows).
 */
export async function createSubOrder(
  prisma: PrismaClient,
  overrides: Record<string, any> & { orderId: string },
) {
  return prisma.subOrder.create({
    data: {
      total: 1000,
      status: 'PENDING',
      ...overrides,
    },
  });
}

/**
 * Creates an Order. Requires `userId` in overrides.
 */
export async function createOrder(
  prisma: PrismaClient,
  overrides: Record<string, any> & { userId: string },
) {
  const n = uniq();
  return prisma.order.create({
    data: {
      orderNumber: `TEST-ORD-${n}`,
      total: 1000,
      status: 'PENDING',
      paymentStatus: 'PENDING',
      ...overrides,
    },
  });
}
