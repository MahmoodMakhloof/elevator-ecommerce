import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  ForbiddenException,
  Optional,
} from "@nestjs/common";
import { GeoService } from "../geo/geo.service";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { ConfigService } from "@nestjs/config";
import { SettingsService } from "../settings/settings.service";
import { escapeHtml } from "../common/html.util";
import { orderPaymentLabelAr } from "../common/payment-method-label";
import {
  renderInvoiceShell,
  formatEGP,
  displayVatBreakdown,
  formatInvoiceDate,
  statusBadge,
} from "../common/invoice-template";
import { htmlToPdf } from "../common/pdf.util";
import {
  buildClientInvoiceData,
  buildShippingInvoiceData,
  OrderForInvoice,
} from "./invoice-data.util";
import { toDecimal } from "../common/money.util";
import { MailService } from "../common/mail/mail.service";
import {
  stripSupplierIdentity,
  stripInternalCostFields,
} from "../common/supplier-privacy";

@Injectable()
export class InvoiceService {
  private readonly logger = new Logger(InvoiceService.name);

  constructor(
    private prisma: PrismaService,
    private configService: ConfigService,
    private settingsService: SettingsService,
    private mail: MailService,
    @Optional() private geo?: GeoService
  ) {}

  // Only non-sensitive user fields may ever leave the API. Never include the
  // raw User relation (it carries the bcrypt password hash and other fields).
  private static readonly SAFE_USER_SELECT = {
    id: true,
    name: true,
    email: true,
    phone: true,
  } as const;

  /**
   * Generate invoice number (format: INV-2025-000001).
   * Callers create inside a retry loop so a unique-collision under concurrency
   * simply re-generates the next number.
   */
  private async generateInvoiceNumber(): Promise<string> {
    const currentYear = new Date().getFullYear();
    const prefix = `INV-${currentYear}-`;

    const lastInvoice = await this.prisma.invoice.findFirst({
      where: { invoiceNumber: { startsWith: prefix } },
      orderBy: { invoiceNumber: "desc" },
    });

    let sequence = 1;
    if (lastInvoice) {
      const lastSequence = parseInt(lastInvoice.invoiceNumber.split("-")[2], 10);
      if (!Number.isNaN(lastSequence)) sequence = lastSequence + 1;
    }

    return `${prefix}${sequence.toString().padStart(6, "0")}`;
  }

