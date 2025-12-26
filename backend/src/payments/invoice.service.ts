import { Injectable, Logger, NotFoundException, BadRequestException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { ConfigService } from "@nestjs/config";
import * as fs from "fs";
import * as path from "path";

@Injectable()
export class InvoiceService {
  private readonly logger = new Logger(InvoiceService.name);

  constructor(
    private prisma: PrismaService,
    private configService: ConfigService
  ) {}

  /**
   * Generate invoice number (format: INV-2025-000001)
   */
  private async generateInvoiceNumber(): Promise<string> {
    const currentYear = new Date().getFullYear();
    const prefix = `INV-${currentYear}-`;

    // Get last invoice of current year
    const lastInvoice = await this.prisma.invoice.findFirst({
      where: { invoiceNumber: { startsWith: prefix } },
      orderBy: { createdAt: "desc" },
    });

    let sequence = 1;
    if (lastInvoice) {
      const lastSequence = parseInt(lastInvoice.invoiceNumber.split("-")[2]);
      sequence = lastSequence + 1;
    }

    return `${prefix}${sequence.toString().padStart(6, "0")}`;
  }

  /**
   * Create or update client invoice (Invoice Type A - for customer)
   * Single invoice per order - updates status based on payment progress
   */
  async createClientInvoice(params: {
    orderId: string;
    userId: string;
    paymentId?: string;
  }) {
    const { orderId, userId, paymentId } = params;

    // Check if invoice already exists for this order
    const existingInvoice = await this.prisma.invoice.findFirst({
      where: { orderId },
    });

    // Get order details with items
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        orderItems: { include: { item: true } },
        user: true,
      },
    });

    if (!order) {
      throw new NotFoundException("Order not found");
    }

    // Calculate totals
    const subtotal = order.orderItems.reduce(
      (sum, item) => sum + item.quantity * item.price,
      0
    );
    const platformCommission = Math.min(subtotal * 0.03, 1000); // 3% capped at 1000 EGP
    const total = order.total;

    // Prepare invoice items
    const invoiceItems = order.orderItems.map((item) => ({
      name: item.item?.name || "Unknown Item",
      sku: item.itemId || "N/A",
      quantity: item.quantity,
      unitPrice: item.price,
      subtotal: item.quantity * item.price,
    }));

    // Determine invoice status based on payment status
    let invoiceStatus = "ISSUED"; // Default: invoice issued but not fully paid
    if (order.paymentStatus === "PAID") {
      invoiceStatus = "PAID";
    } else if (order.paymentStatus === "DEPOSIT_PAID") {
      invoiceStatus = "ISSUED"; // Issued but partially paid (deposit only)
    }

    // If invoice exists, update it (especially status and paymentId)
    if (existingInvoice) {
      const updatedInvoice = await this.prisma.invoice.update({
        where: { id: existingInvoice.id },
        data: {
          status: invoiceStatus,
          paymentId: paymentId || existingInvoice.paymentId,
          paidAt: invoiceStatus === "PAID" ? new Date() : existingInvoice.paidAt,
          updatedAt: new Date(),
        },
      });

      this.logger.log(
        `Client invoice updated: ${updatedInvoice.invoiceNumber} for order ${orderId}, status: ${invoiceStatus}`
      );

      return updatedInvoice;
    }

    // Generate invoice number for new invoice
    const invoiceNumber = await this.generateInvoiceNumber();

    // Create new invoice
    const invoice = await this.prisma.invoice.create({
      data: {
        invoiceNumber,
        invoiceType: "CLIENT",
        orderId,
        userId,
        paymentId,
        subtotal,
        platformFee: platformCommission,
        total,
        items: JSON.stringify(invoiceItems),
        status: invoiceStatus,
        issuedAt: new Date(),
        dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days from now
        notes: `Client invoice for order ${order.orderNumber || order.id}`,
      },
    });

    this.logger.log(
      `Client invoice created: ${invoiceNumber} for order ${orderId}, status: ${invoiceStatus}`
    );

    return invoice;
  }

  /**
   * Create supplier invoice (Invoice Type B - for supplier/trader)
   * Created when order is fully paid and supplier needs invoice for their records
   */
  async createSupplierInvoice(params: {
    orderId: string;
    traderId: string;
    paymentId?: string;
  }) {
    const { orderId, traderId, paymentId } = params;

    // Check if supplier invoice already exists for this order and trader
    const existingInvoice = await this.prisma.invoice.findFirst({
      where: {
        orderId,
        invoiceType: "SUPPLIER_INTERNAL",
      },
    });

    // Get order details with items and trader
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        orderItems: {
          include: { item: true },
        },
        assignments: {
          where: {
            supplierId: traderId,
          },
        },
        trader: {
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

    if (!order) {
      throw new NotFoundException("Order not found");
    }

    if (!order.traderId || order.traderId !== traderId) {
      throw new BadRequestException(
        `Order ${orderId} does not belong to trader ${traderId}`
      );
    }

    if (!order.trader) {
      throw new NotFoundException("Trader not found for this order");
    }

    // Calculate supplier total
    // Use order.internalSupplierPrice if available (represents total supplier cost for the entire order)
    // Otherwise, calculate from orderItems assigned to this trader
    const assignedItemIds = new Set(order.assignments.map((a) => a.itemId));
    const assignedOrderItems = order.orderItems.filter((item) =>
      item.itemId && assignedItemIds.has(item.itemId)
    );

    const subtotal =
      order.internalSupplierPrice ||
      assignedOrderItems.reduce(
        (sum, item) => sum + (item.internalSupplierPrice || item.price) * item.quantity,
        0
      );

    // Platform commission (already deducted in internalSupplierPrice calculation)
    const platformCommission = order.adminMargin || 0;
    const total = subtotal;

    // Prepare invoice items (all order items if internalSupplierPrice is available, otherwise only assigned items)
    const itemsToInvoice = order.internalSupplierPrice
      ? order.orderItems
      : assignedOrderItems;
    
    const invoiceItems = itemsToInvoice.map((item) => ({
      name: item.item?.name || "Unknown Item",
      sku: item.itemId || "N/A",
      quantity: item.quantity,
      unitPrice: item.internalSupplierPrice || item.price,
      subtotal: (item.internalSupplierPrice || item.price) * item.quantity,
    }));

    // Supplier invoice is always PAID when created (payment was confirmed)
    const invoiceStatus = "PAID";

    // If invoice exists, update it
    if (existingInvoice) {
      const updatedInvoice = await this.prisma.invoice.update({
        where: { id: existingInvoice.id },
        data: {
          status: invoiceStatus,
          paymentId: paymentId || existingInvoice.paymentId,
          paidAt: new Date(),
          updatedAt: new Date(),
        },
      });

      this.logger.log(
        `Supplier invoice updated: ${updatedInvoice.invoiceNumber} for order ${orderId}, trader ${traderId}`
      );

      return updatedInvoice;
    }

    // Generate invoice number for new invoice (supplier invoices use SUP prefix)
    const invoiceNumber = await this.generateSupplierInvoiceNumber();

    // Get trader user ID
    const traderUserId = order.trader.userId;

    // Create new supplier invoice
    const invoice = await this.prisma.invoice.create({
      data: {
        invoiceNumber,
        invoiceType: "SUPPLIER_INTERNAL",
        orderId,
        userId: traderUserId, // Trader's user ID
        paymentId,
        subtotal,
        platformFee: platformCommission,
        total,
        items: JSON.stringify(invoiceItems),
        status: invoiceStatus,
        issuedAt: new Date(),
        paidAt: new Date(),
        notes: `Supplier invoice for order ${order.orderNumber || order.id}`,
      },
    });

    this.logger.log(
      `Supplier invoice created: ${invoiceNumber} for order ${orderId}, trader ${traderId}`
    );

    return invoice;
  }

  /**
   * Generate supplier invoice number (format: SUP-2025-000001)
   */
  private async generateSupplierInvoiceNumber(): Promise<string> {
    const currentYear = new Date().getFullYear();
    const prefix = `SUP-${currentYear}-`;

    // Get last supplier invoice of current year
    const lastInvoice = await this.prisma.invoice.findFirst({
      where: {
        invoiceNumber: { startsWith: prefix },
        invoiceType: "SUPPLIER_INTERNAL",
      },
      orderBy: { createdAt: "desc" },
    });

    let sequence = 1;
    if (lastInvoice) {
      const lastSequence = parseInt(lastInvoice.invoiceNumber.split("-")[2]);
      sequence = lastSequence + 1;
    }

    return `${prefix}${sequence.toString().padStart(6, "0")}`;
  }

  /**
   * Send invoice to customer via email (placeholder - implement email service)
   */
  async sendInvoiceToCustomer(invoiceId: string) {
    const invoice = await this.getInvoice(invoiceId);
    const order = invoice.order;
    const customerEmail = order.user.email;
    const customerName = order.user.name;

    // Generate invoice HTML
    const invoiceHTML = await this.generateInvoiceHTML(invoiceId);

    // Generate public invoice link
    const frontendUrl = this.configService.get<string>("FRONTEND_CLIENT_URL") || "https://montralifts.com";
    const invoiceLink = `${frontendUrl}/invoice/${invoice.id}`;

    // TODO: Implement email service (nodemailer, SendGrid, etc.)
    // For now, just log the action
    this.logger.log(
      `Invoice ${invoice.invoiceNumber} should be sent to ${customerEmail}`
    );
    this.logger.log(`Invoice link: ${invoiceLink}`);

    // Return invoice link for manual sharing or future email implementation
    return {
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      customerEmail,
      customerName,
      invoiceLink,
      invoiceHTML,
      sent: false, // Will be true when email service is implemented
    };
  }

  /**
   * Get invoice by ID
   */
  async getInvoice(invoiceId: string) {
    const invoice = await this.prisma.invoice.findUnique({
      where: { id: invoiceId },
      include: {
        order: {
          include: { orderItems: { include: { item: true } }, user: true },
        },
        user: true,
        payment: true,
      },
    });

    if (!invoice) {
      throw new NotFoundException("Invoice not found");
    }

    return invoice;
  }

  /**
   * Get invoice by order ID
   */
  async getInvoiceByOrder(orderId: string) {
    return this.prisma.invoice.findFirst({
      where: { orderId },
      include: {
        order: {
          include: { orderItems: { include: { item: true } }, user: true },
        },
        user: true,
        payment: true,
      },
    });
  }

  /**
   * Get all invoices for a user
   */
  async getUserInvoices(userId: string) {
    return this.prisma.invoice.findMany({
      where: { userId },
      include: {
        order: { select: { id: true, status: true } },
        payment: { select: { id: true, status: true } },
      },
      orderBy: { createdAt: "desc" },
    });
  }

  /**
   * Mark invoice as paid
   */
  async markInvoicePaid(invoiceId: string, paymentId: string) {
    return this.prisma.invoice.update({
      where: { id: invoiceId },
      data: {
        status: "PAID",
        paidAt: new Date(),
        paymentId,
      },
    });
  }

  /**
   * Update invoice status based on order payment status
   * Used when order payment status changes (e.g., REMAINING payment completes)
   */
  async updateInvoiceStatusByOrder(orderId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
    });

    if (!order) {
      throw new NotFoundException("Order not found");
    }

    const invoice = await this.prisma.invoice.findFirst({
      where: { orderId },
    });

    if (!invoice) {
      this.logger.warn(`No invoice found for order ${orderId}`);
      return null;
    }

    // Determine new status based on order payment status
    let newStatus = invoice.status;
    if (order.paymentStatus === "PAID" && invoice.status !== "PAID") {
      newStatus = "PAID";
    } else if (
      order.paymentStatus === "DEPOSIT_PAID" &&
      invoice.status !== "ISSUED"
    ) {
      newStatus = "ISSUED";
    }

    // Only update if status changed
    if (newStatus !== invoice.status) {
      const updatedInvoice = await this.prisma.invoice.update({
        where: { id: invoice.id },
        data: {
          status: newStatus,
          paidAt: newStatus === "PAID" ? new Date() : invoice.paidAt,
          updatedAt: new Date(),
        },
      });

      this.logger.log(
        `Invoice ${invoice.invoiceNumber} status updated to ${newStatus} for order ${orderId}`
      );

      return updatedInvoice;
    }

    return invoice;
  }

  /**
   * Generate HTML invoice (basic template)
   */
  async generateInvoiceHTML(invoiceId: string): Promise<string> {
    const invoice = await this.getInvoice(invoiceId);

    // Get order to check payment status and deposit info
    const order = invoice.order;
    const isPartiallyPaid =
      invoice.status === "ISSUED" && order.paymentStatus === "DEPOSIT_PAID";
    const depositAmount = order.depositAmount || 0;
    const remainingAmount = invoice.total - depositAmount;

    // Handle items - could be array, string, or empty
    let items: Array<{
      name: string;
      sku: string;
      quantity: number;
      unitPrice: number;
      subtotal: number;
    }> = [];

    if (invoice.items) {
      if (typeof invoice.items === "string") {
        try {
          items = invoice.items ? JSON.parse(invoice.items) : [];
        } catch (e) {
          items = [];
        }
      } else if (Array.isArray(invoice.items)) {
        items = invoice.items as Array<{
          name: string;
          sku: string;
          quantity: number;
          unitPrice: number;
          subtotal: number;
        }>;
      }
    }

    const html = `
<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="UTF-8">
  <title>فاتورة ${invoice.invoiceNumber}</title>
  <style>
    body { font-family: Arial, sans-serif; margin: 40px; direction: rtl; }
    .header { text-align: center; margin-bottom: 30px; }
    .header h1 { color: #333; margin: 0; }
    .invoice-info { margin-bottom: 20px; }
    .invoice-info p { margin: 5px 0; }
    table { width: 100%; border-collapse: collapse; margin-top: 20px; }
    th, td { border: 1px solid #ddd; padding: 12px; text-align: right; }
    th { background-color: #4CAF50; color: white; }
    .totals { margin-top: 20px; text-align: left; }
    .totals p { margin: 5px 0; font-size: 16px; }
    .totals .total { font-weight: bold; font-size: 20px; color: #4CAF50; }
    .footer { margin-top: 40px; text-align: center; color: #666; font-size: 12px; }
  </style>
</head>
<body>
  <div class="header">
    <h1>سوق قطع غيار المصاعد</h1>
    <p>فاتورة ضريبية مبسطة</p>
  </div>

  <div class="invoice-info">
    <p><strong>رقم الفاتورة:</strong> ${invoice.invoiceNumber}</p>
    <p><strong>تاريخ الإصدار:</strong> ${new Date(invoice.createdAt).toLocaleDateString("ar-EG")}</p>
    <p><strong>تاريخ الاستحقاق:</strong> ${new Date(invoice.dueDate).toLocaleDateString("ar-EG")}</p>
    <p><strong>الحالة:</strong> ${
      invoice.status === "PAID"
        ? "مدفوعة بالكامل"
        : invoice.status === "ISSUED" && isPartiallyPaid
        ? "مدفوعة جزئياً (عربون)"
        : "معلقة"
    }</p>
    ${
      isPartiallyPaid
        ? `<p><strong>العربون المدفوع:</strong> ${depositAmount.toFixed(
            2
          )} جنيه</p><p><strong>المبلغ المتبقي:</strong> ${remainingAmount.toFixed(
            2
          )} جنيه</p>`
        : ""
    }
    <p><strong>اسم العميل:</strong> ${invoice.order.user.name}</p>
    <p><strong>البريد الإلكتروني:</strong> ${invoice.order.user.email}</p>
  </div>

  <table>
    <thead>
      <tr>
        <th>الصنف</th>
        <th>رمز المنتج</th>
        <th>الكمية</th>
        <th>السعر</th>
        <th>الإجمالي</th>
      </tr>
    </thead>
    <tbody>
      ${items
        .map(
          (item) => `
        <tr>
          <td>${item.name}</td>
          <td>${item.sku}</td>
          <td>${item.quantity}</td>
          <td>${item.unitPrice.toFixed(2)} جنيه</td>
          <td>${item.subtotal.toFixed(2)} جنيه</td>
        </tr>
      `
        )
        .join("")}
    </tbody>
  </table>

  <div class="totals">
    <p>المجموع الفرعي: ${invoice.subtotal.toFixed(2)} جنيه</p>
    <p>رسوم المنصة (${((invoice.platformFee / invoice.subtotal) * 100).toFixed(1)}%): ${invoice.platformFee.toFixed(2)} جنيه</p>
    <p class="total">الإجمالي النهائي: ${invoice.total.toFixed(2)} جنيه</p>
    ${
      isPartiallyPaid
        ? `
    <p style="color: #2196F3; font-weight: bold; margin-top: 10px;">العربون المدفوع: ${depositAmount.toFixed(2)} جنيه</p>
    <p style="color: #FF9800; font-weight: bold;">المبلغ المتبقي: ${remainingAmount.toFixed(2)} جنيه (يتم دفعه عند الاستلام)</p>
    `
        : ""
    }
  </div>

  <div class="footer">
    <p>شكراً لتعاملكم معنا | سوق قطع غيار المصاعد</p>
    <p>للاستفسارات: support@elevator-parts.com</p>
  </div>
</body>
</html>
    `;

    return html;
  }

  /**
   * Save invoice as PDF (simplified - stores HTML for now)
   * TODO: Integrate PDF library (puppeteer/pdfkit) for production
   */
  async saveInvoicePDF(invoiceId: string): Promise<string> {
    const html = await this.generateInvoiceHTML(invoiceId);
    const fileName = `invoice-${invoiceId}.html`;
    const uploadsDir = path.join(process.cwd(), "uploads", "invoices");

    // Create directory if not exists
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }

    const filePath = path.join(uploadsDir, fileName);
    fs.writeFileSync(filePath, html);

    // Update invoice with file path
    await this.prisma.invoice.update({
      where: { id: invoiceId },
      data: {
        pdfUrl: `/uploads/invoices/${fileName}`,
        pdfGeneratedAt: new Date(),
      },
    });

    this.logger.log(`Invoice saved: ${fileName}`);
    return filePath;
  }

  async listInvoices(userId: string, userRole: string) {
    const where: any = {};

    if (userRole === "CUSTOMER") {
      where.userId = userId;
    } else if (userRole === "TRADER") {
      // Get trader's related orders
      const trader = await this.prisma.traderProfile.findUnique({
        where: { userId },
      });
      if (trader) {
        where.order = { traderId: trader.id };
      }
    }
    // ADMIN sees all

    return this.prisma.invoice.findMany({
      where,
      include: {
        order: {
          select: {
            orderNumber: true,
            total: true,
          },
        },
        user: {
          select: {
            name: true,
            email: true,
          },
        },
        payment: {
          select: {
            id: true,
            status: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });
  }
}
