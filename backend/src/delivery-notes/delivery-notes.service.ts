import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { LedgerService } from "../payments/ledger.service";
import { CommissionService } from "../commissions/commission.service";
import {
  DeliveryNoteStatus,
  DeliveryConfirmationType,
  SubOrderStatus,
} from "@prisma/client";

@Injectable()
export class DeliveryNotesService {
  private readonly logger = new Logger(DeliveryNotesService.name);

  constructor(
    private prisma: PrismaService,
    private ledgerService: LedgerService,
    private commissionService: CommissionService
  ) {}

  /**
   * Generate delivery note number (format: DN-2025-000001)
   */
  private async generateDeliveryNoteNumber(): Promise<string> {
    const currentYear = new Date().getFullYear();
    const prefix = `DN-${currentYear}-`;

    // Get last delivery note of current year
    const lastNote = await this.prisma.deliveryNote.findFirst({
      where: {
        deliveryNoteNumber: { startsWith: prefix },
      },
      orderBy: { deliveryNoteNumber: "desc" },
    });

    let sequence = 1;
    if (lastNote) {
      const lastSequence = parseInt(
        lastNote.deliveryNoteNumber.replace(prefix, "")
      );
      sequence = lastSequence + 1;
    }

    return `${prefix}${sequence.toString().padStart(6, "0")}`;
  }

