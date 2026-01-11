import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { LedgerService } from "../payments/ledger.service";
import { CommissionService } from "../commissions/commission.service";
import { SettingsService } from "../cms/settings/settings.service";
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
    private commissionService: CommissionService,
    private settingsService: SettingsService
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

    // Get company information from settings
    const companyInfo = await this.settingsService.getCompanyInfo();

    const statusText =
      deliveryNote.status === DeliveryNoteStatus.CONFIRMED
        ? "مؤكد"
        : deliveryNote.status === DeliveryNoteStatus.REJECTED
        ? "مرفوض"
        : "قيد الانتظار";

    // Build header with company logo and info
    const logoHtml = companyInfo.logo 
      ? `<img src="${companyInfo.logo}" alt="${companyInfo.name}" class="company-logo" />`
      : '';

    const html = `
<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>إذن تسليم ${deliveryNote.deliveryNoteNumber}</title>
    <link href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700;900&display=swap" rel="stylesheet">
    <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }
    body {
      font-family: 'Tajawal', 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
      direction: rtl;
      margin: 0;
      padding: 20px;
      background: #f5f5f5;
      line-height: 1.8;
    }
    .delivery-container {
      max-width: 900px;
      margin: 0 auto;
      background: white;
      padding: 40px;
      box-shadow: 0 2px 10px rgba(0,0,0,0.1);
      border: 1px solid #ddd;
    }
    .header {
      background: linear-gradient(135deg, #2c3e50 0%, #34495e 100%);
      color: white;
      padding: 40px;
      border-bottom: 4px solid #27ae60;
      margin: -40px -40px 30px -40px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 30px;
    }
    .header-left {
      flex-shrink: 0;
    }
    .header-center {
      flex: 1;
      text-align: center;
    }
    .header-right {
      flex-shrink: 0;
      text-align: left;
      font-size: 12px;
      opacity: 0.9;
    }
    .company-logo {
      max-height: 80px;
      max-width: 200px;
      object-fit: contain;
    }
    .header h1 {
      color: white;
      margin: 0 0 8px 0;
      font-size: 28px;
      font-weight: 900;
    }
    .header .tagline {
      font-size: 14px;
      opacity: 0.9;
      margin: 0;
    }
    .header .company-contact {
      line-height: 1.6;
      margin-top: 10px;
    }
    .header .company-contact p {
      margin: 3px 0;
      font-size: 11px;
    }
    .document-title {
      padding: 20px 0;
      border-top: 2px solid rgba(255,255,255,0.2);
      margin-top: 20px;
    }
    .document-title h2 {
      font-size: 22px;
      margin-bottom: 10px;
    }
    .document-title .delivery-note-number {
      font-size: 18px;
      font-weight: 700;
      color: #27ae60;
      letter-spacing: 2px;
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
      border: 1px solid #ddd;
      page-break-inside: auto;
    }
    thead {
      background: #34495e;
      color: white;
    }
    th, td {
      padding: 15px;
      text-align: right;
      border: 1px solid #ddd;
    }
    th {
      background: #34495e;
      color: white;
      font-weight: 700;
      font-size: 15px;
      border: 1px solid #2c3e50;
    }
    tbody tr {
      background: white;
      page-break-inside: avoid;
    }
    tbody tr:nth-child(even) {
      background: #fafafa;
    }
    td {
      color: #555;
      font-size: 15px;
    }
    .signature-section {
      margin-top: 60px;
      display: flex;
      justify-content: space-between;
      gap: 30px;
      page-break-inside: avoid;
    }
    .signature-box {
      width: 45%;
      border-top: 3px solid #34495e;
      padding-top: 15px;
      text-align: center;
      min-height: 100px;
    }
    .signature-box p {
      margin: 10px 0;
      font-weight: 700;
      color: #2c3e50;
    }
    .signature-box .signature-line {
      margin-top: 40px;
      border-top: 1px solid #333;
      padding-top: 5px;
      font-size: 12px;
      color: #666;
    }
    .footer {
      margin-top: 50px;
      padding: 30px;
      background: #f8f9fa;
      border-top: 3px solid #34495e;
    }
    .footer-content {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
      gap: 25px;
      margin-bottom: 25px;
    }
    .footer-section {
      text-align: right;
    }
    .footer-section h4 {
      color: #2c3e50;
      font-size: 16px;
      font-weight: 700;
      margin-bottom: 12px;
      padding-bottom: 8px;
      border-bottom: 2px solid #27ae60;
    }
    .footer-section p {
      color: #555;
      font-size: 14px;
      margin: 6px 0;
      line-height: 1.8;
    }
    .footer-section a {
      color: #27ae60;
      text-decoration: none;
    }
    .footer-section a:hover {
      text-decoration: underline;
    }
    .footer-bottom {
      text-align: center;
      padding-top: 20px;
      border-top: 1px solid #ddd;
      color: #666;
      font-size: 12px;
    }
    .footer-bottom p {
      margin: 5px 0;
    }
    @media print {
      body { 
        background: white;
        padding: 0;
        margin: 0;
      }
      .delivery-container { 
        box-shadow: none;
        border: none;
        max-width: 100%;
        padding: 20px;
      }
      .header {
        page-break-after: avoid;
        print-color-adjust: exact;
        -webkit-print-color-adjust: exact;
      }
      table {
        page-break-inside: auto;
      }
      tbody tr {
        page-break-inside: avoid;
        page-break-after: auto;
      }
      thead {
        display: table-header-group;
      }
      .signature-section {
        page-break-inside: avoid;
      }
      .footer {
        page-break-before: avoid;
      }
      @page {
        margin: 1.5cm;
        size: A4;
      }
      @page :first {
        margin-top: 2cm;
      }
    }
  </style>
</head>
<body>
  <div class="delivery-container">
    <div class="header">
      <div class="header-left">
        ${logoHtml ? `<div>${logoHtml}</div>` : ''}
      </div>
      <div class="header-center">
        <h1>${companyInfo.name}</h1>
        ${companyInfo.tagline ? `<p class="tagline">${companyInfo.tagline}</p>` : ''}
        <div class="document-title">
          <h2>إذن تسليم</h2>
          <div class="delivery-note-number">${deliveryNote.deliveryNoteNumber}</div>
        </div>
      </div>
      <div class="header-right">
        ${companyInfo.phone ? `<p>📞 ${companyInfo.phone}</p>` : ''}
        ${companyInfo.email ? `<p>📧 ${companyInfo.email}</p>` : ''}
        ${companyInfo.website ? `<p>🌐 ${companyInfo.website}</p>` : ''}
      </div>
    </div>

    <div style="text-align: center; margin: 20px 0;">
      <span class="status-badge status-${deliveryNote.status.toLowerCase()}">${statusText}</span>
      <p style="margin-top: 15px; color: #666; font-size: 14px;">
        <strong>رقم الطلب:</strong> ${order.orderNumber} | 
        <strong>SubOrder ID:</strong> ${subOrder.id.slice(0, 8)}
      </p>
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

    <div class="signature-section">
      <div class="signature-box">
        <p><strong>توقيع المستلم</strong></p>
        <div class="signature-line">_________________</div>
        <p style="font-size: 12px; margin-top: 5px; color: #666;">الاسم والتوقيع</p>
      </div>
      <div class="signature-box">
        <p><strong>توقيع المورد</strong></p>
        <div class="signature-line">_________________</div>
        <p style="font-size: 12px; margin-top: 5px; color: #666;">الاسم والتوقيع</p>
      </div>
    </div>

    <div class="footer">
      <div class="footer-content">
        <div class="footer-section">
          <h4>معلومات الشركة</h4>
          <p><strong>${companyInfo.name}</strong></p>
          ${companyInfo.tagline ? `<p>${companyInfo.tagline}</p>` : ''}
          ${companyInfo.address ? `<p>📍 ${companyInfo.address}</p>` : ''}
        </div>
        <div class="footer-section">
          <h4>اتصل بنا</h4>
          ${companyInfo.phone ? `<p>📞 ${companyInfo.phone}</p>` : ''}
          ${companyInfo.email ? `<p>📧 <a href="mailto:${companyInfo.email}">${companyInfo.email}</a></p>` : ''}
          ${companyInfo.website ? `<p>🌐 <a href="${companyInfo.website}" target="_blank">${companyInfo.website}</a></p>` : ''}
        </div>
        <div class="footer-section">
          <h4>معلومات الإذن</h4>
          <p><strong>رقم إذن التسليم:</strong> ${deliveryNote.deliveryNoteNumber}</p>
          <p><strong>رقم الطلب:</strong> ${order.orderNumber}</p>
          <p><strong>تاريخ الإصدار:</strong> ${new Date(deliveryNote.deliveredAt || deliveryNote.createdAt).toLocaleDateString("ar-EG", {
            year: "numeric",
            month: "long",
            day: "numeric",
          })}</p>
        </div>
      </div>
      <div class="footer-bottom">
        <p>تم إنشاء هذا الإذن إلكترونياً بواسطة نظام ${companyInfo.name}</p>
        <p>جميع الحقوق محفوظة © ${new Date().getFullYear()}</p>
      </div>
    </div>
  </div>
</body>
</html>
`;
    return html;
  }
}
