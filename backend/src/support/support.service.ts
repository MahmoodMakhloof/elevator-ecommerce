import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  Logger,
  Optional,
} from "@nestjs/common";
import { SupportStatus, UserRole } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { CreateTicketDto } from "./dto/create-ticket.dto";
import { assertTicketRef } from "./ticket-ref";
import { NotificationsService } from "../notifications/notifications.service";
import { labelParam, notificationI18n } from "../notifications/notification-i18n";
import { StorageService } from "../storage/storage.service";
import { normalizeReplyAttachments, parseTicketAttachments, readReplyAttachments } from "./reply-attachments";

const SUPPORT_STATUS_LABELS: Record<SupportStatus, string> = {
  OPEN: "مفتوحة",
  PENDING: "قيد الانتظار",
  RESOLVED: "تم الحل",
  CLOSED: "مغلقة",
};

@Injectable()
export class SupportService {
  private readonly logger = new Logger(SupportService.name);

  constructor(
    private prisma: PrismaService,
    private notificationsService: NotificationsService,
    @Optional() private storage?: StorageService,
  ) {}

  /**
   * Full public bases our uploads are served from (storage public base and the
   * API host), matched as string prefixes `<base>/uploads/` by
   * normalizeReplyAttachments.
   */
  private uploadBases(): string[] {
    const bases: string[] = [];
    try {
      // `<base>/uploads/x` → `<base>` (S3: the public base URL; local: the API host).
      if (this.storage) bases.push(this.storage.publicUrl("uploads/x").replace(/\/uploads\/x$/, ""));
    } catch {
      /* storage misconfigured: fall back to the API host */
    }
    if (process.env.BACKEND_URL) bases.push(process.env.BACKEND_URL);
    if (process.env.STORAGE_PUBLIC_URL) bases.push(process.env.STORAGE_PUBLIC_URL);
    return bases;
  }

