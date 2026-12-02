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
 * Creates a child category under `parentId`. Items may only be attached to
 * these — the sub-category rule rejects a main category (one with no parent).
 */
export async function createSubCategory(
  prisma: PrismaClient,
  parentId: string,
  overrides: Record<string, any> = {},
) {
  return createCategory(prisma, { parentId, ...overrides });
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
    // Checkout only ships to store countries (geo_countries.storeEnabled, EG
    // seeded by truncateAll), so fixture sections belong to Egypt.
    const country =
      (await prisma.sectionCountry.findUnique({ where: { code: 'EG' } })) ??
      (await prisma.sectionCountry.create({
        data: { name: `Egypt ${n}`, nameAr: 'مصر', code: 'EG', isActive: true },
      }));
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
 * Creates a Project (+ one ProjectSpecification at elevatorIndex 0).
 * Requires `installerId` in overrides. Spec overrides go in `specOverrides`.
 * Returns the project with `specifications` included.
 */
export async function createProject(
  prisma: PrismaClient,
  overrides: Record<string, any> & { installerId: string },
  specOverrides: Record<string, any> = {},
) {
  const n = uniq();
  const project = await prisma.project.create({
    data: {
      name: `Test Project ${n}`,
      buildingsCount: 1,
      floorsPerBuilding: 6,
      elevatorsCount: 1,
      status: 'DRAFT',
      ...overrides,
    },
  });
  await prisma.projectSpecification.create({
    data: {
      projectId: project.id,
      elevatorIndex: 0,
      capacityKg: 630,
      speedMps: 1.0,
      stops: 6,
      doorType: 'AUTOMATIC',
      machineType: 'GEARLESS',
      controlType: 'MICROPROCESSOR',
      features: [],
      ...specOverrides,
    },
  });
  return prisma.project.findUniqueOrThrow({
    where: { id: project.id },
    include: { specifications: true },
  });
}

/**
 * Creates a ProjectOrder (+ its backing Project). Requires `userId`
 * (customer) and `traderId` (TraderProfile id). Pass `items` as
 * [{ itemId, quantity, unitPrice }] to create ProjectOrderItems
 * (totalPrice computed). Default total is 500.
 */
export async function createProjectOrder(
  prisma: PrismaClient,
  overrides: Record<string, any> & { userId: string; traderId: string },
  items: Array<{ itemId: string; quantity: number; unitPrice: number }> = [],
) {
  const n = uniq();
  const { projectId: givenProjectId, items: _i, ...rest } = overrides as any;
  let projectId: string = givenProjectId;
  if (!projectId) {
    const project = await createProject(prisma, { installerId: overrides.userId });
    projectId = project.id;
  }
  const projectOrder = await prisma.projectOrder.create({
    data: {
      orderNumber: `PRJ-TEST-${n}`,
      projectId,
      status: 'PENDING',
      paymentStatus: 'PENDING',
      total: 500,
      currency: 'EGP',
      ...rest,
      items: items.length
        ? {
            create: items.map((it) => ({
              itemId: it.itemId,
              quantity: it.quantity,
              unitPrice: it.unitPrice,
              totalPrice: it.unitPrice * it.quantity,
            })),
          }
        : undefined,
    },
    include: { items: true },
  });

  // Project orders are backed by the trader's supplier listings. Seed the
  // listing and reserve the quantity so the PENDING -> CONFIRMED transition
  // (which converts the reservation into a real stock decrement) can succeed.
  for (const it of items) {
    await prisma.supplierListing.upsert({
      where: {
        itemId_supplierId: {
          supplierId: overrides.traderId,
          itemId: it.itemId,
        },
      },
      create: {
        supplierId: overrides.traderId,
        itemId: it.itemId,
        supplierPrice: it.unitPrice,
        stock: it.quantity + 10,
        reservedStock: it.quantity,
        leadTimeDays: 2,
        status: 'ACTIVE',
      },
      update: {
        stock: { increment: it.quantity },
        reservedStock: { increment: it.quantity },
      },
    });
  }

  return projectOrder;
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

/**
 * Creates a DELIVERED Order with one OrderItem that is mapped to a SubOrder
 * (owned by `traderId`) via a SubOrderItem — the exact shape ReturnsService
 * needs to resolve a return to its trader. Returns
 * `{ order, orderItem, subOrder }`. Pass `itemId` to reuse an Item, otherwise
 * one is created. `quantity` defaults to 3 (so partial-quantity returns work).
 * Order status defaults to DELIVERED so returns are eligible.
 */
export async function createReturnableOrder(
  prisma: PrismaClient,
  overrides: Record<string, any> & { userId: string; traderId: string },
) {
  const n = uniq();
  const {
    userId,
    traderId,
    itemId: givenItemId,
    quantity = 3,
    orderStatus = 'DELIVERED',
    ...rest
  } = overrides as any;

  let itemId: string = givenItemId;
  if (!itemId) {
    itemId = (await createItem(prisma)).id;
  }

  const order = await prisma.order.create({
    data: {
      orderNumber: `RET-ORD-${n}`,
      userId,
      total: 1000,
      status: orderStatus,
      paymentStatus: 'PAID',
      ...rest,
    },
  });

  const orderItem = await prisma.orderItem.create({
    data: {
      orderId: order.id,
      itemId,
      quantity,
      price: 100,
      subtotal: 100 * quantity,
    },
  });

  const subOrder = await prisma.subOrder.create({
    data: {
      orderId: order.id,
      traderId,
      status: 'DELIVERED',
      total: 100 * quantity,
      internalPrice: 80 * quantity,
      adminMargin: 20 * quantity,
    },
  });

  await prisma.subOrderItem.create({
    data: { subOrderId: subOrder.id, orderItemId: orderItem.id },
  });

  return { order, orderItem, subOrder };
}
