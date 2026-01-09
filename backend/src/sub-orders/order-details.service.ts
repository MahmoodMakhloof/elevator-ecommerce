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
    const items = subOrder.subOrderItems?.map((soi) => ({
      name: soi.orderItem.item?.name || soi.orderItem.item?.nameAr || "Unknown Item",
      nameAr: soi.orderItem.item?.nameAr || soi.orderItem.item?.name || "Unknown Item",
      sku: soi.orderItem.itemId?.slice(0, 8) || "N/A",
      quantity: soi.orderItem.quantity,
      unitPrice: soi.orderItem.price,
      total: soi.orderItem.quantity * soi.orderItem.price,
    })) || [];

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
  <link href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700;900&display=swap" rel="stylesheet">
  <script src="https://cdn.jsdelivr.net/npm/jsbarcode@3.11.5/dist/JsBarcode.all.min.js"></script>
  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }

    body {
      font-family: 'Tajawal', Arial, sans-serif;
      direction: rtl;
      background: #f5f5f5;
      padding: 20px;
      line-height: 1.8;
      color: #333;
    }

    .document-container {
      max-width: 900px;
      margin: 0 auto;
      background: white;
      box-shadow: 0 2px 10px rgba(0,0,0,0.1);
      border: 1px solid #ddd;
    }

    /* Header Section */
    .document-header {
      background: #2c3e50;
      color: white;
      padding: 40px;
      border-bottom: 4px solid #34495e;
    }

    .company-info {
      text-align: center;
      margin-bottom: 30px;
    }

    .company-info h1 {
      font-size: 32px;
      font-weight: 900;
      margin: 0 0 10px 0;
      letter-spacing: 1px;
    }

    .company-info p {
      font-size: 15px;
      margin: 0;
      opacity: 0.9;
    }

    .document-title {
      text-align: center;
      padding: 20px;
      background: rgba(255,255,255,0.1);
      border: 2px solid rgba(255,255,255,0.2);
    }

    .document-title h2 {
      font-size: 24px;
      font-weight: 700;
      margin-bottom: 10px;
    }

    .order-number {
      font-size: 18px;
      font-weight: 700;
      letter-spacing: 2px;
    }

    /* Barcode Section */
    .barcode-section {
      text-align: center;
      padding: 25px;
      background: #fafafa;
      border-bottom: 1px solid #ddd;
    }

    #barcode {
      margin: 10px 0;
    }

    .suborder-id {
      color: #666;
      font-size: 12px;
      margin-top: 10px;
    }

    /* Content Section */
    .document-body {
      padding: 40px;
    }

    /* Info Grid */
    .info-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 20px;
      margin-bottom: 30px;
    }

    .info-card {
      background: #fafafa;
      border: 1px solid #e0e0e0;
      border-right: 3px solid #34495e;
      padding: 25px;
    }

    .info-card h3 {
      color: #2c3e50;
      font-size: 18px;
      font-weight: 700;
      margin-bottom: 15px;
      padding-bottom: 10px;
      border-bottom: 1px solid #ddd;
    }

    .info-card p {
      color: #555;
      margin: 10px 0;
      font-size: 15px;
      line-height: 1.8;
    }

    .info-card strong {
      color: #333;
      font-weight: 700;
    }

    .info-label {
      color: #666;
      font-weight: 500;
      display: inline-block;
      min-width: 100px;
    }

    /* Full Width Card */
    .full-width-card {
      background: #fafafa;
      border: 1px solid #e0e0e0;
      border-right: 3px solid #34495e;
      padding: 25px;
      margin-bottom: 20px;
    }

    .full-width-card h3 {
      color: #2c3e50;
      font-size: 18px;
      font-weight: 700;
      margin-bottom: 15px;
      padding-bottom: 10px;
      border-bottom: 1px solid #ddd;
    }

    .full-width-card.notes {
      background: #fffbf0;
      border-right-color: #f39c12;
    }

    .full-width-card.notes h3 {
      color: #f39c12;
    }

    .trader-info-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 15px;
    }

    /* Section Title */
    .section-title {
      font-size: 22px;
      font-weight: 700;
      color: #2c3e50;
      margin: 40px 0 20px 0;
      padding-bottom: 10px;
      border-bottom: 2px solid #34495e;
    }

    /* Products Table */
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 30px;
      border: 1px solid #ddd;
    }

    thead {
      background: #34495e;
      color: white;
    }

    th {
      padding: 15px;
      text-align: right;
      font-weight: 700;
      font-size: 15px;
      border: 1px solid #2c3e50;
    }

    tbody tr {
      background: white;
    }

    tbody tr:nth-child(even) {
      background: #fafafa;
    }

    td {
      padding: 15px;
      text-align: right;
      border: 1px solid #ddd;
      color: #555;
      font-size: 15px;
    }

    td:first-child {
      font-weight: 700;
      color: #333;
    }

    td:last-child {
      font-weight: 700;
      color: #2c3e50;
    }

    /* Financial Summary */
    .financial-summary {
      background: #fafafa;
      border: 2px solid #34495e;
      padding: 30px;
      margin: 30px 0;
    }

    .financial-summary h3 {
      color: #2c3e50;
      font-size: 20px;
      font-weight: 700;
      margin-bottom: 20px;
      text-align: center;
      padding-bottom: 15px;
      border-bottom: 2px solid #ddd;
    }

    .summary-row {
      display: flex;
      justify-content: space-between;
      padding: 15px 20px;
      margin: 10px 0;
      background: white;
      border: 1px solid #ddd;
      font-size: 16px;
    }

    .summary-row.total {
      background: #34495e;
      color: white;
      font-size: 18px;
      font-weight: 700;
      padding: 18px 20px;
      border: none;
    }

    .summary-row.deposit {
      background: #fff9e6;
      border-right: 3px solid #f39c12;
      font-weight: 700;
    }

    .summary-row.net {
      background: #e8f5e9;
      border-right: 3px solid #27ae60;
      font-weight: 700;
      font-size: 17px;
    }

    .amount {
      font-weight: 700;
      font-size: 18px;
    }

    /* Footer */
    .document-footer {
      background: #fafafa;
      padding: 30px;
      text-align: center;
      border-top: 2px solid #ddd;
    }

    .footer-info {
      color: #666;
      font-size: 14px;
      line-height: 1.8;
    }

    .footer-info p {
      margin: 8px 0;
    }

    .footer-info strong {
      color: #333;
      font-weight: 700;
    }

    .print-info {
      margin-top: 20px;
      padding-top: 20px;
      border-top: 1px solid #ddd;
      font-size: 12px;
      color: #999;
    }

    /* Print Styles */
    @media print {
      body {
        background: white;
        padding: 0;
      }

      .document-container {
        box-shadow: none;
        border: none;
      }

      @page {
        margin: 1.5cm;
        size: A4;
      }
    }

    /* Responsive */
    @media (max-width: 768px) {
      .info-grid {
        grid-template-columns: 1fr;
      }

      .trader-info-grid {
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
        padding: 10px 8px;
      }
    }
  </style>
