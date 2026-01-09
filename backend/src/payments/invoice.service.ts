import { Injectable, Logger, NotFoundException, BadRequestException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { ConfigService } from "@nestjs/config";
import * as fs from "fs";
import * as path from "path";
import { getSubOrderDepositShare } from "../common/utils/deposit-allocation";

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
        platformFee: 0, // No platform commission in client invoice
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

    // Get order details with SubOrders for this trader
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        subOrders: {
          where: {
            traderId: traderId,
          },
          include: {
            subOrderItems: {
              include: {
                orderItem: {
                  include: { item: true },
                },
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

    // Get all SubOrders for this trader
    const traderSubOrders = order.subOrders.filter((so) => so.traderId === traderId);

    if (traderSubOrders.length === 0) {
      throw new BadRequestException(
        `No SubOrders found for trader ${traderId} in order ${orderId}`
      );
    }

    if (!order.trader) {
      throw new NotFoundException("Trader not found for this order");
    }

    // Calculate supplier total from SubOrders
    // Sum internalPrice from all SubOrders for this trader
    const subtotal = traderSubOrders.reduce(
      (sum, so) => sum + (so.internalPrice || 0),
      0
    );

    // Platform commission is sum of adminMargin from all SubOrders
    const platformCommission = traderSubOrders.reduce(
      (sum, so) => sum + (so.adminMargin || 0),
      0
    );

    // Prepare invoice items from all SubOrders
    // Group items by itemId to combine quantities from multiple SubOrders
    const itemsMap = new Map<string, {
      name: string;
      sku: string;
      quantity: number;
      totalInternalPrice: number;
    }>();

    // Collect items from all SubOrders
    for (const subOrder of traderSubOrders) {
      const subOrderInternalPrice = subOrder.internalPrice || 0;
      const subOrderTotal = subOrder.total || 0;
      
      for (const subOrderItem of subOrder.subOrderItems) {
        const orderItem = subOrderItem.orderItem;
        const item = orderItem.item;
        const itemId = orderItem.itemId || "unknown";
        const itemSubtotal = orderItem.subtotal || 0;
        
        // Calculate internal price for this item proportionally
        const itemInternalPrice = subOrderTotal > 0 && itemSubtotal > 0
          ? (subOrderInternalPrice * itemSubtotal) / subOrderTotal
          : 0;

        if (itemsMap.has(itemId)) {
          const existing = itemsMap.get(itemId)!;
          existing.quantity += orderItem.quantity;
          existing.totalInternalPrice += itemInternalPrice;
        } else {
          itemsMap.set(itemId, {
            name: item?.name || item?.nameAr || "Unknown Item",
            sku: itemId,
            quantity: orderItem.quantity,
            totalInternalPrice: itemInternalPrice,
          });
        }
      }
    }

    // Convert map to invoice items array
    const invoiceItems = Array.from(itemsMap.values()).map((item) => {
      const unitPrice = item.quantity > 0 
        ? item.totalInternalPrice / item.quantity 
        : 0;
      
      return {
        name: item.name,
        sku: item.sku,
        quantity: item.quantity,
        unitPrice: unitPrice,
        subtotal: item.totalInternalPrice,
      };
    });

    // Recalculate subtotal from invoice items to ensure accuracy
    const recalculatedSubtotal = invoiceItems.reduce(
      (sum, item) => sum + item.subtotal,
      0
    );
    
    // Use recalculated subtotal if it's more accurate
    const finalSubtotal = Math.abs(recalculatedSubtotal - subtotal) < 0.01 
      ? subtotal 
      : recalculatedSubtotal;
    const finalTotal = finalSubtotal;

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
        subtotal: finalSubtotal,
        platformFee: platformCommission,
        total: finalTotal,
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
   * Generate SubOrder invoice number (format: SUB-INV-2025-000001)
   */
  private async generateSubOrderInvoiceNumber(): Promise<string> {
    const currentYear = new Date().getFullYear();
    const prefix = `SUB-INV-${currentYear}-`;

    // Get last SubOrder invoice of current year
    const lastInvoice = await this.prisma.invoice.findFirst({
      where: {
        invoiceNumber: { startsWith: prefix },
      },
      orderBy: { createdAt: "desc" },
    });

    let sequence = 1;
    if (lastInvoice) {
      const lastSequence = parseInt(lastInvoice.invoiceNumber.split("-")[3]);
      sequence = lastSequence + 1;
    }

    return `${prefix}${sequence.toString().padStart(6, "0")}`;
  }

  /**
   * Create SubOrder invoices (both CLIENT and SUPPLIER_INTERNAL)
   * Created when SubOrder is delivered or cash payment is received
   * Returns both invoices
   */
  async createSubOrderInvoice(params: {
    subOrderId: string;
    traderId: string;
    paymentId?: string;
  }) {
    const { subOrderId, traderId, paymentId } = params;

    // Check if both invoices already exist
    const existingClientInvoice = await this.prisma.invoice.findFirst({
      where: {
        subOrderId,
        invoiceType: "CLIENT",
      },
    });

    const existingSupplierInvoice = await this.prisma.invoice.findFirst({
      where: {
        subOrderId,
        invoiceType: "SUPPLIER_INTERNAL",
      },
    });

    // Get SubOrder details with items and order
    const subOrder = await this.prisma.subOrder.findUnique({
      where: { id: subOrderId },
      include: {
        subOrderItems: {
          include: {
            orderItem: {
              include: { item: true },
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
            subOrders: {
              select: {
                id: true,
                total: true,
                createdAt: true,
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
      throw new BadRequestException(
        `SubOrder ${subOrderId} does not belong to trader ${traderId}`
      );
    }

    const subOrderDepositShare = subOrder.hasDepositAllocated
      ? getSubOrderDepositShare(
          subOrderId,
          (subOrder.order.subOrders || []).map((so) => ({
            id: so.id,
            total: so.total,
            createdAt: so.createdAt,
          })),
          subOrder.order.total || 0,
          subOrder.order.depositAmount || 0
        )
      : 0;

    // Prepare invoice items for CLIENT invoice (use customer prices)
    const clientInvoiceItems = subOrder.subOrderItems.map((soi) => ({
      name: soi.orderItem.item?.name || soi.orderItem.item?.nameAr || "Unknown Item",
      sku: soi.orderItem.itemId || "N/A",
      quantity: soi.orderItem.quantity,
      unitPrice: soi.orderItem.price,
      subtotal: soi.orderItem.subtotal,
    }));

    // Prepare invoice items for SUPPLIER_INTERNAL invoice (use internal prices)
    const subOrderInternalPrice = subOrder.internalPrice || 0;
    const subOrderTotal = subOrder.total || 0;
    
    const supplierInvoiceItems = subOrder.subOrderItems.map((soi) => {
      const orderItem = soi.orderItem;
      const itemSubtotal = orderItem.subtotal || 0;
      
      // Calculate internal price for this item proportionally
      const itemInternalPrice = subOrderTotal > 0 && itemSubtotal > 0
        ? (subOrderInternalPrice * itemSubtotal) / subOrderTotal
        : 0;
      
      const unitPrice = orderItem.quantity > 0
        ? itemInternalPrice / orderItem.quantity
        : 0;
      
      return {
        name: orderItem.item?.name || orderItem.item?.nameAr || "Unknown Item",
        sku: orderItem.itemId || "N/A",
        quantity: orderItem.quantity,
        unitPrice: unitPrice,
        subtotal: itemInternalPrice,
      };
    });

    // Determine invoice status based on SubOrder status
    let invoiceStatus = "ISSUED";
    if (subOrder.status === "CASH_RECEIVED") {
      invoiceStatus = "PAID";
    }

    // Calculate totals for CLIENT invoice
    const clientSubtotal = subOrder.total;
    const clientTotal = subOrder.hasDepositAllocated && subOrderDepositShare > 0
      ? Math.max(0, subOrder.total - subOrderDepositShare)
      : subOrder.total;

    // Calculate totals for SUPPLIER_INTERNAL invoice
    const supplierSubtotal = subOrder.internalPrice || 0;
    const platformCommission = subOrder.adminMargin || 0;
    const supplierTotal = supplierSubtotal;

    // Create or update CLIENT invoice
    let clientInvoice;
    if (existingClientInvoice) {
      clientInvoice = await this.prisma.invoice.update({
        where: { id: existingClientInvoice.id },
        data: {
          subtotal: clientSubtotal,
          total: clientTotal,
          status: invoiceStatus,
          paymentId,
          paidAt: invoiceStatus === "PAID" ? new Date() : undefined,
          updatedAt: new Date(),
        },
      });
      this.logger.log(
        `Client invoice updated: ${clientInvoice.invoiceNumber} for SubOrder ${subOrderId}`
      );
    } else {
      const clientInvoiceNumber = await this.generateInvoiceNumber();
      clientInvoice = await this.prisma.invoice.create({
        data: {
          invoiceNumber: clientInvoiceNumber,
          invoiceType: "CLIENT",
          orderId: subOrder.orderId,
          subOrderId,
          userId: subOrder.order.userId,
          paymentId,
          subtotal: clientSubtotal,
          platformFee: 0, // No platform commission shown to client
          total: clientTotal,
          items: JSON.stringify(clientInvoiceItems),
          status: invoiceStatus,
          issuedAt: new Date(),
          paidAt: invoiceStatus === "PAID" ? new Date() : undefined,
          clientName: subOrder.order.user?.name || undefined,
          clientPhone: subOrder.order.user?.phone || undefined,
          notes: `Client invoice for SubOrder ${subOrderId}, Order ${subOrder.order.orderNumber}`,
        },
      });
      this.logger.log(
        `Client invoice created: ${clientInvoiceNumber} for SubOrder ${subOrderId}`
      );
    }

    // Create or update SUPPLIER_INTERNAL invoice
    let supplierInvoice;
    if (existingSupplierInvoice) {
      supplierInvoice = await this.prisma.invoice.update({
        where: { id: existingSupplierInvoice.id },
        data: {
          status: invoiceStatus,
          paymentId,
          paidAt: invoiceStatus === "PAID" ? new Date() : undefined,
          updatedAt: new Date(),
        },
      });
      this.logger.log(
        `Supplier invoice updated: ${supplierInvoice.invoiceNumber} for SubOrder ${subOrderId}`
      );
    } else {
      const supplierInvoiceNumber = await this.generateSubOrderInvoiceNumber();
      supplierInvoice = await this.prisma.invoice.create({
        data: {
          invoiceNumber: supplierInvoiceNumber,
          invoiceType: "SUPPLIER_INTERNAL",
          orderId: subOrder.orderId,
          subOrderId,
          userId: subOrder.trader?.userId,
          paymentId,
          subtotal: supplierSubtotal,
          platformFee: platformCommission,
          total: supplierTotal,
          items: JSON.stringify(supplierInvoiceItems),
          status: invoiceStatus,
          issuedAt: new Date(),
          paidAt: invoiceStatus === "PAID" ? new Date() : undefined,
          clientName: subOrder.order.user?.name || undefined,
          clientPhone: subOrder.order.user?.phone || undefined,
          notes: `Supplier invoice for SubOrder ${subOrderId}, Order ${subOrder.order.orderNumber}`,
        },
      });
      this.logger.log(
        `Supplier invoice created: ${supplierInvoiceNumber} for SubOrder ${subOrderId}, trader ${traderId}`
      );
    }

    return {
      clientInvoice,
      supplierInvoice,
    };
  }

  /**
   * Get invoice for SubOrder
   * @param subOrderId SubOrder ID
   * @param type 'client' for CLIENT invoice, 'supplier' for SUPPLIER_INTERNAL invoice (default: 'supplier')
   */
  async getSubOrderInvoice(subOrderId: string, type: 'client' | 'supplier' = 'supplier') {
    const invoiceType = type === 'client' ? 'CLIENT' : 'SUPPLIER_INTERNAL';
    
    const invoice = await this.prisma.invoice.findFirst({
      where: {
        subOrderId,
        invoiceType,
      },
      include: {
        subOrder: {
          include: {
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
            order: {
              include: {
                orderItems: { include: { item: true } },
                user: true,
              },
            },
          },
        },
        order: {
          include: {
            orderItems: { include: { item: true } },
            user: true,
          },
        },
        user: true,
        payment: true,
      },
      orderBy: { createdAt: "desc" },
    });

    if (!invoice) {
      throw new NotFoundException(`${invoiceType} invoice not found for this SubOrder`);
    }

    return invoice;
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
          include: {
            orderItems: { include: { item: true } },
            user: true,
          },
        },
        subOrder: {
          include: {
            order: {
              include: {
                orderItems: { include: { item: true } },
                user: true,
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
    const supportEmail = await this.getSupportEmail();

    // Handle SubOrder invoices
    if (invoice.subOrderId && invoice.subOrder) {
      if (invoice.invoiceType === "CLIENT") {
        return this.generateClientInvoiceHTML(invoice);
      } else if (invoice.invoiceType === "SUPPLIER_INTERNAL") {
        return this.generateSupplierInvoiceHTML(invoice);
      }
      // Fallback to supplier invoice for backward compatibility
      return this.generateSupplierInvoiceHTML(invoice);
    }

    // Get order with payments to check payment status and deposit info
    const order = await this.prisma.order.findUnique({
      where: { id: invoice.orderId },
      include: {
        payments: {
          where: { status: "COMPLETED" },
          orderBy: { createdAt: "asc" },
        },
        user: true,
      },
    });

    if (!order) {
      throw new NotFoundException("Order not found");
    }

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
      <p><strong>الاسم:</strong> ${order.user.name}</p>
      <p><strong>البريد الإلكتروني:</strong> ${order.user.email}</p>
      ${order.user.phone ? `<p><strong>الهاتف:</strong> ${order.user.phone}</p>` : ""}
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
    ${depositAmount > 0 ? `
    <p>العربون: ${depositAmount.toFixed(2)} جنيه</p>
    ` : ""}
    <p class="total">الإجمالي النهائي: ${invoice.total.toFixed(2)} جنيه</p>
    ${order.payments && order.payments.length > 0 ? `
    <div style="margin-top: 20px; padding: 15px; background: #f9fafb; border-radius: 5px;">
      <h3 style="margin-top: 0;">معلومات الدفع:</h3>
      ${order.payments.map((payment: any) => `
        <p style="margin: 5px 0;">
          <strong>${
            payment.paymentType === "CUSTOMER_DEPOSIT_PLATFORM"
              ? "عربون"
              : "دفعة عميل"
          }:</strong> 
          ${payment.amount.toFixed(2)} جنيه 
          - طريقة الدفع: ${payment.paymentMethod === "CASH_ON_DELIVERY" ? "الدفع عند الاستلام" : payment.paymentMethod || "غير محدد"}
          ${payment.paidAt ? ` - تاريخ الدفع: ${new Date(payment.paidAt).toLocaleDateString("ar-EG")}` : ""}
        </p>
      `).join("")}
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

  /**
   * Generate HTML for SubOrder CLIENT invoice (customer-facing)
   * No platform fee, no trader information
   */
  private async generateClientInvoiceHTML(invoice: any): Promise<string> {
    const supportEmail = await this.getSupportEmail();
    const subOrder = invoice.subOrder;
    const order = subOrder.order;
    const depositShare = subOrder.hasDepositAllocated
      ? getSubOrderDepositShare(
          subOrder.id,
          (order.subOrders || []).map((so) => ({
            id: so.id,
            total: so.total,
            createdAt: so.createdAt,
          })),
          order.total || 0,
          order.depositAmount || 0
        )
      : 0;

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
        <p><strong>الاسم:</strong> ${order.user?.name || "غير متاح"}</p>
        <p><strong>البريد الإلكتروني:</strong> ${order.user?.email || "غير متاح"}</p>
        <p><strong>الهاتف:</strong> ${order.user?.phone || "غير متاح"}</p>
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
            <td>${item.name}</td>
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
      ${subOrder.hasDepositAllocated && depositShare > 0 ? `
      <div class="total-row">
        <span>خصم العربون:</span>
        <span>-${depositShare.toFixed(2)} جنيه</span>
      </div>
      ` : ""}
      <div class="total-row final">
        <span>الإجمالي:</span>
        <span>${invoice.total.toFixed(2)} جنيه</span>
      </div>
    </div>

    ${invoice.notes ? `
    <div style="margin-top: 30px; padding: 15px; background: #f9fafb; border-radius: 5px;">
      <strong>ملاحظات:</strong>
      <p>${invoice.notes}</p>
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
        <p><strong>الاسم:</strong> ${subOrder.trader?.user?.name || "غير متاح"}</p>
        <p><strong>البريد الإلكتروني:</strong> ${subOrder.trader?.user?.email || "غير متاح"}</p>
        <p><strong>الهاتف:</strong> ${subOrder.trader?.user?.phone || "غير متاح"}</p>
      </div>
      <div class="info-section">
        <h3>معلومات العميل</h3>
        <p><strong>الاسم:</strong> ${order.user?.name || "غير متاح"}</p>
        <p><strong>البريد الإلكتروني:</strong> ${order.user?.email || "غير متاح"}</p>
        <p><strong>الهاتف:</strong> ${order.user?.phone || "غير متاح"}</p>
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
            <td>${item.name}</td>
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
      <p>${invoice.notes}</p>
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
   * Create payout invoice for trader payout
   */
  async createPayoutInvoice(params: {
    paymentId: string;
    traderId: string;
  }): Promise<any> {
    const { paymentId, traderId } = params;

    // Get payment with trader info
    const payment: any = await this.prisma.payment.findUnique({
      where: { id: paymentId },
    });

    if (!payment) {
      throw new NotFoundException("Payment not found");
    }

    // Get trader info separately
    const trader = await this.prisma.traderProfile.findUnique({
      where: { id: traderId },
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
    });

    if (!trader) {
      throw new NotFoundException("Trader not found");
    }

    if (!payment.isTraderPayout || payment.traderId !== traderId) {
      throw new BadRequestException("Invalid payout payment");
    }

    // Check if invoice already exists
    const existingInvoice = await this.prisma.invoice.findFirst({
      where: { paymentId },
    });

    if (existingInvoice) {
      this.logger.log(`Invoice already exists for payout ${paymentId}`);
      return existingInvoice;
    }

    // Get trader balance breakdown
    // Import FinancialService dynamically to avoid circular dependency
    const { FinancialService: FinancialServiceClass } = await import("./financial.service");
    const financialService = new FinancialServiceClass(this.prisma);
    const balance = await financialService.getTraderBalance(traderId);
    const breakdown = await financialService.getTraderBalanceBreakdown(traderId);

    // Generate invoice number
    const invoiceNumber = await this.generatePayoutInvoiceNumber();

    // Prepare invoice items from breakdown
    const invoiceItems = breakdown.map((item) => ({
      name: `SubOrder ${item.orderNumber}`,
      sku: item.subOrderId,
      quantity: 1,
      unitPrice: item.depositAmount - item.adminMargin,
      subtotal: item.depositAmount - item.adminMargin,
    }));

    // Create invoice
    const invoice = await this.prisma.invoice.create({
      data: {
        invoiceNumber,
        invoiceType: "TRADER_PAYOUT",
        orderId: payment.orderId,
        userId: trader.userId,
        paymentId: payment.id,
        subtotal: balance.payable,
        platformFee: balance.receivable, // Commission owed
        total: payment.amount,
        items: JSON.stringify(invoiceItems),
        status: "PAID",
        issuedAt: new Date(),
        paidAt: new Date(),
        notes: `Payout invoice for trader ${trader.user?.name || traderId}. Receipt: ${payment.receiptImage || "N/A"}`,
      },
    });

    this.logger.log(
      `Payout invoice created: ${invoiceNumber} for payment ${paymentId}, trader ${traderId}`
    );

    return invoice;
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
   * Create settlement invoice from financial transfer
   * Used when transfer is confirmed to generate invoice automatically
   */
  async createSettlementInvoice(params: {
    transferId: string;
    traderId: string;
  }): Promise<any> {
    const { transferId, traderId } = params;

    this.logger.log(`[WORKFLOW - SETTLEMENT] Creating invoice for transfer ${transferId}`);

    // Get transfer details
    const transfer: any = await this.prisma.financialTransfer.findUnique({
      where: { id: transferId },
      include: {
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
        invoiceLinks: {
          include: {
            invoice: true,
          },
        },
      },
    });

    if (!transfer) {
      throw new NotFoundException("Transfer not found");
    }

    if (transfer.traderId !== traderId) {
      throw new BadRequestException("Transfer does not belong to this trader");
    }

    // Check if invoice already exists for this transfer
    const existingInvoice = await this.prisma.invoice.findFirst({
      where: {
        notes: { contains: `Transfer ID: ${transferId}` },
      },
    });

    if (existingInvoice) {
      this.logger.log(`Invoice already exists for transfer ${transferId}: ${existingInvoice.invoiceNumber}`);
      return existingInvoice;
    }

    // Get trader balance breakdown
    const { FinancialService: FinancialServiceClass } = await import("./financial.service");
    const financialService = new FinancialServiceClass(this.prisma);
    const breakdown = await financialService.getTraderBalanceBreakdown(traderId);

    // Generate invoice number based on direction
    let invoiceNumber: string;
    let invoiceType: string;
    let invoiceItems: any[];

    if (transfer.direction === "PAYOUT") {
      // Platform → Trader: Payout invoice
      invoiceNumber = await this.generatePayoutInvoiceNumber();
      invoiceType = "TRADER_PAYOUT";
      
      // Items: SubOrders included in payout
      invoiceItems = breakdown
        .filter((item) => item.status === "CASH_RECEIVED")
        .map((item) => ({
          name: `SubOrder ${item.orderNumber}`,
          sku: item.subOrderId,
          quantity: 1,
          unitPrice: item.depositAmount - item.adminMargin,
          subtotal: item.depositAmount - item.adminMargin,
        }));
    } else {
      // Trader → Platform: Commission payment invoice
      invoiceNumber = await this.generateCommissionInvoiceNumber();
      invoiceType = "TRADER_TO_PLATFORM";
      
      // Items: Commission from SubOrders
      invoiceItems = breakdown
        .filter((item) => item.status === "CASH_RECEIVED")
        .map((item) => ({
          name: `Commission for SubOrder ${item.orderNumber}`,
          sku: item.subOrderId,
          quantity: 1,
          unitPrice: item.adminMargin,
          subtotal: item.adminMargin,
        }));
    }

    // Create invoice
    const invoice = await this.prisma.invoice.create({
      data: {
        invoiceNumber,
        invoiceType,
        userId: transfer.trader.userId,
        subtotal: transfer.amount,
        total: transfer.amount,
        items: JSON.stringify(invoiceItems),
        status: "PAID",
        issuedAt: new Date(),
        paidAt: new Date(),
        notes: `Settlement invoice for ${transfer.direction} transfer. Transfer ID: ${transferId}. ${transfer.referenceNote || ""}`,
      },
    });

    this.logger.log(
      `[WORKFLOW - SETTLEMENT] Invoice created: ${invoiceNumber} | Type: ${invoiceType} | Transfer: ${transferId} | Amount: ${transfer.amount} EGP`
    );

    return invoice;
  }

  /**
   * Generate commission invoice number (format: COMM-2025-000001)
   */
  private async generateCommissionInvoiceNumber(): Promise<string> {
    const currentYear = new Date().getFullYear();
    const prefix = `COMM-${currentYear}-`;

    // Get last commission invoice of current year
    const lastInvoice = await this.prisma.invoice.findFirst({
      where: {
        invoiceNumber: { startsWith: prefix },
        invoiceType: "TRADER_TO_PLATFORM",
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
   * Create trader-to-platform invoice (commission payment invoice)
   */
  async createTraderToPlatformInvoice(params: {
    paymentId: string;
    traderId: string;
  }): Promise<any> {
    const { paymentId, traderId } = params;

    // Get payment with trader info
    const payment: any = await this.prisma.payment.findUnique({
      where: { id: paymentId },
    });

    if (!payment) {
      throw new NotFoundException("Payment not found");
    }

    // Get trader info separately
    const trader = await this.prisma.traderProfile.findUnique({
      where: { id: traderId },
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
    });

    if (!trader) {
      throw new NotFoundException("Trader not found");
    }

    if (!payment.isTraderPayout || payment.traderId !== traderId) {
      throw new BadRequestException("Invalid commission payment");
    }

    if (payment.payoutDirection !== "TRADER_TO_PLATFORM") {
      throw new BadRequestException("This payment is not a trader-to-platform payment");
    }

    // Check if invoice already exists
    const existingInvoice = await this.prisma.invoice.findFirst({
      where: { paymentId },
    });

    if (existingInvoice) {
      this.logger.log(`Invoice already exists for commission payment ${paymentId}`);
      return existingInvoice;
    }

    // Get commission breakdown from SubOrders
    const { FinancialService: FinancialServiceClass } = await import("./financial.service");
    const financialService = new FinancialServiceClass(this.prisma);
    const breakdown = await financialService.getTraderCommissionBreakdown(traderId);

    // Filter breakdown by payment amount if needed
    const relevantBreakdown = breakdown.filter(
      (item) => !payment.commissionAmount || item.commissionAmount <= payment.commissionAmount
    );

    // Generate invoice number
    const invoiceNumber = await this.generateCommissionInvoiceNumber();

    // Prepare invoice items from breakdown
    const invoiceItems = relevantBreakdown.map((item) => ({
      name: `SubOrder ${item.orderNumber}`,
      sku: item.subOrderId,
      quantity: 1,
      unitPrice: item.commissionAmount,
      subtotal: item.commissionAmount,
    }));

    // If no items, create a single item for the payment amount
    if (invoiceItems.length === 0) {
      invoiceItems.push({
        name: "Commission Payment",
        sku: paymentId,
        quantity: 1,
        unitPrice: payment.commissionAmount || payment.amount,
        subtotal: payment.commissionAmount || payment.amount,
      });
    }

    const totalCommission = payment.commissionAmount || payment.amount;

    // Create invoice
    const invoice = await this.prisma.invoice.create({
      data: {
        invoiceNumber,
        invoiceType: "TRADER_COMMISSION",
        orderId: payment.orderId,
        userId: trader.userId,
        paymentId: payment.id,
        subtotal: totalCommission,
        platformFee: 0, // No additional platform fee on commission
        total: totalCommission,
        items: JSON.stringify(invoiceItems),
        status: "PAID",
        issuedAt: new Date(),
        paidAt: new Date(),
        notes: `Commission payment invoice for trader ${trader.user?.name || traderId}. Receipt: ${payment.receiptImage || "N/A"}`,
      },
    });

    this.logger.log(
      `Commission invoice created: ${invoiceNumber} for payment ${paymentId}, trader ${traderId}`
    );

    return invoice;
  }

  /**
   * Create invoice for payout (handles both directions)
   */
  async createPayoutInvoiceForDirection(params: {
    paymentId: string;
    traderId: string;
  }): Promise<any> {
    const { paymentId, traderId } = params;

    // Get payment to determine direction
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
    });

    if (!payment) {
      throw new NotFoundException("Payment not found");
    }

    if (payment.payoutDirection === "TRADER_TO_PLATFORM") {
      return this.createTraderToPlatformInvoice({ paymentId, traderId });
    } else {
      // Default to platform-to-trader payout invoice
      return this.createPayoutInvoice({ paymentId, traderId });
    }
  }
}
