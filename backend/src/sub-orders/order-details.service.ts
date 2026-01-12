import { Injectable, Logger, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { SettingsService } from "../cms/settings/settings.service";

@Injectable()
export class OrderDetailsService {
  private readonly logger = new Logger(OrderDetailsService.name);

  constructor(
    private prisma: PrismaService,
    private settingsService: SettingsService
  ) {}

  /**
   * Generate professional HTML for order details with complete information
   * Includes customer details, pricing, net amount, and barcode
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

    // Get company information from settings
    const companyInfo = await this.settingsService.getCompanyInfo();

    // Prepare items without pricing (per requirements)
    const items = subOrder.subOrderItems?.map((soi) => ({
      name: soi.orderItem.item?.name || soi.orderItem.item?.nameAr || "Unknown Item",
      nameAr: soi.orderItem.item?.nameAr || soi.orderItem.item?.name || "Unknown Item",
      sku: soi.orderItem.itemId?.slice(0, 8) || "N/A",
      quantity: soi.orderItem.quantity,
      description: soi.orderItem.item?.descriptionAr || soi.orderItem.item?.description || '-',
      // Note: Price fields removed per requirements - no pricing in offer details
    })) || [];

 
// Build header with company logo
const logoHtml = companyInfo.logo 
  ? `<img src="${companyInfo.logo}" alt="${companyInfo.name}" class="logo-img" />`
  : '';

// Helper to format currency
const formatCurrency = (amount) => {
  return new Intl.NumberFormat("ar-EG", {
    style: "currency",
    currency: "EGP",
    minimumFractionDigits: 2
  }).format(amount);
};

const html = `
<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>طلب رقم - ${order.orderNumber}</title>
  <link href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700;800&display=swap" rel="stylesheet">
  <script src="https://cdn.jsdelivr.net/npm/jsbarcode@3.11.5/dist/JsBarcode.all.min.js"></script>
  <style>
    :root {
      --primary: #1e293b; /* Deep Midnight Blue - Formal */
      --secondary: #64748b; /* Slate Gray - Subtle text */
      --border: #e2e8f0;    /* Light Gray - Borders */
      --bg-header: #f8fafc; /* Very light blue-gray for headers */
    }

    * { margin: 0; padding: 0; box-sizing: border-box; }
    
    body {
      font-family: 'Tajawal', sans-serif;
      background: #f1f5f9;
      color: #334155;
      font-size: 13px;
      line-height: 1.5;
      direction: rtl;
      -webkit-print-color-adjust: exact;
    }

    .page {
      background: white;
      width: 210mm;
      min-height: 297mm;
      margin: 20px auto;
      padding: 40px;
      position: relative;
      box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
    }

    /* --- Header --- */
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 40px;
      padding-bottom: 20px;
      border-bottom: 2px solid var(--primary);
    }

    .header-branding {
      flex: 1;
    }

    .logo-img {
      height: 60px;
      object-fit: contain;
      margin-bottom: 10px;
      display: block;
    }

    .company-title {
      font-size: 18px;
      font-weight: 800;
      color: var(--primary);
    }

    .header-details {
      text-align: left;
    }

    .doc-title {
      font-size: 26px;
      font-weight: 800;
      color: var(--primary);
      text-transform: uppercase;
      letter-spacing: 1px;
      margin-bottom: 10px;
    }

    .meta-data {
      display: grid;
      grid-template-columns: auto auto;
      gap: 5px 15px;
      justify-content: end;
      font-size: 12px;
    }

    .meta-label { color: var(--secondary); font-weight: 500; }
    .meta-val { color: var(--primary); font-weight: 700; }

    /* --- Three Column Grid for Info --- */
    .info-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 30px;
      margin-bottom: 40px;
    }

    .info-box h3 {
      font-size: 11px;
      text-transform: uppercase;
      color: var(--secondary);
      letter-spacing: 0.5px;
      border-bottom: 1px solid var(--border);
      padding-bottom: 8px;
      margin-bottom: 12px;
      font-weight: 700;
    }

    .info-content p {
      margin-bottom: 4px;
      font-size: 13px;
    }

    .info-content strong {
      color: var(--primary);
      font-weight: 700;
    }

    .info-sub {
      display: block;
      font-size: 12px;
      color: var(--secondary);
      margin-top: 2px;
    }

    /* --- Table --- */
    .table-wrapper {
      margin-bottom: 30px;
    }

    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 13px;
    }

    thead th {
      background-color: var(--primary);
      color: white;
      text-align: right;
      padding: 12px;
      font-weight: 500;
      font-size: 12px;
    }

    tbody td {
      padding: 12px;
      border-bottom: 1px solid var(--border);
      vertical-align: top;
    }

    tbody tr:last-child td {
      border-bottom: 2px solid var(--primary);
    }

    /* --- Totals & Notes Layout --- */
    .footer-layout {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 40px;
    }

    .notes-section {
      flex: 1;
      margin-left: 40px;
      padding: 15px;
      background-color: #f8fafc;
      border: 1px solid var(--border);
      border-radius: 4px;
    }

    .notes-title {
      font-size: 12px;
      font-weight: 700;
      color: var(--primary);
      margin-bottom: 5px;
    }

    .notes-text {
      font-size: 12px;
      color: var(--secondary);
    }

    .totals-section {
      width: 300px;
    }

    .total-row {
      display: flex;
      justify-content: space-between;
      padding: 8px 0;
      border-bottom: 1px solid var(--border);
    }

    .total-row.final {
      border-bottom: none;
      border-top: 2px solid var(--primary);
      margin-top: 5px;
      padding-top: 10px;
    }

    .total-label { color: var(--secondary); font-size: 13px; }
    .total-value { color: var(--primary); font-weight: 700; font-size: 14px; }
    
    .final .total-label { font-size: 15px; font-weight: 700; color: var(--primary); }
    .final .total-value { font-size: 18px; font-weight: 800; }

    /* --- Footer --- */
    .document-footer {
      position: absolute;
      bottom: 40px;
      left: 40px;
      right: 40px;
      text-align: center;
      border-top: 1px solid var(--border);
      padding-top: 20px;
    }

    #barcode { height: 40px; margin-bottom: 10px; }
    
    .footer-info {
      font-size: 11px;
      color: var(--secondary);
    }

    @media print {
      body { background: none; margin: 0; }
      .page { box-shadow: none; margin: 0; width: 100%; border: none; padding: 20px; }
      thead th { -webkit-print-color-adjust: exact; background-color: var(--primary) !important; }
    }
  </style>