  async createTicket(userId: string, dto: CreateTicketDto) {
    // Optional «about this order / request / job…»: must be the user's own record.
    const locale = dto.ref ? (await this.prisma.user.findUnique({ where: { id: userId }, select: { locale: true } }))?.locale ?? "ar" : "ar";
    const ref = await assertTicketRef(this.prisma as any, dto.ref, userId, locale);
    // Same rules as reply photos (security audit 2026-12-07): only images we
    // stored ourselves (REPLY_ATTACHMENT_URL under our upload bases), at most 4.
    const attachments = normalizeReplyAttachments(parseTicketAttachments(dto.attachments), this.uploadBases());
    const ticket = await this.prisma.supportTicket.create({
      data: {
        userId,
        title: dto.title,
        message: dto.message,
        category: dto.category,
        attachments: attachments.length ? JSON.stringify(attachments) : null,
        ...(ref ? { refType: ref.type, refId: ref.id } : {}),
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
    if (!Object.values(SupportStatus).includes(status as SupportStatus)) {
      throw new BadRequestException(
        `status must be one of: ${Object.values(SupportStatus).join(", ")}`,
      );
    }
    const existing = await this.prisma.supportTicket.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("Ticket not found");

    const updated = await this.prisma.supportTicket.update({
      where: { id },
      data: { status: status as SupportStatus },
    });

    if (existing.status !== updated.status) {
      await this.notifyTicketOwner(existing, {
        title: "تم تحديث حالة تذكرة الدعم",
        message: `تذكرة "${existing.title}" أصبحت: ${SUPPORT_STATUS_LABELS[updated.status]}`,
        metadata: {
          ticketId: id,
          status: updated.status,
          ...notificationI18n("support.status.title", "support.status.body", {
            subject: existing.title,
            status: labelParam("supportStatus", updated.status),
          }),
        },
      });
    }

    return updated;
  }

  /** Thread of a ticket, oldest first. Owner or admin only. */
  async getMessages(ticketId: string, userId: string, role: string) {
    const ticket = await this.getTicket(ticketId, userId, role);
    const messages = await this.prisma.supportTicketMessage.findMany({
      where: { ticketId },
      orderBy: { createdAt: "asc" },
    });
    const authorIds = [...new Set(messages.map((m) => m.authorUserId))];
    const authors = authorIds.length
      ? await this.prisma.user.findMany({
          where: { id: { in: authorIds } },
          select: { id: true, name: true },
        })
      : [];
    const nameById = new Map(authors.map((a) => [a.id, a.name]));
    return messages.map((m) => ({
      id: m.id,
      ticketId: m.ticketId,
      authorUserId: m.authorUserId,
      authorRole: m.authorRole,
      // Customers/suppliers see "Support team" rather than an admin's name.
      authorName:
        m.authorRole === "ADMIN" && role !== "ADMIN"
          ? "فريق الدعم"
          : nameById.get(m.authorUserId) ?? null,
      isMine: m.authorUserId === userId,
      body: m.body,
      attachments: readReplyAttachments(m.attachments),
      createdAt: m.createdAt,
      ticketStatus: ticket.status,
    }));
  }

  /**
   * Owner or admin replies; the other side is notified. A reply carries text,
   * up to 4 uploaded photos, or both.
   */
  async addMessage(
    ticketId: string,
    userId: string,
    role: string,
    body: string | undefined,
    attachmentsInput?: unknown,
  ) {
    const ticket = await this.getTicket(ticketId, userId, role);
    const text = (body ?? "").trim();
    const attachments = normalizeReplyAttachments(attachmentsInput, this.uploadBases());
    if (!text && attachments.length === 0) throw new BadRequestException("body must not be empty");
    if (ticket.status === "CLOSED") {
      throw new BadRequestException("This ticket is closed. Open a new ticket to continue.");
    }

    const authorRole = (Object.values(UserRole) as string[]).includes(role)
      ? (role as UserRole)
      : UserRole.CUSTOMER;
    const message = await this.prisma.supportTicketMessage.create({
      data: {
        ticketId,
        authorUserId: userId,
        authorRole,
        body: text,
        ...(attachments.length ? { attachments } : {}),
      },
    });
    // Bump updatedAt so ticket lists sort by latest activity.
    await this.prisma.supportTicket.update({
      where: { id: ticketId },
      data: { updatedAt: new Date() },
    });

    const shown = text || `📷 ${attachments.length}`;
    const preview = shown.length > 120 ? `${shown.slice(0, 117)}...` : shown;
    if (role === "ADMIN") {
      await this.notifyTicketOwner(ticket, {
        title: "رد جديد من فريق الدعم",
        message: `رد على تذكرة "${ticket.title}": ${preview}`,
        metadata: {
          ticketId,
          messageId: message.id,
          ...notificationI18n("support.reply.title", "support.reply.body", { subject: ticket.title, preview }),
        },
      });
    } else {
      try {
        await this.notificationsService.create({
          type: "SUPPORT_TICKET_UPDATED",
          title: "رد جديد على تذكرة دعم",
          message: `${ticket.user?.name ?? "مستخدم"} رد على تذكرة "${ticket.title}": ${preview}`,
          link: `/dashboard/support/${ticketId}`,
          metadata: { ticketId, messageId: message.id },
        });
      } catch (error) {
        this.logger.error(`Failed to notify admins about ticket ${ticketId}: ${(error as Error).message}`);
      }
    }

    return {
      id: message.id,
      ticketId: message.ticketId,
      authorUserId: message.authorUserId,
      authorRole: message.authorRole,
      authorName: role === "ADMIN" ? "فريق الدعم" : ticket.user?.name ?? null,
      isMine: true,
      body: message.body,
      attachments: readReplyAttachments(message.attachments),
      createdAt: message.createdAt,
      ticketStatus: ticket.status,
    };
  }

  /**
   * Suppliers/factories read notifications by traderId; customers by userId.
   * Links point into the matching portal.
   */
  private async notifyTicketOwner(
    ticket: { id: string; userId: string },
    content: { title: string; message: string; metadata: Record<string, any> },
  ) {
    try {
      const trader = await this.prisma.traderProfile.findUnique({
        where: { userId: ticket.userId },
        select: { id: true },
      });
      await this.notificationsService.create({
        ...(trader ? { traderId: trader.id } : { userId: ticket.userId }),
        type: "SUPPORT_TICKET_UPDATED",
        title: content.title,
        message: content.message,
        link: trader ? `/dashboard/support/${ticket.id}` : `/support/${ticket.id}`,
        metadata: content.metadata,
      });
    } catch (error) {
      this.logger.error(`Failed to notify owner of ticket ${ticket.id}: ${(error as Error).message}`);
    }
  }
}
