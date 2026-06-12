import { Injectable, Logger, NotFoundException, BadRequestException, ForbiddenException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { ConfigService } from "@nestjs/config";
import { escapeHtml } from "../common/html.util";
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
   * Get support email from system settings (fallback to default)
   */
  private async getSupportEmail(): Promise<string> {
    try {
      // Try to get from system settings first
      const setting = await this.prisma.systemSetting.findUnique({
        where: { key: "support_email" },
      });
      if (setting?.value) {
        return setting.value;
      }
    } catch (error) {
      this.logger.warn("Failed to get support email from settings, using default");
    }
    // Fallback to default
    return "support@elevator-parts.com";
  }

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
   * DEPRECATED: Create supplier invoice (Invoice Type B - for supplier/trader)
   * Invoices are now only used for commission settlement (CommissionInvoice)
   */
  async createSupplierInvoice(params: {
    orderId: string;
    traderId: string;
  }) {
    throw new BadRequestException(
      "Supplier invoices are deprecated. Invoices are only used for commission settlement (CommissionInvoice)."
    );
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
    const frontendUrl = this.configService.get<string>("FRONTEND_CLIENT_URL") || "https://montralift.com";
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
  // Only non-sensitive user fields may ever leave the API. Never include the
  // raw User relation (it carries the bcrypt password hash and other fields).
  private static readonly SAFE_USER_SELECT = {
    id: true,
    name: true,
    email: true,
    phone: true,
  } as const;

  async getInvoice(invoiceId: string) {
    const invoice = await this.prisma.invoice.findUnique({
      where: { id: invoiceId },
      include: {
        order: {
          include: {
            orderItems: { include: { item: true } },
            user: { select: InvoiceService.SAFE_USER_SELECT },
          },
        },
        subOrder: {
          include: {
            order: {
              include: {
                orderItems: { include: { item: true } },
                user: { select: InvoiceService.SAFE_USER_SELECT },
                subOrders: {
                  select: {
                    id: true,
                    total: true,
                    createdAt: true,
                  },
                },
              },
            },
          },
        },
        user: { select: InvoiceService.SAFE_USER_SELECT },
      },
    });

    if (!invoice) {
      throw new NotFoundException("Invoice not found");
    }

    return invoice;
  }

  /**
   * Enforce object-level authorization for an invoice.
   * - ADMIN: full access
   * - CUSTOMER: must own the invoice / underlying order
   * - TRADER: must own the related (sub)order
   * Anyone else (or unknown role on an authenticated route) is denied.
   */
  private async assertInvoiceAccess(
    invoice: any,
    userId?: string,
    userRole?: string
  ): Promise<void> {
    if (userRole === "ADMIN") return;

    const order = invoice.order ?? invoice.subOrder?.order;

    if (userRole === "CUSTOMER") {
      const ownerId = invoice.userId ?? order?.userId;
      if (ownerId && userId && ownerId === userId) return;
      throw new ForbiddenException("You do not have access to this invoice");
    }

    if (userRole === "TRADER") {
      const trader = await this.prisma.traderProfile.findUnique({
        where: { userId },
      });
      const invoiceTraderId =
        invoice.order?.traderId ?? invoice.subOrder?.traderId;
      if (trader && invoiceTraderId && invoiceTraderId === trader.id) return;
      throw new ForbiddenException("You do not have access to this invoice");
    }

    throw new ForbiddenException("You do not have access to this invoice");
  }

  /**
   * Authorized fetch — used by request handlers. Loads the invoice then
   * enforces ownership for the requesting principal.
   */
  async getInvoiceForUser(invoiceId: string, userId?: string, userRole?: string) {
    const invoice = await this.getInvoice(invoiceId);
    await this.assertInvoiceAccess(invoice, userId, userRole);
    return invoice;
  }

  /**
   * Authorized HTML render — enforces ownership before generating the document.
   */
  async generateInvoiceHTMLForUser(
    invoiceId: string,
    userId?: string,
    userRole?: string
  ): Promise<string> {
    const invoice = await this.getInvoice(invoiceId);
    await this.assertInvoiceAccess(invoice, userId, userRole);
    return this.generateInvoiceHTML(invoiceId);
  }

  /**
   * Get invoice by order ID
   */
  async getInvoiceByOrder(orderId: string) {
    return this.prisma.invoice.findFirst({
      where: { orderId },
      include: {
        order: {
          include: {
            orderItems: { include: { item: true } },
            user: { select: InvoiceService.SAFE_USER_SELECT },
          },
        },
        user: { select: InvoiceService.SAFE_USER_SELECT },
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
      },
      orderBy: { createdAt: "desc" },
    });
  }

  /**
   * Mark invoice as paid
   */
  async markInvoicePaid(invoiceId: string) {
    return this.prisma.invoice.update({
      where: { id: invoiceId },
      data: {
        status: "PAID",
        paidAt: new Date(),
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
      false &&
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
    const supportEmail = await this.getSupportEmail();

    // Get order with user info
    const order = await this.prisma.order.findUnique({
      where: { id: invoice.orderId },
      include: {
        user: { select: InvoiceService.SAFE_USER_SELECT },
      },
    });

    if (!order) {
      throw new NotFoundException("Order not found");
    }

    const isPartiallyPaid = false;
    const remainingAmount = invoice.total;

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
    <p><strong>رقم الطلب:</strong> ${order.orderNumber}</p>
    <p><strong>تاريخ الإصدار:</strong> ${new Date(invoice.issuedAt || invoice.createdAt).toLocaleDateString("ar-EG")}</p>
    <p><strong>الحالة:</strong> ${
      invoice.status === "PAID"
        ? "مدفوعة"
        : invoice.status === "ISSUED" && isPartiallyPaid
        ? "مدفوعة جزئياً"
        : "معلقة"
    }</p>
    ${invoice.paidAt ? `<p><strong>تاريخ الدفع:</strong> ${new Date(invoice.paidAt).toLocaleDateString("ar-EG")}</p>` : ""}
    <div style="margin-top: 15px; padding-top: 15px; border-top: 1px solid #ddd;">
      <h3 style="margin-top: 0;">معلومات العميل:</h3>
      <p><strong>الاسم:</strong> ${escapeHtml(order.user.name)}</p>
      <p><strong>البريد الإلكتروني:</strong> ${escapeHtml(order.user.email)}</p>
      ${order.user.phone ? `<p><strong>الهاتف:</strong> ${escapeHtml(order.user.phone)}</p>` : ""}
    </div>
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
          <td>${escapeHtml(item.name)}</td>
          <td>${escapeHtml(item.sku)}</td>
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
    <p class="total">الإجمالي النهائي: ${invoice.total.toFixed(2)} جنيه</p>
    ${invoice.status === "PAID" ? `
    <div style="margin-top: 20px; padding: 15px; background: #f9fafb; border-radius: 5px;">
      <h3 style="margin-top: 0;">معلومات الدفع:</h3>
      <p style="margin: 5px 0;">
        <strong>طريقة الدفع:</strong> ${order.paymentMethod === "CASH_ON_DELIVERY" ? "الدفع عند الاستلام" : order.paymentMethod || "غير محدد"}
        ${invoice.paidAt ? ` - تاريخ الدفع: ${new Date(invoice.paidAt).toLocaleDateString("ar-EG")}` : ""}
      </p>
    </div>
    ` : ""}
  </div>

  <div class="footer">
    <p>شكراً لتعاملكم معنا | سوق قطع غيار المصاعد</p>
    <p>للاستفسارات: ${supportEmail}</p>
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
      },
      orderBy: { createdAt: "desc" },
    });
  }

  /**
    const supportEmail = await this.getSupportEmail();
    const subOrder = invoice.subOrder;
    const order = subOrder.order;
    // Handle items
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
        items = invoice.items;
      }
    }

    const html = `
<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="UTF-8">
  <title>فاتورة ${invoice.invoiceNumber}</title>
  <style>
    body {
      font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
      direction: rtl;
      margin: 0;
      padding: 20px;
      background: #f5f5f5;
    }
    .invoice-container {
      max-width: 800px;
      margin: 0 auto;
      background: white;
      padding: 40px;
      box-shadow: 0 0 10px rgba(0,0,0,0.1);
    }
    .header {
      border-bottom: 3px solid #2563eb;
      padding-bottom: 20px;
      margin-bottom: 30px;
    }
    .header h1 {
      color: #2563eb;
      margin: 0;
      font-size: 32px;
    }
    .invoice-info {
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
    .total-section {
      margin-top: 30px;
      text-align: left;
    }
    .total-row {
      display: flex;
      justify-content: space-between;
      padding: 10px 0;
      border-bottom: 1px solid #e5e7eb;
    }
    .total-row.final {
      font-size: 20px;
      font-weight: bold;
      color: #2563eb;
      border-bottom: 3px solid #2563eb;
      margin-top: 10px;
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
      .invoice-container { box-shadow: none; }
    }
  </style>
</head>
<body>
  <div class="invoice-container">
    <div class="header">
      <h1>فاتورة العميل</h1>
      <p>رقم الفاتورة: ${invoice.invoiceNumber}</p>
      <p>رقم الطلب: ${order.orderNumber}</p>
    </div>

    <div class="invoice-info">
      <div class="info-section">
        <h3>معلومات العميل</h3>
        <p><strong>الاسم:</strong> ${order.user?.name ? escapeHtml(order.user.name) : "غير متاح"}</p>
        <p><strong>البريد الإلكتروني:</strong> ${order.user?.email ? escapeHtml(order.user.email) : "غير متاح"}</p>
        <p><strong>الهاتف:</strong> ${order.user?.phone ? escapeHtml(order.user.phone) : "غير متاح"}</p>
      </div>
      <div class="info-section">
        <h3>معلومات الفاتورة</h3>
        <p><strong>تاريخ الإصدار:</strong> ${new Date(invoice.issuedAt || invoice.createdAt).toLocaleDateString("ar-EG")}</p>
        <p><strong>الحالة:</strong> ${invoice.status === "PAID" ? "مدفوعة" : "غير مدفوعة"}</p>
        ${invoice.paidAt ? `<p><strong>تاريخ الدفع:</strong> ${new Date(invoice.paidAt).toLocaleDateString("ar-EG")}</p>` : ""}
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>المنتج</th>
          <th>الكمية</th>
          <th>السعر</th>
          <th>الإجمالي</th>
        </tr>
      </thead>
      <tbody>
        ${items.map(item => `
          <tr>
            <td>${escapeHtml(item.name)}</td>
            <td>${item.quantity}</td>
            <td>${item.unitPrice.toFixed(2)} جنيه</td>
            <td>${item.subtotal.toFixed(2)} جنيه</td>
          </tr>
        `).join("")}
      </tbody>
    </table>

    <div class="total-section">
      <div class="total-row">
        <span>المجموع الفرعي:</span>
        <span>${subOrder.total.toFixed(2)} جنيه</span>
      </div>
      <div class="total-row final">
        <span>الإجمالي:</span>
        <span>${invoice.total.toFixed(2)} جنيه</span>
      </div>
    </div>

    ${invoice.notes ? `
    <div style="margin-top: 30px; padding: 15px; background: #f9fafb; border-radius: 5px;">
      <strong>ملاحظات:</strong>
      <p>${escapeHtml(invoice.notes)}</p>
    </div>
    ` : ""}

    <div class="footer">
      <p>للاستفسارات، يرجى التواصل معنا على: ${supportEmail}</p>
      <p>شكراً لعملك معنا</p>
    </div>
  </div>
</body>
</html>
`;
    return html;
  }

  /**
   * Generate HTML for SubOrder SUPPLIER_INTERNAL invoice (platform-to-supplier)
   * Includes all details: trader info, customer info, platform fee
   */
  private async generateSupplierInvoiceHTML(invoice: any): Promise<string> {
    const supportEmail = await this.getSupportEmail();
    const subOrder = invoice.subOrder;
    const order = subOrder.order;

    // Handle items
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
        items = invoice.items;
      }
    }

    // Calculate subtotal from items if available (more accurate)
    const calculatedSubtotal = items.reduce((sum, item) => sum + item.subtotal, 0);
    const displaySubtotal = calculatedSubtotal > 0 ? calculatedSubtotal : (invoice.subtotal || 0);
    const displayTotal = invoice.total || displaySubtotal;

    const html = `
<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="UTF-8">
  <title>فاتورة ${invoice.invoiceNumber}</title>
  <style>
    body {
      font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
      direction: rtl;
      margin: 0;
      padding: 20px;
      background: #f5f5f5;
    }
    .invoice-container {
      max-width: 800px;
      margin: 0 auto;
      background: white;
      padding: 40px;
      box-shadow: 0 0 10px rgba(0,0,0,0.1);
    }
    .header {
      border-bottom: 3px solid #2563eb;
      padding-bottom: 20px;
      margin-bottom: 30px;
    }
    .header h1 {
      color: #2563eb;
      margin: 0;
      font-size: 32px;
    }
    .invoice-info {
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
    .total-section {
      margin-top: 30px;
      text-align: left;
    }
    .total-row {
      display: flex;
      justify-content: space-between;
      padding: 10px 0;
      border-bottom: 1px solid #e5e7eb;
    }
    .total-row.final {
      font-size: 20px;
      font-weight: bold;
      color: #2563eb;
      border-bottom: 3px solid #2563eb;
      margin-top: 10px;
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
      .invoice-container { box-shadow: none; }
    }
  </style>
</head>
<body>
  <div class="invoice-container">
    <div class="header">
      <h1>فاتورة المورد</h1>
      <p>رقم الفاتورة: ${invoice.invoiceNumber}</p>
      <p>رقم SubOrder: ${subOrder.id.slice(0, 8)}</p>
      <p>رقم الطلب: ${order.orderNumber}</p>
    </div>

    <div class="invoice-info">
      <div class="info-section">
        <h3>معلومات المورد</h3>
        <p><strong>الاسم:</strong> ${subOrder.trader?.user?.name ? escapeHtml(subOrder.trader.user.name) : "غير متاح"}</p>
        <p><strong>البريد الإلكتروني:</strong> ${subOrder.trader?.user?.email ? escapeHtml(subOrder.trader.user.email) : "غير متاح"}</p>
        <p><strong>الهاتف:</strong> ${subOrder.trader?.user?.phone ? escapeHtml(subOrder.trader.user.phone) : "غير متاح"}</p>
      </div>
      <div class="info-section">
        <h3>معلومات العميل</h3>
        <p><strong>الاسم:</strong> ${order.user?.name ? escapeHtml(order.user.name) : "غير متاح"}</p>
        <p><strong>البريد الإلكتروني:</strong> ${order.user?.email ? escapeHtml(order.user.email) : "غير متاح"}</p>
        <p><strong>الهاتف:</strong> ${order.user?.phone ? escapeHtml(order.user.phone) : "غير متاح"}</p>
      </div>
      <div class="info-section">
        <h3>معلومات الفاتورة</h3>
        <p><strong>تاريخ الإصدار:</strong> ${new Date(invoice.issuedAt || invoice.createdAt).toLocaleDateString("ar-EG")}</p>
        <p><strong>الحالة:</strong> ${invoice.status === "PAID" ? "مدفوعة" : "غير مدفوعة"}</p>
        ${invoice.paidAt ? `<p><strong>تاريخ الدفع:</strong> ${new Date(invoice.paidAt).toLocaleDateString("ar-EG")}</p>` : ""}
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>المنتج</th>
          <th>الكمية</th>
          <th>السعر</th>
          <th>الإجمالي</th>
        </tr>
      </thead>
      <tbody>
        ${items.map(item => `
          <tr>
            <td>${escapeHtml(item.name)}</td>
            <td>${item.quantity}</td>
            <td>${item.unitPrice.toFixed(2)} جنيه</td>
            <td>${item.subtotal.toFixed(2)} جنيه</td>
          </tr>
        `).join("")}
      </tbody>
    </table>

    <div class="total-section">
      <div class="total-row">
        <span>المجموع الفرعي:</span>
        <span>${displaySubtotal.toFixed(2)} جنيه</span>
      </div>
      ${invoice.platformFee > 0 ? `
      <div class="total-row">
        <span>عمولة المنصة:</span>
        <span>${invoice.platformFee.toFixed(2)} جنيه</span>
      </div>
      ` : ""}
      <div class="total-row final">
        <span>الإجمالي:</span>
        <span>${displayTotal.toFixed(2)} جنيه</span>
      </div>
    </div>

    ${invoice.notes ? `
    <div style="margin-top: 30px; padding: 15px; background: #f9fafb; border-radius: 5px;">
      <strong>ملاحظات:</strong>
      <p>${escapeHtml(invoice.notes)}</p>
    </div>
    ` : ""}

    <div class="footer">
      <p>للاستفسارات، يرجى التواصل معنا على: ${supportEmail}</p>
      <p>شكراً لعملك معنا</p>
    </div>
  </div>
</body>
</html>
`;
    return html;
  }

  /**
   * DEPRECATED: Create payout invoice for trader payout
   * Use CommissionInvoice for commission tracking instead
   */
  async createPayoutInvoice(params: {
    traderId: string;
  }): Promise<any> {
    throw new BadRequestException(
      "Payout invoices are deprecated. Use CommissionInvoice for commission tracking."
    );
  }

  /**
   * Generate payout invoice number (format: PAYOUT-2025-000001)
   */
  private async generatePayoutInvoiceNumber(): Promise<string> {
    const currentYear = new Date().getFullYear();
    const prefix = `PAYOUT-${currentYear}-`;

    // Get last payout invoice of current year
    const lastInvoice = await this.prisma.invoice.findFirst({
      where: {
        invoiceNumber: { startsWith: prefix },
        invoiceType: "TRADER_PAYOUT",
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
   * DEPRECATED: Create settlement invoice from financial transfer
   * Use CommissionInvoice for commission tracking instead
   */
  async createSettlementInvoice(params: {
    transferId: string;
    traderId: string;
  }): Promise<any> {
    throw new BadRequestException(
      "Settlement invoices are deprecated. Use CommissionInvoice for commission tracking."
    );
  }

  /**
   * DEPRECATED: Create trader-to-platform invoice
   * Use CommissionInvoice for commission tracking instead
   */
  async createTraderToPlatformInvoice(params: {
    traderId: string;
  }): Promise<any> {
    throw new BadRequestException(
      "Trader-to-platform invoices are deprecated. Use CommissionInvoice for commission tracking."
    );
  }

  /**
   * DEPRECATED: Create invoice for payout
   * Use CommissionInvoice for commission tracking instead
   */
  async createPayoutInvoiceForDirection(params: {
    traderId: string;
  }): Promise<any> {
    throw new BadRequestException(
      "Payout invoices are deprecated. Use CommissionInvoice for commission tracking."
    );
  }
}
