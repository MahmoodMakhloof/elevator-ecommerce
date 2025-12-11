import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { CreateClientDto, UpdateClientDto } from './dto';

@Injectable()
export class ClientsService {
  constructor(private prisma: PrismaService) {}

  async create(createClientDto: CreateClientDto) {
    return this.prisma.client.create({
      data: createClientDto,
    });
  }

  async findAll(filters?: { isActive?: boolean; skip?: number; take?: number }) {
    const { isActive = true, skip = 0, take = 10 } = filters || {};

    return this.prisma.client.findMany({
      where: { isActive },
      orderBy: { order: 'asc' },
      skip,
      take,
    });
  }

  async findById(id: string) {
    const client = await this.prisma.client.findUnique({
      where: { id },
    });

    if (!client) {
      throw new NotFoundException(`Client with id "${id}" not found`);
    }

    return client;
  }

  async update(id: string, updateClientDto: UpdateClientDto) {
    await this.findById(id);
    return this.prisma.client.update({
      where: { id },
      data: updateClientDto,
    });
  }

  async delete(id: string) {
    await this.findById(id);
    return this.prisma.client.delete({
      where: { id },
    });
  }

  async reorder(clients: Array<{ id: string; order: number }>) {
    const updates = clients.map((c) =>
      this.prisma.client.update({
        where: { id: c.id },
        data: { order: c.order },
      }),
    );

    return this.prisma.$transaction(updates);
  }
}
