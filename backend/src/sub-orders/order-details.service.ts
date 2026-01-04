import { Injectable, Logger, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class OrderDetailsService {
  private readonly logger = new Logger(OrderDetailsService.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Generate professional HTML for order details with complete information
   * Includes customer details, pricing, deposit, net amount, and barcode
   */
  async generateOrderDetailsHTML(subOrderId: string): Promise<string> {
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
        trader: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
            companyName: true,
            companyAddress: true,
            phone: true,
          },
        },
      },
    });

    if (!subOrder) {
      throw new NotFoundException("SubOrder not found");
    }

    const order = subOrder.order;
    const customer = order.user;
    const trader = subOrder.trader;

    // Format address helper
    const formatAddress = (address: any): string => {
      if (!address) return "غير متوفر";
      if (typeof address === "string") return address;
      if (typeof address === "object") {
        const parts = [
          address.street,
          address.city,
          address.governorate,
          address.postalCode,
        ].filter(Boolean);
        return parts.join(", ") || "غير متوفر";
      }
      return "غير متوفر";
    };

    // Prepare items with pricing
    const items = subOrder.subOrderItems.map((soi) => ({
      name: soi.orderItem.item?.name || soi.orderItem.item?.nameAr || "Unknown Item",
      nameAr: soi.orderItem.item?.nameAr || soi.orderItem.item?.name || "Unknown Item",
      sku: soi.orderItem.item?.sku || soi.orderItem.itemId || "N/A",
      quantity: soi.orderItem.quantity,
      unitPrice: soi.orderItem.price,
      total: soi.orderItem.quantity * soi.orderItem.price,
    }));

    // Calculate financial details
    const total = subOrder.total;
    const depositShare = subOrder.depositShare || 0;
    const netAmount = total - depositShare;

    const html = `
<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>طلب رقم ${order.orderNumber} - Elevator Marketplace</title>
  <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;900&display=swap" rel="stylesheet">
  <script src="https://cdn.jsdelivr.net/npm/jsbarcode@3.11.5/dist/JsBarcode.all.min.js"></script>
  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }

    body {
      font-family: 'Cairo', 'Segoe UI', Tahoma, sans-serif;
      direction: rtl;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      padding: 20px;
      line-height: 1.6;
    }

    .document-container {
      max-width: 900px;
      margin: 0 auto;
      background: white;
      box-shadow: 0 20px 60px rgba(0,0,0,0.3);
      border-radius: 12px;
      overflow: hidden;
    }

    /* Header Section */
    .document-header {
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: white;
      padding: 40px;
      position: relative;
      overflow: hidden;
    }

    .document-header::before {
      content: '';
      position: absolute;
      top: -50%;
      right: -50%;
      width: 200%;
      height: 200%;
      background: radial-gradient(circle, rgba(255,255,255,0.1) 0%, transparent 70%);
      animation: pulse 4s ease-in-out infinite;
    }

    @keyframes pulse {
      0%, 100% { transform: scale(1); opacity: 0.5; }
      50% { transform: scale(1.1); opacity: 0.3; }
    }

    .header-content {
      position: relative;
      z-index: 1;
    }

    .company-logo {
      text-align: center;
      margin-bottom: 20px;
    }

    .company-logo h1 {
      font-size: 42px;
      font-weight: 900;
      margin: 0;
      text-shadow: 2px 2px 4px rgba(0,0,0,0.2);
      letter-spacing: 1px;
    }

    .company-logo p {
      font-size: 16px;
      opacity: 0.95;
      margin-top: 5px;
    }

    .document-title {
      text-align: center;
      margin: 20px 0;
      padding: 15px;
      background: rgba(255,255,255,0.15);
      border-radius: 8px;
      backdrop-filter: blur(10px);
    }

    .document-title h2 {
      font-size: 28px;
      font-weight: 700;
      margin-bottom: 8px;
    }

    .order-number-display {
      font-size: 20px;
      font-weight: 600;
      letter-spacing: 2px;
    }

    /* Barcode Section */
    .barcode-section {
      text-align: center;
      padding: 20px;
      background: white;
      margin: -10px 20px 20px 20px;
      border-radius: 8px;
      box-shadow: 0 4px 6px rgba(0,0,0,0.1);
    }

    #barcode {
      margin: 10px 0;
    }

    /* Content Section */
    .document-body {
      padding: 40px;
    }

    /* Info Cards Grid */
    .info-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 20px;
      margin-bottom: 30px;
    }

    .info-card {
      background: linear-gradient(135deg, #f5f7fa 0%, #e8edf3 100%);
      border-radius: 12px;
      padding: 25px;
      border-right: 5px solid #667eea;
      box-shadow: 0 2px 8px rgba(0,0,0,0.08);
      transition: transform 0.2s;
    }

    .info-card:hover {
      transform: translateY(-2px);
      box-shadow: 0 4px 12px rgba(0,0,0,0.12);
    }

    .info-card h3 {
      color: #667eea;
      font-size: 20px;
      font-weight: 700;
      margin-bottom: 15px;
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .info-card h3::before {
      content: '●';
      font-size: 24px;
    }

    .info-card p {
      color: #4a5568;
      margin: 8px 0;
      font-size: 15px;
      display: flex;
      justify-content: space-between;
    }

    .info-card strong {
      color: #2d3748;
      font-weight: 600;
    }

    .info-label {
      color: #718096;
      font-weight: 600;
    }

    /* Full Width Cards */
    .full-width-card {
      background: linear-gradient(135deg, #fef5e7 0%, #fdebd0 100%);
      border-radius: 12px;
      padding: 25px;
      margin-bottom: 20px;
      border-right: 5px solid #f39c12;
    }

    .full-width-card h3 {
      color: #f39c12;
      font-size: 20px;
      font-weight: 700;
      margin-bottom: 15px;
    }

    /* Products Table */
    .products-section {
      margin-top: 40px;
    }

    .section-title {
      font-size: 24px;
      font-weight: 700;
      color: #2d3748;
      margin-bottom: 20px;
      padding-bottom: 10px;
      border-bottom: 3px solid #667eea;
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .section-title::before {
      content: '📦';
      font-size: 28px;
    }

    table {
      width: 100%;
      border-collapse: separate;
      border-spacing: 0;
      margin-bottom: 30px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.08);
      border-radius: 8px;
      overflow: hidden;
    }

    thead {
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: white;
    }

    th {
      padding: 18px 15px;
      text-align: right;
      font-weight: 700;
      font-size: 16px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }

    tbody tr {
      background: white;
      transition: all 0.2s;
    }

    tbody tr:nth-child(even) {
      background: #f7fafc;
    }

    tbody tr:hover {
      background: #edf2f7;
      transform: scale(1.01);
    }

    td {
      padding: 18px 15px;
      text-align: right;
      border-bottom: 1px solid #e2e8f0;
      color: #4a5568;
      font-size: 15px;
    }

    td:first-child {
      font-weight: 600;
      color: #2d3748;
    }

    /* Financial Summary */
    .financial-summary {
      background: linear-gradient(135deg, #f0f4ff 0%, #e0e7ff 100%);
      border-radius: 12px;
      padding: 30px;
      margin: 30px 0;
      border: 2px solid #667eea;
    }

    .financial-summary h3 {
      color: #667eea;
      font-size: 22px;
      font-weight: 700;
      margin-bottom: 20px;
      text-align: center;
    }

    .summary-row {
      display: flex;
      justify-content: space-between;
      padding: 12px 20px;
      margin: 8px 0;
      background: white;
      border-radius: 8px;
      font-size: 16px;
    }

    .summary-row.total {
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: white;
      font-size: 20px;
      font-weight: 700;
      padding: 18px 20px;
    }

    .summary-row.deposit {
      background: #fef3c7;
      color: #92400e;
      font-weight: 600;
    }

    .summary-row.net {
      background: #d1fae5;
      color: #065f46;
      font-weight: 700;
      font-size: 18px;
      border: 2px solid #10b981;
    }

    .amount {
      font-weight: 700;
      font-size: 18px;
    }

    /* Footer */
    .document-footer {
      background: #f7fafc;
      padding: 30px;
      text-align: center;
      border-top: 3px solid #e2e8f0;
    }

    .footer-info {
      color: #718096;
      font-size: 14px;
      line-height: 1.8;
    }

    .footer-info p {
      margin: 5px 0;
    }

    .footer-info strong {
      color: #2d3748;
    }

    .print-info {
      margin-top: 20px;
      padding-top: 20px;
      border-top: 1px solid #cbd5e0;
      font-size: 13px;
      color: #a0aec0;
    }

    /* Print Styles */
    @media print {
      body {
        background: white;
        padding: 0;
      }

      .document-container {
        box-shadow: none;
        border-radius: 0;
      }

      .info-card:hover,
      tbody tr:hover {
        transform: none;
      }

      @page {
        margin: 1cm;
        size: A4;
      }
    }

    /* Responsive */
    @media (max-width: 768px) {
      .info-grid {
        grid-template-columns: 1fr;
      }

      .document-header,
      .document-body {
        padding: 20px;
      }

      table {
        font-size: 13px;
      }

      th, td {
        padding: 12px 8px;
      }
    }
  </style>
</head>
<body>
  <div class="document-container">
    <!-- Header -->
    <div class="document-header">
      <div class="header-content">
        <div class="company-logo">
          <h1>🏢 ELEVATOR MARKETPLACE</h1>
          <p>منصة متخصصة في توريد وتركيب المصاعد</p>
        </div>
        <div class="document-title">
          <h2>📋 تفاصيل الطلب</h2>
          <div class="order-number-display">${order.orderNumber}</div>
        </div>
      </div>
    </div>

    <!-- Barcode -->
    <div class="barcode-section">
      <svg id="barcode"></svg>
      <p style="color: #718096; font-size: 12px; margin-top: 5px;">SubOrder ID: ${subOrder.id.slice(0, 8)}</p>
    </div>

    <!-- Body Content -->
    <div class="document-body">
      <!-- Customer & Delivery Info -->
      <div class="info-grid">
        <div class="info-card">
          <h3>👤 معلومات العميل</h3>
          <p><span class="info-label">الاسم:</span> <strong>${customer?.name || "غير متوفر"}</strong></p>
          <p><span class="info-label">الهاتف:</span> <strong>${customer?.phone || "غير متوفر"}</strong></p>
          <p><span class="info-label">البريد:</span> <strong style="font-size: 13px;">${customer?.email || "غير متوفر"}</strong></p>
        </div>

        <div class="info-card">
          <h3>🚚 معلومات التوصيل</h3>
          <p><span class="info-label">العنوان:</span></p>
          <p style="margin-right: 20px; line-height: 1.8;"><strong>${formatAddress(order.shippingAddress)}</strong></p>
          <p><span class="info-label">الحالة:</span> <strong>${this.translateStatus(subOrder.status)}</strong></p>
        </div>
      </div>

      <!-- Trader Info -->
      ${trader ? `
      <div class="full-width-card">
        <h3>🏪 معلومات المورد</h3>
        <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 15px;">
          <p><span class="info-label">الشركة:</span> <strong>${trader.companyName || "غير متوفر"}</strong></p>
          <p><span class="info-label">المسؤول:</span> <strong>${trader.user?.name || "غير متوفر"}</strong></p>
          <p><span class="info-label">الهاتف:</span> <strong>${trader.phone || "غير متوفر"}</strong></p>
        </div>
      </div>
      ` : ""}

      <!-- Notes (if any) -->
      ${order.notes ? `
      <div class="full-width-card" style="background: linear-gradient(135deg, #fef3c7 0%, #fde68a 100%); border-right-color: #f59e0b;">
        <h3 style="color: #f59e0b;">📝 ملاحظات هامة</h3>
        <p style="color: #92400e; font-size: 15px; line-height: 1.8;">${order.notes}</p>
      </div>
      ` : ""}

      <!-- Products Table -->
      <div class="products-section">
        <h3 class="section-title">قائمة المنتجات</h3>
        <table>
          <thead>
            <tr>
              <th>اسم المنتج</th>
              <th>رمز المنتج (SKU)</th>
              <th>الكمية</th>
              <th>سعر الوحدة</th>
              <th>الإجمالي</th>
            </tr>
          </thead>
          <tbody>
            ${items.map((item) => `
            <tr>
              <td><strong>${item.nameAr}</strong></td>
              <td style="color: #718096;">${item.sku}</td>
              <td><strong style="color: #667eea;">${item.quantity}</strong></td>
              <td>${item.unitPrice.toLocaleString("ar-EG")} جنيه</td>
              <td><strong style="color: #10b981;">${item.total.toLocaleString("ar-EG")} جنيه</strong></td>
            </tr>
            `).join("")}
          </tbody>
        </table>
      </div>

      <!-- Financial Summary -->
      <div class="financial-summary">
        <h3>💰 الملخص المالي</h3>
        <div class="summary-row total">
          <span>إجمالي الطلب (Total)</span>
          <span class="amount">${total.toLocaleString("ar-EG")} جنيه</span>
        </div>
        ${depositShare > 0 ? `
        <div class="summary-row deposit">
          <span>العربون المدفوع مسبقاً (Deposit)</span>
          <span class="amount">- ${depositShare.toLocaleString("ar-EG")} جنيه</span>
        </div>
        ` : ""}
        <div class="summary-row net">
          <span>المبلغ المستحق عند التوصيل (Net Amount)</span>
          <span class="amount">${netAmount.toLocaleString("ar-EG")} جنيه</span>
        </div>
      </div>
    </div>

    <!-- Footer -->
    <div class="document-footer">
      <div class="footer-info">
        <p><strong>📅 تاريخ الإصدار:</strong> ${new Date().toLocaleDateString("ar-EG", {
          weekday: "long",
          year: "numeric",
          month: "long",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        })}</p>
        <p><strong>📞 للاستفسار:</strong> يرجى التواصل مع خدمة العملاء</p>
        <p style="margin-top: 15px; font-size: 13px;">هذا المستند مُصمم لتسهيل عملية التوصيل والتنفيذ</p>
      </div>
      <div class="print-info">
        <p>تم الإنشاء تلقائياً بواسطة نظام Elevator Marketplace</p>
        <p>جميع الحقوق محفوظة © ${new Date().getFullYear()}</p>
      </div>
    </div>
  </div>

  <script>
    // Generate barcode on page load
    window.onload = function() {
      try {
        JsBarcode("#barcode", "${order.orderNumber}", {
          format: "CODE128",
          width: 2,
          height: 60,
          displayValue: true,
          fontSize: 14,
          margin: 10,
          background: "#ffffff",
          lineColor: "#000000"
        });
      } catch(e) {
        console.error("Barcode generation failed:", e);
      }
    };

    // Auto print dialog (optional - remove if not needed)
    // setTimeout(() => window.print(), 500);
  </script>
</body>
</html>
    `;

    return html;
  }

  /**
   * Translate SubOrder status to Arabic
   */
  private translateStatus(status: string): string {
    const statusMap: Record<string, string> = {
      PENDING_PAYMENT: "في انتظار الدفع",
      CONFIRMED: "مؤكد",
      ASSIGNED: "مُسند",
      ACCEPTED: "مقبول",
      SHIPPED: "تم الشحن",
      DELIVERED: "تم التوصيل",
      CASH_RECEIVED: "تم استلام النقدية",
      REJECTED: "مرفوض",
      CANCELLED: "ملغي",
    };

    return statusMap[status] || status;
  }
}

