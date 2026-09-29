import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { CompletedProject, Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { CreateCompletedProjectDto, UpdateCompletedProjectDto } from "./dto/completed-project.dto";

export interface PublicCompletedProject {
  id: string;
  title: string;
  titleAr: string | null;
  governorate: string;
  buildingType: string;
  floors: number;
  elevatorsCount: number | null;
  description: string;
  images: string[];
  completedAt: Date | null;
}

const ORDER: Prisma.CompletedProjectOrderByWithRelationInput[] = [
  { sortOrder: "asc" },
  { completedAt: "desc" },
  { createdAt: "desc" },
];

export function imagesOf(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string" && v.length > 0) : [];
}

/** Whitelisted public shape — only the fields the gallery shows. */
export function toPublicProject(p: CompletedProject): PublicCompletedProject {
  return {
    id: p.id,
    title: p.title,
    titleAr: p.titleAr,
    governorate: p.governorate,
    buildingType: p.buildingType,
    floors: p.floors,
    elevatorsCount: p.elevatorsCount,
    description: p.description,
    images: imagesOf(p.images),
    completedAt: p.completedAt,
  };
}

@Injectable()
export class CompletedProjectsService {
  constructor(private readonly prisma: PrismaService) {}

  async listPublished(): Promise<{ items: PublicCompletedProject[]; total: number }> {
    const rows = await this.prisma.completedProject.findMany({ where: { isPublished: true }, orderBy: ORDER });
    return { items: rows.map(toPublicProject), total: rows.length };
  }

  async getPublished(id: string): Promise<PublicCompletedProject> {
    const row = await this.prisma.completedProject.findFirst({ where: { id, isPublished: true } });
    if (!row) throw new NotFoundException("Project not found");
    return toPublicProject(row);
  }

  async listAll() {
    const rows = await this.prisma.completedProject.findMany({ orderBy: ORDER });
    return rows.map((r) => ({ ...r, images: imagesOf(r.images) }));
  }

  async create(dto: CreateCompletedProjectDto) {
    if (dto.isPublished && dto.images.length === 0) {
      throw new BadRequestException("لا يمكن نشر مشروع بدون صور");
    }
    const row = await this.prisma.completedProject.create({
      data: {
        title: dto.title.trim(),
        titleAr: dto.titleAr?.trim() || null,
        governorate: dto.governorate.trim(),
        buildingType: dto.buildingType.trim(),
        floors: dto.floors,
        elevatorsCount: dto.elevatorsCount ?? null,
        description: dto.description.trim(),
        images: dto.images,
        completedAt: dto.completedAt ? new Date(dto.completedAt) : null,
        isPublished: dto.isPublished ?? false,
        sortOrder: dto.sortOrder ?? 0,
      },
    });
    return { ...row, images: imagesOf(row.images) };
  }

  async update(id: string, dto: UpdateCompletedProjectDto) {
    const existing = await this.prisma.completedProject.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("Project not found");
    const nextImages = dto.images ?? imagesOf(existing.images);
    const publishing = dto.isPublished ?? existing.isPublished;
    if (publishing && nextImages.length === 0) {
      throw new BadRequestException("لا يمكن نشر مشروع بدون صور");
    }
    const data: Prisma.CompletedProjectUpdateInput = {};
    if (dto.title !== undefined) data.title = dto.title.trim();
    if (dto.titleAr !== undefined) data.titleAr = dto.titleAr.trim() || null;
    if (dto.governorate !== undefined) data.governorate = dto.governorate.trim();
    if (dto.buildingType !== undefined) data.buildingType = dto.buildingType.trim();
    if (dto.floors !== undefined) data.floors = dto.floors;
    if (dto.elevatorsCount !== undefined) data.elevatorsCount = dto.elevatorsCount;
    if (dto.description !== undefined) data.description = dto.description.trim();
    if (dto.images !== undefined) data.images = dto.images;
    if (dto.completedAt !== undefined) data.completedAt = dto.completedAt ? new Date(dto.completedAt) : null;
    if (dto.isPublished !== undefined) data.isPublished = dto.isPublished;
    if (dto.sortOrder !== undefined) data.sortOrder = dto.sortOrder;
    const row = await this.prisma.completedProject.update({ where: { id }, data });
    return { ...row, images: imagesOf(row.images) };
  }

  async remove(id: string) {
    const res = await this.prisma.completedProject.deleteMany({ where: { id } });
    if (res.count === 0) throw new NotFoundException("Project not found");
    return { id, deleted: true };
  }
}
