import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { CreateTicketDto } from "./dto/create-ticket.dto";
import { NotificationsService } from "../notifications/notifications.service";

@Injectable()
export class SupportService {
  constructor(
    private prisma: PrismaService,
    private notificationsService: NotificationsService,
  ) {}

  async createTicket(userId: string, dto: CreateTicketDto) {
    const ticket = await this.prisma.supportTicket.create({
      data: {
        userId,
        title: dto.title,
        message: dto.message,
        category: dto.category,
        attachments: dto.attachments,
      },
      include: {
        user: {
          select: { id: true, name: true, email: true },
        },
      },
    });

    // Create notification for admin
    try {
      await this.notificationsService.notifySupportTicketCreated(
        ticket.id,
        userId,
        ticket.user.name,
      );
    } catch (error) {
      console.error("Failed to create notification:", error);
    }

    return ticket;
  }

  async findAll(userId: string, role: string) {
    if (role === "ADMIN") {
      return this.prisma.supportTicket.findMany({
        orderBy: { createdAt: "desc" },
        include: { user: { select: { id: true, name: true, email: true } } },
      });
    }

    return this.prisma.supportTicket.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
    });
  }

  async getTicket(id: string, userId: string, role: string) {
    const ticket = await this.prisma.supportTicket.findUnique({
      where: { id },
      include: { user: { select: { id: true, name: true, email: true } } },
    });

    if (!ticket) throw new NotFoundException("Ticket not found");

    if (role !== "ADMIN" && ticket.userId !== userId) {
      throw new ForbiddenException("Not allowed");
    }

    return ticket;
  }

  async updateStatus(id: string, status: string) {
    // Prisma expects the enum type for status; cast the incoming string to the enum type.
    return this.prisma.supportTicket.update({
      where: { id },
      data: { status: status as any },
    });
  }
}
