import { Injectable, NotFoundException } from "@nestjs/common";
import { Prisma, ShowcaseClient } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { CreateShowcaseClientDto, UpdateShowcaseClientDto } from "./dto/showcase-client.dto";

export interface PublicShowcaseClient {
  id: string;
  name: string;
  nameAr: string | null;
  logo: string;
  website: string | null;
}

const ORDER: Prisma.ShowcaseClientOrderByWithRelationInput[] = [{ sortOrder: "asc" }, { createdAt: "asc" }];

/** Whitelisted public shape — only what the logo strip shows. */
export function toPublicClient(c: ShowcaseClient): PublicShowcaseClient {
  return { id: c.id, name: c.name, nameAr: c.nameAr, logo: c.logo, website: c.website };
}

const blankToNull = (v: string | undefined) => (v?.trim() ? v.trim() : null);

@Injectable()
export class ShowcaseClientsService {
  constructor(private readonly prisma: PrismaService) {}

  async listPublished(): Promise<{ items: PublicShowcaseClient[]; total: number }> {
    const rows = await this.prisma.showcaseClient.findMany({ where: { isPublished: true }, orderBy: ORDER });
    const items = rows.filter((r) => r.logo.trim()).map(toPublicClient);
    return { items, total: items.length };
  }

  listAll() {
    return this.prisma.showcaseClient.findMany({ orderBy: ORDER });
  }

  create(dto: CreateShowcaseClientDto) {
    return this.prisma.showcaseClient.create({
      data: {
        name: dto.name.trim(),
        nameAr: blankToNull(dto.nameAr),
        logo: dto.logo.trim(),
        website: blankToNull(dto.website),
        isPublished: dto.isPublished ?? true,
        sortOrder: dto.sortOrder ?? 0,
      },
    });
  }

  async update(id: string, dto: UpdateShowcaseClientDto) {
    const existing = await this.prisma.showcaseClient.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("Client not found");
    const data: Prisma.ShowcaseClientUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name.trim();
    if (dto.nameAr !== undefined) data.nameAr = blankToNull(dto.nameAr);
    if (dto.logo !== undefined) data.logo = dto.logo.trim();
    if (dto.website !== undefined) data.website = blankToNull(dto.website);
    if (dto.isPublished !== undefined) data.isPublished = dto.isPublished;
    if (dto.sortOrder !== undefined) data.sortOrder = dto.sortOrder;
    return this.prisma.showcaseClient.update({ where: { id }, data });
  }

  async remove(id: string) {
    const res = await this.prisma.showcaseClient.deleteMany({ where: { id } });
    if (res.count === 0) throw new NotFoundException("Client not found");
    return { id, deleted: true };
  }
}