</head>
<body>
  <div class="document-container">
    <!-- Header -->
    <div class="document-header">
      <div class="company-info">
        <h1>ELEVATOR MARKETPLACE</h1>
        <p>منصة متخصصة في توريد وتركيب المصاعد</p>
      </div>
      <div class="document-title">
        <h2>تفاصيل الطلب</h2>
        <div class="order-number">${order.orderNumber}</div>
      </div>
    </div>

    <!-- Barcode -->
    <div class="barcode-section">
      <div style="min-height: 100px; display: flex; align-items: center; justify-content: center;">
        <svg id="barcode"></svg>
      </div>
      <p class="suborder-id">رقم الطلب: ${order.orderNumber}</p>
      <p class="suborder-id">SubOrder ID: ${subOrder.id.slice(0, 8)}</p>
    </div>

    <!-- Body Content -->
    <div class="document-body">
      <!-- Customer & Delivery Info -->
      <div class="info-grid">
        <div class="info-card">
          <h3>معلومات العميل</h3>
          <p><span class="info-label">الاسم:</span> <strong>${customer?.name || "غير متوفر"}</strong></p>
          <p><span class="info-label">الهاتف:</span> <strong>${customer?.phone || "غير متوفر"}</strong></p>
          <p><span class="info-label">البريد الإلكتروني:</span> <strong>${customer?.email || "غير متوفر"}</strong></p>
        </div>

        <div class="info-card">
          <h3>معلومات التوصيل</h3>
          <p><span class="info-label">العنوان:</span></p>
          <p style="margin-right: 20px; line-height: 1.8;"><strong>${formatAddress(order.shippingAddress)}</strong></p>
          <p style="margin-top: 15px;"><span class="info-label">الحالة:</span> <strong>${this.translateStatus(subOrder.status)}</strong></p>
        </div>
      </div>


      <!-- Notes (if any) -->
      ${order.notes ? `
      <div class="full-width-card notes">
        <h3>ملاحظات هامة</h3>
        <p style="color: #555; font-size: 15px; line-height: 1.8;">${order.notes}</p>
      </div>
      ` : ""}

      <!-- Products Table -->
      <h3 class="section-title">قائمة المنتجات</h3>
      <table>
        <thead>
          <tr>
            <th>اسم المنتج</th>
            <th>رمز المنتج</th>
            <th>الكمية</th>
            <th>سعر الوحدة</th>
            <th>الإجمالي</th>
          </tr>
        </thead>
        <tbody>
          ${items.map((item) => `
          <tr>
            <td><strong>${item.nameAr}</strong></td>
            <td>${item.sku}</td>
            <td><strong>${item.quantity}</strong></td>
            <td>${item.unitPrice.toLocaleString("ar-EG")} جنيه</td>
            <td><strong>${item.total.toLocaleString("ar-EG")} جنيه</strong></td>
          </tr>
          `).join("")}
        </tbody>
      </table>

      <!-- Financial Summary -->
      <div class="financial-summary">
        <h3>الملخص المالي</h3>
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
        <p><strong>تاريخ الإصدار:</strong> ${new Date().toLocaleDateString("ar-EG", {
          weekday: "long",
          year: "numeric",
          month: "long",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        })}</p>
        <p><strong>للاستفسار:</strong> يرجى التواصل مع خدمة العملاء</p>
      </div>
      <div class="print-info">
        <p>تم الإنشاء تلقائياً بواسطة نظام Elevator Marketplace</p>
        <p>جميع الحقوق محفوظة © ${new Date().getFullYear()}</p>
      </div>
    </div>
  </div>

  <script>
    // Generate barcode - multiple attempts for reliability
    function generateBarcode() {
      try {
        if (typeof JsBarcode !== 'undefined') {
          JsBarcode("#barcode", "${order.orderNumber}", {
            format: "CODE128",
            width: 2,
            height: 70,
            displayValue: true,
            fontSize: 16,
            margin: 10,
            background: "#ffffff",
            lineColor: "#000000",
            textMargin: 5
          });
          console.log("Barcode generated successfully");
        } else {
          console.error("JsBarcode library not loaded");
          // Show order number as text fallback
          document.getElementById("barcode").innerHTML = '<text style="font-size: 20px; font-weight: bold;">${order.orderNumber}</text>';
        }
      } catch(e) {
        console.error("Barcode generation failed:", e);
        // Fallback: show as text
        document.getElementById("barcode").innerHTML = '<text style="font-size: 20px; font-weight: bold;">${order.orderNumber}</text>';
      }
    }

    // Try multiple times to ensure library is loaded
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function() {
        setTimeout(generateBarcode, 100);
      });
    } else {
      setTimeout(generateBarcode, 100);
    }

    // Also try on window load as backup
    window.addEventListener('load', function() {
      setTimeout(generateBarcode, 200);
    });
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

