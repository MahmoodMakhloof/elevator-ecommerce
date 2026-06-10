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