  /**
   * Create delivery note for SubOrder
   * Business Rule: Only ONE delivery note per SubOrder
   */
  async createDeliveryNote(subOrderId: string, traderId: string, notes?: string) {
    // ✅ Check if delivery note already exists
    const existing = await this.prisma.deliveryNote.findFirst({
      where: { subOrderId },
    });

    if (existing) {
      return existing; // Return existing instead of throwing error
    }

    const subOrder = await this.prisma.subOrder.findUnique({
      where: { id: subOrderId },
      include: {
        subOrderItems: {
          include: {
            orderItem: {
              include: {
                item: true,
              },
            },
          },
        },
        order: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                phone: true,
              },
            },
          },
        },
        trader: true,
      },
    });

    if (!subOrder) {
      throw new NotFoundException("SubOrder not found");
    }

    if (subOrder.traderId !== traderId) {
      throw new BadRequestException("SubOrder does not belong to this trader");
    }

    // ✅ Validate SubOrder status
    if (
      !["SHIPPED", "DELIVERED", "CASH_RECEIVED"].includes(subOrder.status)
    ) {
      throw new BadRequestException(
        `SubOrder must be in SHIPPED, DELIVERED, or CASH_RECEIVED status to create delivery note`
      );
    }

    // Generate delivery note number
    const deliveryNoteNumber = await this.generateDeliveryNoteNumber();

    // Prepare items (without prices)
    const items = subOrder.subOrderItems.map((soi) => ({
      itemId: soi.orderItem.itemId,
      itemName: soi.orderItem.item?.name || soi.orderItem.item?.nameAr || "Unknown Item",
      quantity: soi.orderItem.quantity,
      unit: "PCS",
    }));

    // Prepare customer details
    const shippingAddress = subOrder.order.shippingAddress as any;
    const customerDetails = {
      name: shippingAddress?.name || subOrder.order.user?.name || "Unknown",
      address: shippingAddress?.street || "N/A",
      city: shippingAddress?.city || "N/A",
      phone: shippingAddress?.phone || subOrder.order.user?.phone || "N/A",
      email: subOrder.order.user?.email || "",
    };

    // Create delivery note
    const deliveryNote = await this.prisma.deliveryNote.create({
      data: {
        deliveryNoteNumber,
        subOrderId,
        orderId: subOrder.orderId,
        items,
        customerDetails,
        deliveredBy: traderId,
        deliveredAt: new Date(),
        status: DeliveryNoteStatus.PENDING,
        notes,
      },
      include: {
        subOrder: {
          include: {
            order: {
              include: {
                user: true,
              },
            },
          },
        },
        vendor: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        },
      },
    });

    this.logger.log(
      `Delivery note ${deliveryNoteNumber} created for SubOrder ${subOrderId}`
    );

    return deliveryNote;
  }

  /**
   * Confirm delivery
   * Trigger: Vendor/Client/Admin confirms delivery
   * Effect: Creates commission record and ledger entry
   */
  async confirmDelivery(
    deliveryNoteId: string,
    confirmationType: DeliveryConfirmationType,
    confirmedBy: string,
    notes?: string
  ) {
    const deliveryNote = await this.prisma.deliveryNote.findUnique({
      where: { id: deliveryNoteId },
      include: {
        subOrder: {
          include: {
            trader: true,
          },
        },
      },
    });

    if (!deliveryNote) {
      throw new NotFoundException(`Delivery note ${deliveryNoteId} not found`);
    }

    // ✅ Validate status
    if (deliveryNote.status === DeliveryNoteStatus.CONFIRMED) {
      throw new BadRequestException("Delivery already confirmed");
    }

    if (deliveryNote.status === DeliveryNoteStatus.REJECTED) {
      throw new BadRequestException(
        "Cannot confirm a rejected delivery note"
      );
    }

    // ✅ ATOMIC TRANSACTION: Update delivery note + Trigger commission
    const result = await this.prisma.$transaction(async (tx) => {
      // 1. Update delivery note
      const updatedNote = await tx.deliveryNote.update({
        where: { id: deliveryNoteId },
        data: {
          status: DeliveryNoteStatus.CONFIRMED,
          confirmationType,
          confirmedAt: new Date(),
          confirmedBy,
          notes: notes || deliveryNote.notes,
        },
      });

      // 2. Update SubOrder status
      await tx.subOrder.update({
        where: { id: deliveryNote.subOrderId },
        data: { status: SubOrderStatus.DELIVERED },
      });

      // 3. Accrue commission (if not already done)
      let commissionRecord = await tx.commissionRecord.findUnique({
        where: { subOrderId: deliveryNote.subOrderId },
      });

      if (!commissionRecord) {
        commissionRecord = await this.accrueCommission(
          tx,
          deliveryNote.subOrder
        );

        // Link commission to delivery note
        await tx.deliveryNote.update({
          where: { id: deliveryNoteId },
          data: { commissionRecordId: commissionRecord.id },
        });

        this.logger.log(
          `Commission accrued: ${commissionRecord.commissionAmount} EGP for SubOrder ${deliveryNote.subOrderId}`
        );
      } else {
        // Link existing commission to delivery note
        await tx.deliveryNote.update({
          where: { id: deliveryNoteId },
          data: { commissionRecordId: commissionRecord.id },
        });
        this.logger.warn(
          `Commission already exists for SubOrder ${deliveryNote.subOrderId}, linked to delivery note`
        );
      }

      return { updatedNote, commissionRecord };
    });

    this.logger.log(
      `Delivery note ${deliveryNote.deliveryNoteNumber} confirmed by ${confirmedBy}`
    );

    return result;
  }

  /**
   * Accrue commission for a SubOrder
   * Internal method called during delivery confirmation
   */
  private async accrueCommission(tx: any, subOrder: any) {
    // Get trader's commission rate
    const trader = subOrder.trader;
    if (!trader) {
      throw new BadRequestException(
        `No trader assigned to SubOrder ${subOrder.id}`
      );
    }

    const commissionRate =
      trader.customCommissionRate ?? trader.defaultCommissionRate;
    const baseAmount = subOrder.total;
    const commissionAmount = (baseAmount * commissionRate) / 100;

    // Create commission record
    const commissionRecord = await tx.commissionRecord.create({
      data: {
        subOrderId: subOrder.id,
        traderId: subOrder.traderId,
        orderId: subOrder.orderId,
        commissionRate,
        baseAmount,
        commissionAmount,
        status: "ACCRUED",
        accruedAt: new Date(),
      },
    });

    // Update SubOrder commission fields
    await tx.subOrder.update({
      where: { id: subOrder.id },
      data: {
        commissionAccrued: true,
        commissionRate,
        commissionAmount,
      },
    });

    // Create ledger entry (COMMISSION_RECEIVED)
    await this.ledgerService.logCommissionReceived({
      orderId: subOrder.orderId,
      subOrderId: subOrder.id,
      amount: commissionAmount,
      commissionRate,
    });

    return commissionRecord;
  }

  /**
   * Reject delivery
   * Use case: Customer disputes delivery or items damaged
   */
  async rejectDelivery(
    deliveryNoteId: string,
    reason: string,
    rejectedBy: string
  ) {
    const deliveryNote = await this.prisma.deliveryNote.findUnique({
      where: { id: deliveryNoteId },
    });

    if (!deliveryNote) {
      throw new NotFoundException(`Delivery note ${deliveryNoteId} not found`);
    }

    // ✅ Validate status
    if (deliveryNote.status === DeliveryNoteStatus.CONFIRMED) {
      throw new BadRequestException(
        "Cannot reject a confirmed delivery note (use admin override if needed)"
      );
    }

    // Update delivery note
    const updatedNote = await this.prisma.deliveryNote.update({
      where: { id: deliveryNoteId },
      data: {
        status: DeliveryNoteStatus.REJECTED,
        notes: `REJECTED: ${reason}\n${deliveryNote.notes || ""}`,
        confirmedBy: rejectedBy,
        confirmedAt: new Date(),
      },
    });

    // Update SubOrder status
    await this.prisma.subOrder.update({
      where: { id: deliveryNote.subOrderId },
      data: {
        status: SubOrderStatus.REJECTED,
        rejectionReason: reason,
        rejectedAt: new Date(),
      },
    });

    this.logger.log(
      `Delivery note ${deliveryNote.deliveryNoteNumber} rejected: ${reason}`
    );

    return updatedNote;
  }

  /**
   * Get delivery note by ID
   */
  async getDeliveryNote(id: string) {
    const deliveryNote = await this.prisma.deliveryNote.findUnique({
      where: { id },
      include: {
        subOrder: {
          include: {
            order: {
              include: {
                user: {
                  select: {
                    id: true,
                    name: true,
                    email: true,
                    phone: true,
                  },
                },
              },
            },
            trader: true,
          },
        },
        vendor: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        },
        commissionRecord: {
          select: {
            id: true,
            commissionAmount: true,
            status: true,
          },
        },
      },
    });

    if (!deliveryNote) {
      throw new NotFoundException(`Delivery note ${id} not found`);
    }

    return deliveryNote;
  }

  /**
   * Get delivery note by SubOrder ID
   */
  async getDeliveryNoteBySubOrder(subOrderId: string) {
    const deliveryNote = await this.prisma.deliveryNote.findFirst({
      where: { subOrderId },
      include: {
        subOrder: {
          include: {
            order: {
              include: {
                user: true,
              },
            },
          },
        },
        vendor: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        },
        commissionRecord: {
          select: {
            id: true,
            commissionAmount: true,
            status: true,
          },
        },
      },
    });

    if (!deliveryNote) {
      throw new NotFoundException("Delivery note not found for this SubOrder");
    }

    return deliveryNote;
  }

  /**
   * List delivery notes with filters
   */
  async listDeliveryNotes(filters: {
    status?: DeliveryNoteStatus;
    traderId?: string;
    startDate?: Date;
    endDate?: Date;
    page?: number;
    limit?: number;
  }) {
    const {
      status,
      traderId,
      startDate,
      endDate,
      page = 1,
      limit = 20,
    } = filters;

    const where: any = {};

    if (status) {
      where.status = status;
    }

    if (traderId) {
      where.deliveredBy = traderId;
    }

    if (startDate || endDate) {
      where.deliveredAt = {};
      if (startDate) where.deliveredAt.gte = startDate;
      if (endDate) where.deliveredAt.lte = endDate;
    }

    const [data, total] = await Promise.all([
      this.prisma.deliveryNote.findMany({
        where,
        include: {
          subOrder: true,
          vendor: {
            select: {
              id: true,
              companyName: true,
            },
          },
          commissionRecord: {
            select: {
              id: true,
              commissionAmount: true,
              status: true,
            },
          },
        },
        orderBy: { deliveredAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.deliveryNote.count({ where }),
    ]);

    return {
      data,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Auto-confirm pending deliveries after timeout
   * Use case: Cron job that runs daily to auto-confirm deliveries after 48 hours
   */
  async autoConfirmPendingDeliveries(timeoutHours: number = 48) {
    const cutoffDate = new Date(Date.now() - timeoutHours * 60 * 60 * 1000);

    const pendingNotes = await this.prisma.deliveryNote.findMany({
      where: {
        status: DeliveryNoteStatus.PENDING,
        deliveredAt: {
          lt: cutoffDate,
        },
      },
    });

    this.logger.log(
      `Auto-confirming ${pendingNotes.length} pending deliveries older than ${timeoutHours} hours`
    );

    const results = [];
    for (const note of pendingNotes) {
      try {
        const result = await this.confirmDelivery(
          note.id,
          DeliveryConfirmationType.AUTO,
          "system",
          `Auto-confirmed after ${timeoutHours} hour timeout`
        );
        results.push(result);
      } catch (error: any) {
        this.logger.error(
          `Failed to auto-confirm delivery note ${note.deliveryNoteNumber}: ${error.message}`
        );
      }
    }

    return {
      confirmed: results.length,
      failed: pendingNotes.length - results.length,
    };
  }

  /**
   * Get delivery notes summary for a trader
   */
  async getTraderSummary(traderId: string, startDate?: Date, endDate?: Date) {
    const where: any = {
      deliveredBy: traderId,
    };

    if (startDate || endDate) {
      where.deliveredAt = {};
      if (startDate) where.deliveredAt.gte = startDate;
      if (endDate) where.deliveredAt.lte = endDate;
    }

    const [total, pending, confirmed, rejected] = await Promise.all([
      this.prisma.deliveryNote.count({ where }),
      this.prisma.deliveryNote.count({
        where: { ...where, status: DeliveryNoteStatus.PENDING },
      }),
      this.prisma.deliveryNote.count({
        where: { ...where, status: DeliveryNoteStatus.CONFIRMED },
      }),
      this.prisma.deliveryNote.count({
        where: { ...where, status: DeliveryNoteStatus.REJECTED },
      }),
    ]);

    // Get total commission from confirmed deliveries
    const confirmedNotes = await this.prisma.deliveryNote.findMany({
      where: { ...where, status: DeliveryNoteStatus.CONFIRMED },
      include: {
        commissionRecord: {
          select: { commissionAmount: true },
        },
      },
    });

    const totalCommission = confirmedNotes.reduce(
      (sum, note) => sum + (note.commissionRecord?.commissionAmount || 0),
      0
    );

    return {
      traderId,
      summary: {
        total,
        pending,
        confirmed,
        rejected,
        totalCommission,
      },
    };
  }

  /**
   * Generate HTML for delivery note
   */
  async generateDeliveryNoteHTML(id: string): Promise<string> {
    const deliveryNote = await this.getDeliveryNote(id);
    const subOrder = deliveryNote.subOrder;
    const order = subOrder.order;

    // Parse items
    let items: Array<{
      itemId?: string;
      itemName: string;
      quantity: number;
      unit?: string;
    }> = [];

    if (deliveryNote.items) {
      if (typeof deliveryNote.items === "string") {
        try {
          items = deliveryNote.items ? JSON.parse(deliveryNote.items) : [];
        } catch (e) {
          items = [];
        }
      } else if (Array.isArray(deliveryNote.items)) {
        items = deliveryNote.items as Array<{
          itemId?: string;
          itemName: string;
          quantity: number;
          unit?: string;
        }>;
      }
    }

    // Parse customer details
    let customerDetails: {
      name: string;
      email: string;
      phone: string;
      address?: string;
      city?: string;
    } = {
      name: "",
      email: "",
      phone: "",
    };

    if (deliveryNote.customerDetails) {
      if (typeof deliveryNote.customerDetails === "string") {
        try {
          customerDetails = deliveryNote.customerDetails
            ? JSON.parse(deliveryNote.customerDetails)
            : customerDetails;
        } catch (e) {
          // Use default
        }
      } else if (typeof deliveryNote.customerDetails === "object") {
        customerDetails = deliveryNote.customerDetails as any;
      }
    }

    const statusText =
      deliveryNote.status === DeliveryNoteStatus.CONFIRMED
        ? "مؤكد"
        : deliveryNote.status === DeliveryNoteStatus.REJECTED
        ? "مرفوض"
        : "قيد الانتظار";

    const html = `
<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="UTF-8">
  <title>إذن تسليم ${deliveryNote.deliveryNoteNumber}</title>
  <style>
    body {
      font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
      direction: rtl;
      margin: 0;
      padding: 20px;
      background: #f5f5f5;
    }
    .delivery-container {
      max-width: 800px;
      margin: 0 auto;
      background: white;
      padding: 40px;
      box-shadow: 0 0 10px rgba(0,0,0,0.1);
    }
    .header {
      border-bottom: 3px solid #10b981;
      padding-bottom: 20px;
      margin-bottom: 30px;
    }
    .header h1 {
      color: #10b981;
      margin: 0;
      font-size: 32px;
    }
    .status-badge {
      display: inline-block;
      padding: 5px 15px;
      border-radius: 20px;
      font-size: 14px;
      font-weight: bold;
      margin-top: 10px;
    }
    .status-confirmed {
      background: #d1fae5;
      color: #065f46;
    }
    .status-pending {
      background: #fef3c7;
      color: #92400e;
    }
    .status-rejected {
      background: #fee2e2;
      color: #991b1b;
    }
    .delivery-info {
      display: flex;
      justify-content: space-between;
      margin-bottom: 30px;
    }
    .info-section {
      flex: 1;
    }
    .info-section h3 {
      color: #374151;
      margin-bottom: 10px;
    }
    .info-section p {
      margin: 5px 0;
      color: #6b7280;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 30px 0;
    }
    th, td {
      padding: 12px;
      text-align: right;
      border-bottom: 1px solid #e5e7eb;
    }
    th {
      background: #f9fafb;
      font-weight: bold;
      color: #374151;
    }
    .signature-section {
      margin-top: 50px;
      display: flex;
      justify-content: space-between;
    }
    .signature-box {
      width: 45%;
      border-top: 2px solid #e5e7eb;
      padding-top: 10px;
      text-align: center;
    }
    .footer {
      margin-top: 40px;
      padding-top: 20px;
      border-top: 1px solid #e5e7eb;
      text-align: center;
      color: #6b7280;
      font-size: 14px;
    }
    @media print {
      body { background: white; }
      .delivery-container { box-shadow: none; }
    }
  </style>
</head>
<body>
  <div class="delivery-container">
    <div class="header">
      <h1>إذن تسليم</h1>
      <p>رقم إذن التسليم: ${deliveryNote.deliveryNoteNumber}</p>
      <p>رقم SubOrder: ${subOrder.id.slice(0, 8)}</p>
      <p>رقم الطلب: ${order.orderNumber}</p>
      <span class="status-badge status-${deliveryNote.status.toLowerCase()}">${statusText}</span>
    </div>

    <div class="delivery-info">
      <div class="info-section">
        <h3>معلومات العميل</h3>
        <p><strong>الاسم:</strong> ${customerDetails.name || (order.user ? order.user.name : "غير متاح")}</p>
        <p><strong>البريد الإلكتروني:</strong> ${customerDetails.email || (order.user ? order.user.email : "غير متاح")}</p>
        <p><strong>الهاتف:</strong> ${customerDetails.phone || (order.user ? order.user.phone : "غير متاح")}</p>
        ${customerDetails.address ? `<p><strong>العنوان:</strong> ${customerDetails.address}</p>` : ""}
        ${customerDetails.city ? `<p><strong>المدينة:</strong> ${customerDetails.city}</p>` : ""}
      </div>
      <div class="info-section">
        <h3>معلومات التسليم</h3>
        <p><strong>تاريخ التسليم:</strong> ${deliveryNote.deliveredAt ? new Date(deliveryNote.deliveredAt).toLocaleDateString("ar-EG") : new Date().toLocaleDateString("ar-EG")}</p>
        ${deliveryNote.vendor ? `<p><strong>تم التسليم بواسطة:</strong> ${deliveryNote.vendor.user?.name || deliveryNote.vendor.companyName || "مورد"}</p>` : ""}
        ${deliveryNote.confirmedAt ? `<p><strong>تاريخ التأكيد:</strong> ${new Date(deliveryNote.confirmedAt).toLocaleDateString("ar-EG")}</p>` : ""}
        ${deliveryNote.confirmationType ? `<p><strong>نوع التأكيد:</strong> ${deliveryNote.confirmationType}</p>` : ""}
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>المنتج</th>
          <th>الكمية</th>
        </tr>
      </thead>
      <tbody>
        ${items.map(item => `
          <tr>
            <td>${item.itemName}${item.itemId ? ` (${item.itemId.slice(0, 8)})` : ""}</td>
            <td>${item.quantity} ${item.unit || "قطعة"}</td>
          </tr>
        `).join("")}
      </tbody>
    </table>

    ${deliveryNote.commissionRecord ? `
    <div class="info-section">
      <h3>معلومات العمولة</h3>
      <p><strong>مبلغ العمولة:</strong> ${deliveryNote.commissionRecord.commissionAmount} EGP</p>
      <p><strong>حالة العمولة:</strong> ${deliveryNote.commissionRecord.status}</p>
    </div>
    ` : ""}

    <div class="signature-section">
      <div class="signature-box">
        <p><strong>توقيع المستلم</strong></p>
        <br/><br/>
        <p>_________________</p>
      </div>
      <div class="signature-box">
        <p><strong>توقيع المورد</strong></p>
        <br/><br/>
        <p>_________________</p>
      </div>
    </div>

    <div class="footer">
      <p>تم إنشاء هذا الإذن إلكترونياً</p>
      <p>شكراً لعملك معنا</p>
    </div>
  </div>
</body>
</html>
`;
    return html;
  }
}