  /**
   * Create a CLIENT invoice for an order (idempotent).
   *
   * Called when an order is placed. Prices are VAT-inclusive, so the invoice
   * total equals exactly what the customer pays (order.total) and VAT is broken
   * out of it — see buildClientInvoiceData / splitVatInclusive. Returns the
   * existing invoice if one was already created for the order.
   */
  async createInvoiceForOrder(orderId: string) {
    const existing = await this.prisma.invoice.findFirst({
      where: { orderId, invoiceType: "CLIENT" },
    });
    if (existing) return existing;

    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        user: { select: InvoiceService.SAFE_USER_SELECT },
        orderItems: { include: { item: true } },
      },
    });
    if (!order) {
      throw new NotFoundException("Order not found");
    }

    // Retry on invoiceNumber unique-collision (concurrent issuance).
    for (let attempt = 0; attempt < 5; attempt++) {
      const invoiceNumber = await this.generateInvoiceNumber();
      const data = buildClientInvoiceData(
        order as unknown as OrderForInvoice,
        invoiceNumber,
        // VAT of the store country (only Egypt today); geo config, not a constant.
        this.geo ? await this.geo.vatRate("EG") : undefined
      );
      try {
        const invoice = await this.prisma.invoice.create({
          data: data as unknown as Prisma.InvoiceUncheckedCreateInput,
        });
        this.logger.log(
          `Invoice ${invoice.invoiceNumber} created for order ${order.orderNumber}`
        );
        return invoice;
      } catch (error) {
        const isUniqueCollision =
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === "P2002";
        if (isUniqueCollision && attempt < 4) continue;
        throw error;
      }
    }
    // Unreachable: loop either returns or throws.
    throw new Error("Failed to allocate an invoice number");
  }

  /**
   * Issue — or re-price in place while still unpaid — the SHIPPING invoice of
   * one shipment from its current deliveryFee. Idempotent per sub-order.
   */
  async upsertShippingInvoice(subOrderId: string) {
    const subOrder = await this.prisma.subOrder.findUnique({
      where: { id: subOrderId },
      select: {
        id: true,
        deliveryFee: true,
        status: true,
        order: {
          select: {
            orderNumber: true,
            userId: true,
            shippingAddress: true,
            user: { select: InvoiceService.SAFE_USER_SELECT },
          },
        },
      },
    });
    if (!subOrder) throw new NotFoundException("SubOrder not found");
    if (subOrder.deliveryFee == null) throw new BadRequestException("Shipping fee is not set yet");

    const input = {
      subOrderId,
      userId: subOrder.order.userId,
      orderNumber: subOrder.order.orderNumber,
      deliveryFee: toDecimal(subOrder.deliveryFee).toNumber(),
      shippingAddress: subOrder.order.shippingAddress,
      user: subOrder.order.user,
    };

    const existing = await this.prisma.invoice.findUnique({
      where: { subOrderId_invoiceType: { subOrderId, invoiceType: "SHIPPING" } },
    });
    if (existing) {
      const fresh = buildShippingInvoiceData(input, existing.invoiceNumber);
      // A shipment pulled back (reschedule/reassign) voided its invoice; the
      // unique (subOrderId, invoiceType) key means the re-ship reuses that row.
      // Guarded on CANCELLED so a concurrent revive or settlement wins cleanly.
      if (existing.status === "CANCELLED" && subOrder.status === "SHIPPED") {
        const revived = await this.prisma.invoice.updateMany({
          where: { id: existing.id, status: "CANCELLED" },
          data: {
            status: "ISSUED",
            paidAt: null,
            issuedAt: new Date(),
            subtotal: fresh.subtotal,
            vatAmount: fresh.vatAmount,
            total: fresh.total,
            items: fresh.items as unknown as Prisma.InputJsonValue,
          },
        });
        if (revived.count === 0) {
          throw new BadRequestException("Shipping invoice changed; try again");
        }
        return this.prisma.invoice.findUniqueOrThrow({ where: { id: existing.id } });
      }
      if (toDecimal(existing.total).equals(fresh.total)) return existing;
      if (existing.status !== "ISSUED") {
        throw new BadRequestException("Shipping invoice is already settled");
      }
      // Guarded on ISSUED: delivery (PAID) or a cancellation may land between
      // the read above and this write, and a settled invoice is never re-priced.
      const repriced = await this.prisma.invoice.updateMany({
        where: { id: existing.id, status: "ISSUED" },
        data: {
          subtotal: fresh.subtotal,
          vatAmount: fresh.vatAmount,
          total: fresh.total,
          items: fresh.items as unknown as Prisma.InputJsonValue,
        },
      });
      if (repriced.count === 0) {
        throw new BadRequestException("Shipping invoice is already settled");
      }
      return this.prisma.invoice.findUniqueOrThrow({ where: { id: existing.id } });
    }

    for (let attempt = 0; attempt < 5; attempt++) {
      const data = buildShippingInvoiceData(input, await this.generateInvoiceNumber());
      try {
        return await this.prisma.invoice.create({
          data: data as unknown as Prisma.InvoiceUncheckedCreateInput,
        });
      } catch (error) {
        const isUniqueViolation =
          error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
        if (!isUniqueViolation) throw error;
        const isNumberCollision = String((error as any)?.meta?.target ?? "").includes("invoiceNumber");
        if (isNumberCollision) {
          if (attempt < 4) continue;
          throw error;
        }
        // Not the number index: a concurrent call created this sub-order's invoice first.
        return this.prisma.invoice.findUniqueOrThrow({
          where: { subOrderId_invoiceType: { subOrderId, invoiceType: "SHIPPING" } },
        });
      }
    }
    // Type-level backstop: the loop above always returns or throws.
    throw new Error("Failed to allocate an invoice number");
  }

  /**
   * The courier collected this shipment's shipping fee at delivery. Only an
   * ISSUED invoice moves to PAID (atomically), so a CANCELLED one never does.
   */
  async markShippingInvoicePaid(subOrderId: string): Promise<void> {
    const so = await this.prisma.subOrder.findUnique({
      where: { id: subOrderId },
      select: { deliveryFee: true },
    });
    if (!so || so.deliveryFee == null) return;
    const invoice = await this.upsertShippingInvoice(subOrderId);
    if (invoice.status !== "ISSUED") return;
    await this.prisma.invoice.updateMany({
      where: { id: invoice.id, status: "ISSUED" },
      data: { status: "PAID", paidAt: new Date() },
    });
  }

  /** The shipment was cancelled: its unpaid shipping invoice is void. */
  async cancelShippingInvoice(subOrderId: string): Promise<void> {
    await this.prisma.invoice.updateMany({
      where: { subOrderId, invoiceType: "SHIPPING", status: "ISSUED" },
      data: { status: "CANCELLED" },
    });
  }

  /**
   * Email the rendered invoice to the customer.
   *
   * `caller` is enforced exactly like a read: the owning customer, a trader
   * whose sub-order the invoice belongs to, or an admin. Anyone else gets 403.
   *
   * Reports the real outcome in `sent`: this used to return `sent: false`
   * unconditionally while logging "should be sent", so the endpoint answered
   * 200 and nothing ever left the building.
   */
  async sendInvoiceToCustomer(
    invoiceId: string,
    caller?: { userId?: string; role?: string }
  ) {
    const invoice = await this.getInvoice(invoiceId, caller);
    const customerEmail = invoice.order?.user?.email ?? invoice.user?.email;
    const customerName = invoice.order?.user?.name ?? invoice.user?.name;

    const invoiceHTML = await this.generateInvoiceHTML(invoiceId);

    const frontendUrl =
      this.configService.get<string>("FRONTEND_CLIENT_URL") ||
      "https://montralift.com";
    const invoiceLink = `${frontendUrl}/invoice/${invoice.id}`;

    if (!customerEmail) {
      this.logger.warn(
        `Invoice ${invoice.invoiceNumber} has no customer email to send to`
      );
      return {
        invoiceId: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        customerEmail,
        customerName,
        invoiceLink,
        invoiceHTML,
        sent: false,
        reason: "No email address on the account",
      };
    }

    // The rendered invoice is the body — it is already a self-contained,
    // inline-styled HTML document, and it embeds the same PII the customer is
    // entitled to see.
    const result = await this.mail.send({
      to: customerEmail,
      subject: `فاتورة ${invoice.invoiceNumber} — مونترا`,
      html: invoiceHTML,
    });

    if (result.sent) {
      this.logger.log(
        `Invoice ${invoice.invoiceNumber} sent to ${customerEmail}`
      );
    }

    return {
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      customerEmail,
      customerName,
      invoiceLink,
      invoiceHTML,
      sent: result.sent,
      ...(result.reason ? { reason: result.reason } : {}),
    };
  }

  /**
   * Get invoice by ID.
   *
   * Pass `caller` ({ userId, role }) to enforce ownership: the invoice's owner
   * (invoice.userId or the order's customer), a TRADER whose sub-order the
   * invoice belongs to, or an ADMIN may read it; anyone else gets a 403. Internal/trusted callers (e.g. HTML/send helpers) omit
   * `caller` to bypass the check — those paths are reached only after the
   * controller has already authorized the caller.
   */
  async getInvoice(
    invoiceId: string,
    caller?: { userId?: string; role?: string }
  ) {
    const invoice = await this.prisma.invoice.findUnique({
      where: { id: invoiceId },
      include: {
        order: {
          include: {
            orderItems: { include: { item: true } },
            user: { select: InvoiceService.SAFE_USER_SELECT },
          },
        },
        user: { select: InvoiceService.SAFE_USER_SELECT },
        subOrder: { select: { traderId: true, order: { select: { orderNumber: true, userId: true } } } },
      },
    });

    if (!invoice) {
      throw new NotFoundException("Invoice not found");
    }

    // Ownership enforcement (default-deny).
    if (caller) {
      const isAdmin = caller.role === "ADMIN";
      const isOwner =
        !!caller.userId &&
        (invoice.userId === caller.userId ||
          invoice.order?.userId === caller.userId ||
          invoice.subOrder?.order?.userId === caller.userId);
      let isSubOrderTrader = false;
      if (!isAdmin && !isOwner && caller.role === "TRADER" && caller.userId && invoice.subOrder?.traderId) {
        const trader = await this.prisma.traderProfile.findUnique({
          where: { userId: caller.userId },
          select: { id: true },
        });
        isSubOrderTrader = !!trader && trader.id === invoice.subOrder.traderId;
      }
      if (!isAdmin && !isOwner && !isSubOrderTrader) {
        throw new ForbiddenException(
          "You are not authorized to access this invoice"
        );
      }

      // The order include carries the selected supplier (traderId,
      // reservedSupplierId) and internal costs (internalSupplierPrice,
      // adminMargin). Only an ADMIN may see them; every other caller —
      // customer or trader — gets the invoice with both stripped.
      if (!isAdmin) {
        const stripped = stripInternalCostFields(stripSupplierIdentity(invoice));
        // A supplier sees the customer's name and phone on a shipping invoice
        // (delivery needs them) but never the email, as on every other
        // supplier view.
        return isOwner ? stripped : withoutCustomerEmail(stripped);
      }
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
   * Sync an order's invoice status with the order's payment status.
   * Called when an order is paid (e.g. COD marked PAID on delivery).
   */
  async updateInvoiceStatusByOrder(orderId: string) {
    const invoice = await this.prisma.invoice.findFirst({
      where: { orderId, invoiceType: "CLIENT" },
    });
    if (!invoice) {
      return null;
    }

    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      select: { paymentStatus: true },
    });
    if (!order) {
      throw new NotFoundException("Order not found");
    }

    if (order.paymentStatus === "PAID" && invoice.status !== "PAID") {
      const updated = await this.prisma.invoice.update({
        where: { id: invoice.id },
        data: { status: "PAID", paidAt: new Date() },
      });
      this.logger.log(
        `Invoice ${invoice.invoiceNumber} marked PAID for order ${orderId}`
      );
      return updated;
    }

    return invoice;
  }

  /**
   * Generate the branded HTML for a customer invoice.
   */
  async generateInvoiceHTML(invoiceId: string, opts: { forSupplier?: boolean } = {}): Promise<string> {
    const invoice = await this.getInvoice(invoiceId);
    const company = await this.settingsService.getCompanyInfo();

    const order = invoice.order;
    const isShipping = invoice.invoiceType === "SHIPPING";
    const orderNumber =
      order?.orderNumber || (invoice as any).subOrder?.order?.orderNumber || "—";
    const paymentLabel = isShipping
      ? "نقدًا للمندوب عند الاستلام"
      : order
        ? orderPaymentLabelAr(order)
        : "—";
    const customer = order?.user ?? invoice.user;
    const items = this.parseItems(invoice.items);

    const customerName =
      invoice.clientName || customer?.name || "غير متاح";
    // Suppliers never see the customer's email (name and phone stay: the
    // shipping invoice travels with the delivery).
    const customerEmail = opts.forSupplier ? "—" : customer?.email || "—";
    const customerPhone =
      invoice.clientPhone || customer?.phone || "—";

    const issuedAt = formatInvoiceDate(invoice.issuedAt || invoice.createdAt);
    const paidLine = invoice.paidAt
      ? `<div class="row"><span class="k">تاريخ الدفع</span><span class="v">${formatInvoiceDate(
          invoice.paidAt
        )}</span></div>`
      : "";
    const addressLine = invoice.clientAddress
      ? `<div class="row"><span class="k">العنوان</span><span class="v">${escapeHtml(
          invoice.clientAddress
        )}</span></div>`
      : "";

    const shownTotals = displayVatBreakdown(
      toDecimal(invoice.total).toNumber(),
      toDecimal(invoice.vatAmount).toNumber(),
    );

    const itemsRows = items
      .map(
        (item, i) => `
        <tr>
          <td class="num" style="color:var(--muted);width:32px;">${i + 1}</td>
          <td>${escapeHtml(item.name)}</td>
          <td class="num">${item.quantity}</td>
          <td class="num">${formatEGP(item.unitPrice)}</td>
          <td class="num">${formatEGP(item.lineTotal)}</td>
        </tr>`
      )
      .join("");

    const bodyHtml = `
      <div class="info-grid">
        <div class="info-card">
          <h3>فاتورة إلى</h3>
          <div class="row"><span class="k">الاسم</span><span class="v">${escapeHtml(
            customerName
          )}</span></div>
          <div class="row"><span class="k">البريد</span><span class="v">${escapeHtml(
            customerEmail
          )}</span></div>
          <div class="row"><span class="k">الهاتف</span><span class="v">${escapeHtml(
            customerPhone
          )}</span></div>
          ${addressLine}
        </div>
        <div class="info-card">
          <h3>تفاصيل الفاتورة</h3>
          <div class="row"><span class="k">رقم الطلب</span><span class="v">${escapeHtml(
            orderNumber
          )}</span></div>
          <div class="row"><span class="k">تاريخ الإصدار</span><span class="v">${issuedAt}</span></div>
          <div class="row"><span class="k">طريقة الدفع</span><span class="v">${escapeHtml(
            paymentLabel
          )}</span></div>
          ${paidLine}
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th class="num" style="width:32px;">#</th>
            <th>${isShipping ? "البند" : "الصنف"}</th>
            <th class="num">الكمية</th>
            <th class="num">سعر الوحدة</th>
            <th class="num">الإجمالي</th>
          </tr>
        </thead>
        <tbody>
          ${itemsRows || `<tr><td colspan="5" style="text-align:center;color:#94a3b8;">لا توجد أصناف</td></tr>`}
        </tbody>
      </table>

      <p style="font-size:12px;color:var(--muted);margin:10px 0 0;">جميع الأسعار بالجنيه المصري وتشمل ضريبة القيمة المضافة</p>
      <div class="totals">
        <div class="box">
          <div class="line"><span>القيمة قبل الضريبة</span><span class="v">${formatEGP(
            shownTotals.subtotal
          )}</span></div>
          <div class="line"><span>ضريبة القيمة المضافة (${invoice.vatPercentage}%)</span><span class="v">${formatEGP(
            shownTotals.vatAmount
          )}</span></div>
          <div class="grand"><span>الإجمالي المستحق</span><span class="v">${formatEGP(
            shownTotals.total
          )}</span></div>
        </div>
      </div>

      ${
        invoice.notes
          ? `<div class="note"><strong>ملاحظات:</strong> ${escapeHtml(
              invoice.notes
            )}</div>`
          : ""
      }
    `;

    return renderInvoiceShell({
      documentTitle: isShipping ? "فاتورة شحن" : "فاتورة",
      documentSubtitle: isShipping ? "SHIPPING INVOICE" : "INVOICE",
      invoiceNumber: invoice.invoiceNumber,
      statusHtml: statusBadge(invoice.status),
      company,
      bodyHtml,
    });
  }

  /**
   * Render a customer invoice as a real PDF buffer.
   */
  async generateInvoicePDF(invoiceId: string, opts: { forSupplier?: boolean } = {}): Promise<Buffer> {
    const html = await this.generateInvoiceHTML(invoiceId, opts);
    return htmlToPdf(html);
  }

  /** Tolerantly parse the immutable items JSON (new + legacy shapes). */
  private parseItems(raw: unknown): Array<{
    name: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }> {
    let parsed: any[] = [];
    if (typeof raw === "string") {
      try {
        parsed = raw ? JSON.parse(raw) : [];
      } catch {
        parsed = [];
      }
    } else if (Array.isArray(raw)) {
      parsed = raw;
    }

    return parsed.map((it) => {
      const quantity = Number(it.quantity) || 0;
      const unitPrice = Number(it.unitPrice) || 0;
      const lineTotal =
        it.lineTotal != null
          ? Number(it.lineTotal)
          : it.subtotal != null
          ? Number(it.subtotal)
          : unitPrice * quantity;
      return { name: String(it.name ?? "—"), quantity, unitPrice, lineTotal };
    });
  }

  async listInvoices(userId: string, userRole: string) {
    const where: Prisma.InvoiceWhereInput = {};

    if (userRole === "ADMIN") {
      // ADMIN sees all — leave `where` empty.
    } else if (userRole === "CUSTOMER") {
      where.userId = userId;
    } else if (userRole === "TRADER") {
      const trader = await this.prisma.traderProfile.findUnique({
        where: { userId },
      });
      if (trader) {
        // Only invoices of the trader's own sub-orders. Whole-order client
        // invoices carry customer prices and other suppliers' lines.
        where.subOrder = { traderId: trader.id };
      } else {
        // Default-deny: a trader without a profile sees nothing (never all).
        return [];
      }
    } else {
      // Default-deny: unknown/missing role sees nothing (never all).
      return [];
    }

    return this.prisma.invoice.findMany({
      where,
      include: {
        order: { select: { orderNumber: true, total: true } },
        // Traders get the customer's name only; email is not a supplier field.
        user: { select: userRole === "TRADER" ? { name: true } : { name: true, email: true } },
      },
      orderBy: { createdAt: "desc" },
    });
  }
}

/** The invoice as a supplier may see it: no customer email at any depth. */
function withoutCustomerEmail<T>(invoice: T): T {
  const strip = (u: any) => (u && typeof u === "object" ? (({ email: _e, ...rest }) => rest)(u) : u);
  const inv: any = { ...(invoice as any) };
  if (inv.user) inv.user = strip(inv.user);
  if (inv.order?.user) inv.order = { ...inv.order, user: strip(inv.order.user) };
  return inv;
}
