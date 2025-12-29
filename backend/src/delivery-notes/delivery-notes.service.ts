import { Injectable, Logger, NotFoundException, BadRequestException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class DeliveryNotesService {
  private readonly logger = new Logger(DeliveryNotesService.name);

  constructor(private prisma: PrismaService) {}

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
      orderBy: { createdAt: "desc" },
    });

    let sequence = 1;
    if (lastNote) {
      const lastSequence = parseInt(lastNote.deliveryNoteNumber.split("-")[2]);
      sequence = lastSequence + 1;
    }

    return `${prefix}${sequence.toString().padStart(6, "0")}`;
  }

  /**
   * Create delivery note for SubOrder
   */
  async createDeliveryNote(subOrderId: string, traderId: string) {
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
      },
    });

    if (!subOrder) {
      throw new NotFoundException("SubOrder not found");
    }

    if (subOrder.traderId !== traderId) {
      throw new BadRequestException("SubOrder does not belong to this trader");
    }

    // Check if delivery note already exists
    const existingNote = await this.prisma.deliveryNote.findFirst({
      where: { subOrderId },
    });

    if (existingNote) {
      return existingNote;
    }

    // Prepare items (without prices)
    const items = subOrder.subOrderItems.map((soi) => ({
      name: soi.orderItem.item?.name || soi.orderItem.item?.nameAr || "Unknown Item",
      sku: soi.orderItem.itemId || "N/A",
      quantity: soi.orderItem.quantity,
    }));

    // Prepare customer details
    const customerDetails = {
      name: subOrder.order.user?.name || "Unknown",
      email: subOrder.order.user?.email || "",
      phone: subOrder.order.user?.phone || "",
    };

    // Generate delivery note number
    const deliveryNoteNumber = await this.generateDeliveryNoteNumber();

    // Create delivery note
    const deliveryNote = await this.prisma.deliveryNote.create({
      data: {
        deliveryNoteNumber,
        subOrderId,
        orderId: subOrder.orderId,
        items: JSON.stringify(items),
        customerDetails: JSON.stringify(customerDetails),
        deliveredBy: traderId,
        deliveredAt: new Date(),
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
      },
    });

    this.logger.log(
      `Delivery note created: ${deliveryNoteNumber} for SubOrder ${subOrderId}`
    );

    return deliveryNote;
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
                user: true,
              },
            },
          },
        },
        trader: {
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

    if (!deliveryNote) {
      throw new NotFoundException("Delivery note not found");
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
        trader: {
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
      orderBy: { createdAt: "desc" },
    });

    if (!deliveryNote) {
      throw new NotFoundException("Delivery note not found for this SubOrder");
    }

    return deliveryNote;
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
      name: string;
      sku: string;
      quantity: number;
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
          name: string;
          sku: string;
          quantity: number;
        }>;
      }
    }

    // Parse customer details
    let customerDetails: {
      name: string;
      email: string;
      phone: string;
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
    </div>

    <div class="delivery-info">
      <div class="info-section">
        <h3>معلومات العميل</h3>
        <p><strong>الاسم:</strong> ${customerDetails.name || order.user?.name || "غير متاح"}</p>
        <p><strong>البريد الإلكتروني:</strong> ${customerDetails.email || order.user?.email || "غير متاح"}</p>
        <p><strong>الهاتف:</strong> ${customerDetails.phone || order.user?.phone || "غير متاح"}</p>
      </div>
      <div class="info-section">
        <h3>معلومات التسليم</h3>
        <p><strong>تاريخ التسليم:</strong> ${deliveryNote.deliveredAt ? new Date(deliveryNote.deliveredAt).toLocaleDateString("ar-EG") : new Date().toLocaleDateString("ar-EG")}</p>
        ${deliveryNote.trader ? `<p><strong>تم التسليم بواسطة:</strong> ${deliveryNote.trader.user?.name || deliveryNote.trader.companyName || "مورد"}</p>` : ""}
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
            <td>${item.name} (${item.sku})</td>
            <td>${item.quantity}</td>
          </tr>
        `).join("")}
      </tbody>
    </table>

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