</head>
<body>

  <div class="page">
    
    <header class="header">
      <div class="header-branding">
        ${logoHtml}
        <div class="company-title">${companyInfo.name}</div>
        <div class="info-sub" style="margin-top:5px;">
          ${companyInfo.phone ? `${companyInfo.phone} &bull; ` : ''} ${companyInfo.email || ''}
        </div>
      </div>

      <div class="header-details">
        <div class="doc-title">تفاصيل الطلب</div>
        <div class="meta-data">
          <span class="meta-val">${order.orderNumber}</span> <span class="meta-label">رقم الطلب</span>
          <span class="meta-val">${subOrder.id.slice(0, 8)}</span> <span class="meta-label">الرقم المرجعي</span>
          <span class="meta-val">${new Date().toLocaleDateString("ar-EG")}</span> <span class="meta-label">تاريخ الإصدار</span>
        </div>
      </div>
    </header>

    <div class="info-grid">
      
      <div class="info-box">
        <h3>بيانات العميل</h3>
        <div class="info-content">
          <p><strong>${customer?.name || "غير متوفر"}</strong></p>
          <p class="info-sub">${customer?.phone || ""}</p>
          <p class="info-sub">${customer?.email || ""}</p>
          <p style="margin-top: 8px; font-size: 12px;">
            ${formatAddress(order.shippingAddress)}
          </p>
        </div>
      </div>

      <div class="info-box">
        <h3>حالة الطلب والشحن</h3>
        <div class="info-content">
          <p><span style="color:var(--secondary)">الحالة الحالية:</span></p>
          <p><strong>${this.translateStatus(subOrder.status)}</strong></p>
          
          <div style="margin-top: 10px;">
             <p><span style="color:var(--secondary)">طريقة الدفع:</span></p>
             <p><strong>${order.paymentMethod || "غير محدد"}</strong></p>
          </div>
        </div>
      </div>

      ${trader ? `
      <div class="info-box">
        <h3>معلومات التاجر (المورد)</h3>
        <div class="info-content">
          <p><strong>${trader.companyName || trader.user?.name || "تاجر"}</strong></p>
          ${trader.user?.name && trader.user.name !== trader.companyName ? `<p class="info-sub">${trader.user.name}</p>` : ''}
          <p class="info-sub" style="direction:ltr; text-align:right;">${trader.phone || ''}</p>
          <p class="info-sub">${trader.user?.email || ''}</p>
          ${trader.city ? `<p class="info-sub" style="margin-top:4px;">${trader.city}${trader.governorate ? `، ${trader.governorate}` : ''}</p>` : ''}
        </div>
      </div>
      ` : `
      <div class="info-box">
        <h3>معلومات التاجر</h3>
        <div class="info-content"><p class="info-sub">مباع مباشرة بواسطة ${companyInfo.name}</p></div>
      </div>
      `}

    </div>

    <div class="table-wrapper">
      <table>
        <thead>
          <tr>
            <th style="width: 45%">تفاصيل المنتج</th>
            <th style="width: 25%">كود الصنف (SKU)</th>
            <th style="width: 15%; text-align: center;">الكمية</th>
            <th style="width: 15%;">المواصفات</th> 
          </tr>
        </thead>
        <tbody>
          ${items.map((item) => `
            <tr>
              <td>
                <strong>${item.nameAr}</strong>
              </td>
              <td style="font-family: monospace; color: var(--secondary);">${item.sku}</td>
              <td style="text-align: center; font-weight: bold;">${item.quantity}</td>
              <td style="font-size: 12px; color: var(--secondary);">${item.description || '-'}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>

    <div class="footer-layout">
      
      <div class="notes-section">
        <div class="notes-title">ملاحظات وتعليمات:</div>
        <div class="notes-text">
          ${order.notes ? order.notes : "لا توجد ملاحظات إضافية على هذا الطلب."}
        </div>
      </div>

      <div class="totals-section">
        <div class="total-row final">
          <span class="total-label">المبلغ الإجمالي</span>
          <span class="total-value">${formatCurrency(subOrder.total)}</span>
        </div>
        <div style="font-size: 10px; color: #999; margin-top: 5px; text-align: left;">
          الأسعار شاملة ضريبة القيمة المضافة إن وجدت
        </div>
      </div>

    </div>

    <div class="document-footer">
      <svg id="barcode"></svg>
      <div class="footer-info">
        <p>${companyInfo.address || ''}</p>
        <p>تم إصدار هذا المستند إلكترونياً من خلال نظام ${companyInfo.name}</p>
      </div>
    </div>

  </div>

  <script>
    function generateBarcode() {
      try {
        if (typeof JsBarcode !== 'undefined') {
          JsBarcode("#barcode", "${order.orderNumber}", {
            format: "CODE128",
            width: 1.5,
            height: 35,
            displayValue: false, 
            lineColor: "#334155",
            margin: 0
          });
        }
      } catch(e) { console.error("Barcode error", e); }
    }

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function() { setTimeout(generateBarcode, 100); });
    } else {
      setTimeout(generateBarcode, 100);
    }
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
      PENDING: "في انتظار التعيين",
      CONFIRMED: "مؤكد",
      ASSIGNED: "مُسند",
      ACCEPTED: "مقبول", // DEPRECATED: kept for backward compatibility
      SHIPPED: "تم الشحن",
      DELIVERED: "تم التوصيل",
      DELIVERY_FAILED: "فشل التسليم",
      RE_SCHEDULED: "إعادة جدولة",
      CASH_RECEIVED: "تم استلام النقدية", // DEPRECATED: kept for backward compatibility
      REJECTED: "مرفوض",
      CANCELLED: "ملغي",
    };

    return statusMap[status] || status;
  }
}

