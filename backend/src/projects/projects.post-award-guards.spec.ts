import { __setManagedAwardingRetiredForTests } from "./managed-awarding";
// Montra-managed awarding is retired (managed-awarding.ts, 410 in production);
// this spec keeps the legacy flow documented with the switch re-enabled.
__setManagedAwardingRetiredForTests(false);
import { Test, TestingModule } from "@nestjs/testing";
import { BadRequestException, NotFoundException } from "@nestjs/common";
import { ProjectsService } from "./projects.service";
import { PrismaService } from "../prisma/prisma.service";
import { MatchingService } from "./matching.service";
import { OffersService } from "./offers.service";

/**
 * Regression tests for post-award project mutation guards documented in
 * audit report 07-projects-rfq-bom.md.
 *
 * These tests verify that:
 *   - update() rejects modification of an awarded project.
 *   - remove() rejects deletion of an awarded project.
 *   - addBomItem/updateBomItem/removeBomItem reject mutation of an awarded project.
 */

describe("ProjectsService post-award mutation guards", () => {
  let service: ProjectsService;
  let prisma: any;

  const installerId = "installer-1";
  const projectId = "proj-1";

  const awardedProject = {
    id: projectId,
    installerId,
    status: "ORDERED",
    _count: { projectOrders: 1 },
  };

  const openProject = {
    id: projectId,
    installerId,
    status: "DRAFT",
    _count: { projectOrders: 0 },
    specifications: [{ id: "spec-1" }],
  };

  beforeEach(() => {
    prisma = {
      project: {
        findFirst: jest.fn().mockResolvedValue(awardedProject),
        update: jest.fn(),
        delete: jest.fn(),
      },
      billOfMaterialItem: {
        findFirst: jest.fn().mockResolvedValue({ id: "bom-1", projectId }),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
        deleteMany: jest.fn(),
      },
      item: {
        findUnique: jest.fn().mockResolvedValue({ id: "item-1", category: { name: "DOOR" } }),
      },
      projectSpecification: {
        findFirst: jest.fn().mockResolvedValue({ id: "spec-1" }),
        update: jest.fn().mockResolvedValue({ id: "spec-1" }),
      },
    };
  });

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProjectsService,
        { provide: PrismaService, useValue: prisma },
        { provide: MatchingService, useValue: {} },
        { provide: OffersService, useValue: { generateOffers: jest.fn() } },
      ],
    }).compile();

    service = module.get<ProjectsService>(ProjectsService);
  });

  it("CRITICAL: update() rejects modification of awarded project", async () => {
    await expect(
      service.update(projectId, installerId, { name: "Changed" } as any)
    ).rejects.toThrow(BadRequestException);
    expect(prisma.project.update).not.toHaveBeenCalled();
  });

  it("CRITICAL: remove() rejects deletion of awarded project", async () => {
    await expect(service.remove(projectId, installerId)).rejects.toThrow(
      BadRequestException
    );
    expect(prisma.project.delete).not.toHaveBeenCalled();
  });

  it("CRITICAL: addBomItem() rejects mutation of awarded project", async () => {
    await expect(
      service.addBomItem(projectId, installerId, {
        itemId: "item-1",
        quantity: 1,
        unit: "PCS",
      } as any)
    ).rejects.toThrow(BadRequestException);
    expect(prisma.billOfMaterialItem.create).not.toHaveBeenCalled();
  });

  it("CRITICAL: updateBomItem() rejects mutation of awarded project", async () => {
    await expect(
      service.updateBomItem(projectId, installerId, "bom-1", { quantity: 5 } as any)
    ).rejects.toThrow(BadRequestException);
    expect(prisma.billOfMaterialItem.update).not.toHaveBeenCalled();
  });

  it("CRITICAL: removeBomItem() rejects mutation of awarded project", async () => {
    await expect(
      service.removeBomItem(projectId, installerId, "bom-1")
    ).rejects.toThrow(BadRequestException);
    expect(prisma.billOfMaterialItem.delete).not.toHaveBeenCalled();
  });

  it("HIGH: update() still allows modification of unawarded project", async () => {
    prisma.project.findFirst.mockResolvedValue(openProject);

    await service.update(projectId, installerId, { name: "Changed" } as any);

    expect(prisma.project.update).toHaveBeenCalled();
  });

  it("HIGH: guard also triggers when projectOrders exist even if status is not ORDERED", async () => {
    prisma.project.findFirst.mockResolvedValue({
      ...openProject,
      status: "QUOTED",
      _count: { projectOrders: 1 },
    });

    await expect(
      service.update(projectId, installerId, { name: "Changed" } as any)
    ).rejects.toThrow(BadRequestException);
  });
});
