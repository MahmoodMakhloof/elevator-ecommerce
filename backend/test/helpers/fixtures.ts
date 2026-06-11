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
