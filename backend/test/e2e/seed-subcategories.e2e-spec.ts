import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { applySubCategories, SUB_CATEGORIES } from '../../prisma/seed-subcategories';

const P = '/api/v1';

/**
 * The four mains that shipped with no children at all. A supplier who picked
 * one of them could never get the request approved, because approval is bound
 * by the sub-category rule and there was no leaf to approve onto.
 */
const STRANDED_MAINS = [
  { slug: 'safety-equipment', name: 'Safety Equipment', nameAr: 'معدات السلامة' },
  { slug: 'cables', name: 'Cables', nameAr: 'كابلات' },
  { slug: 'rails', name: 'Rails', nameAr: 'قضبان' },
  { slug: 'accessories', name: 'Accessories', nameAr: 'إكسسوارات' },
];

describe('seed-subcategories (e2e)', () => {
  let app: INestApplication;
  let admin: TestActor;
  let trader: TestActor;

  beforeAll(async () => {
    app = await createTestApp();
    const prisma = getPrisma(app);
    await truncateAll(prisma);
    admin = await createActor(app, 'ADMIN');
    trader = await createActor(app, 'TRADER');

    for (const [order, main] of STRANDED_MAINS.entries()) {
      await prisma.category.create({
        data: { ...main, isActive: true, order: order + 1 },
      });
    }
    // Products stranded directly on a main, exactly as prisma/seed.ts leaves them.
    const cables = await prisma.category.findUnique({ where: { slug: 'cables' } });
    const accessories = await prisma.category.findUnique({ where: { slug: 'accessories' } });
    await prisma.item.create({
      data: {
        name: 'Steel Suspension Cable 12mm',
        nameAr: 'كابل تعليق فولاذي 12 مم',
        categoryId: cables!.id,
      },
    });
    await prisma.item.create({
      data: {
        name: 'Light Curtain Safety Device',
        nameAr: 'جهاز أمان الستارة الضوئية',
        categoryId: accessories!.id,
      },
    });
    await prisma.item.create({
      data: { name: 'Mystery Part 7', categoryId: accessories!.id },
    });
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  it('gives every one of the four stranded mains real leaf sub-categories', async () => {
    const prisma = getPrisma(app);

    for (const main of STRANDED_MAINS) {
      const before = await prisma.category.count({
        where: { parent: { slug: main.slug } },
      });
      expect(before).toBe(0);
    }

    const report = await applySubCategories(prisma);
    expect(report.missingMains).toEqual([]);
    expect(report.conflictingSlugs).toEqual([]);
    expect(report.createdCategories.length).toBe(
      SUB_CATEGORIES.reduce((n, m) => n + m.children.length, 0),
    );

    for (const main of STRANDED_MAINS) {
      const children = await prisma.category.findMany({
        where: { parent: { slug: main.slug } },
      });
      expect(children.length).toBeGreaterThan(0);
      for (const child of children) {
        expect(child.nameAr).toMatch(/[؀-ۿ]/);
        expect(child.name).toMatch(/[A-Za-z]/);
      }
    }
  });

  it('re-files the stranded products, and only the unambiguous ones', async () => {
    const prisma = getPrisma(app);

    const cable = await prisma.item.findFirst({
      where: { name: 'Steel Suspension Cable 12mm' },
      include: { category: true },
    });
    expect(cable!.category.slug).toBe('suspension-ropes');

    // Cross-main on purpose: the curated taxonomy files light curtains with the
    // safety switches, not with the accessories.
    const curtain = await prisma.item.findFirst({
      where: { name: 'Light Curtain Safety Device' },
      include: { category: true },
    });
    expect(curtain!.category.slug).toBe('safety-switches-and-photocells');

    // Nothing claims this one — it stays where it was rather than being guessed at.
    const mystery = await prisma.item.findFirst({
      where: { name: 'Mystery Part 7' },
      include: { category: true },
    });
    expect(mystery!.category.slug).toBe('accessories');
  });

  it('is safe to re-run: the second pass creates nothing', async () => {
    const prisma = getPrisma(app);
    const before = await prisma.category.count();

    const report = await applySubCategories(prisma);
    expect(report.createdCategories).toEqual([]);
    expect(report.existingCategories.length).toBe(
      SUB_CATEGORIES.reduce((n, m) => n + m.children.length, 0),
    );
    expect(report.movedItems).toBe(0);

    expect(await prisma.category.count()).toBe(before);
  });

  it('lets a supplier request a new leaf and the admin approve it', async () => {
    const prisma = getPrisma(app);
    const leaf = await prisma.category.findUnique({ where: { slug: 'overspeed-governors' } });

    const submitted = await http()
      .post(`${P}/item-requests`)
      .set(auth(trader))
      .send({ name: 'OX Overspeed Governor 1.0 m/s', categoryId: leaf!.id })
      .expect(201);

    const approved = await http()
      .patch(`${P}/item-requests/${submitted.body.id}/approve`)
      .set(auth(admin))
      .expect(200);

    expect(approved.body.status).toBe('APPROVED');
    const item = await prisma.item.findUnique({
      where: { id: approved.body.resultingItemId },
      include: { category: true },
    });
    expect(item!.category.slug).toBe('overspeed-governors');
  });

  it('refuses a main category with a reason the admin can show', async () => {
    const prisma = getPrisma(app);
    const main = await prisma.category.findUnique({ where: { slug: 'safety-equipment' } });

    const submitted = await http()
      .post(`${P}/item-requests`)
      .set(auth(trader))
      .send({ name: 'Wrongly Filed Part', categoryId: main!.id })
      .expect(201);

    const res = await http()
      .patch(`${P}/item-requests/${submitted.body.id}/approve`)
      .set(auth(admin))
      .send({ categoryId: main!.id })
      .expect(400);

    expect(res.body.error).toBe('CATEGORY_NOT_LEAF');
    expect(res.body.message).toMatch(/sub-category/i);
    // Names the offending category so the admin knows which one to change.
    expect(res.body.message).toContain('معدات السلامة');

    const still = await prisma.itemRequest.findUnique({ where: { id: submitted.body.id } });
    expect(still!.status).toBe('PENDING');
  });
});
