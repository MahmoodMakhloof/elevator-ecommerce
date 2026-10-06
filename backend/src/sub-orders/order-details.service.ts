import { Injectable, Logger, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { SettingsService } from "../settings/settings.service";
import { escapeHtml } from "../common/html.util";
import {
  renderInvoiceShell,
  formatEGP,
  formatInvoiceDate,
} from "../common/invoice-template";
import { toDecimal } from "../common/money.util";
import { orderPaymentLabelAr } from "../common/payment-method-label";
import { computeSupplierView } from "./supplier-view.util";

@Injectable()
export class OrderDetailsService {
  private readonly logger = new Logger(OrderDetailsService.name);

  constructor(
    private prisma: PrismaService,
    private settingsService: SettingsService
  ) {}

  /**
   * Generate the branded (Montra) order-details document for a SubOrder.
   * Shares the marketplace invoice shell so it matches the customer invoice:
   * Montra logo, brand palette, RTL Arabic. Line items carry no unit prices
   * (per requirements) — only the net total is shown.
   */
  async generateOrderDetailsHTML(
    subOrderId: string,
    options: { forTrader?: boolean } = {}
  ): Promise<string> {
    // The supplier's copy never prints the customer-facing total or margin: it
    // shows their own unit prices, what they are owed and what to collect.
    const forTrader = options.forTrader === true;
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
    const company = await this.settingsService.getCompanyInfo();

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
        return parts.join("، ") || "غير متوفر";
      }
      return "غير متوفر";
    };

    const paymentMethodAr = orderPaymentLabelAr(order);
    const supplierView = computeSupplierView({ subOrder, order });

    const items =
      subOrder.subOrderItems?.map((soi) => ({
        name:
          soi.orderItem.item?.nameAr ||
          soi.orderItem.item?.name ||
          "صنف غير معروف",
        sku: soi.orderItem.itemId?.slice(0, 8).toUpperCase() || "—",
        quantity: soi.orderItem.quantity,
        supplierUnitPrice: toDecimal(soi.orderItem.internalSupplierPrice ?? 0).toNumber(),
        supplierSubtotal: toDecimal(soi.orderItem.internalSupplierPrice ?? 0)
          .mul(soi.orderItem.quantity)
          .toNumber(),
        description:
          soi.orderItem.item?.descriptionAr ||
          soi.orderItem.item?.description ||
          "",
      })) || [];

    const itemsRows = items
      .map(
        (item) => `
        <tr>
          <td>${escapeHtml(item.name)}${
          item.description
            ? `<div style="font-size:12px;color:var(--muted);margin-top:2px;">${escapeHtml(
                item.description
              )}</div>`
            : ""
        }</td>
          <td style="font-family:'Courier New',monospace;color:var(--muted);">${escapeHtml(
            item.sku
          )}</td>
          <td class="num">${item.quantity}</td>${
            forTrader
              ? `
          <td class="num">${formatEGP(item.supplierUnitPrice)}</td>
          <td class="num">${formatEGP(item.supplierSubtotal)}</td>`
              : ""
          }
        </tr>`
      )
      .join("");

    const traderCard = trader
      ? `
      <div class="info-card">
        <h3>المورد</h3>
        <div class="row"><span class="k">الشركة</span><span class="v">${escapeHtml(
          trader.companyName || trader.user?.name || "تاجر"
        )}</span></div>
        ${
          trader.phone
            ? `<div class="row"><span class="k">الهاتف</span><span class="v"><span dir="ltr" style="unicode-bidi:isolate;">${escapeHtml(
                trader.phone
              )}</span></span></div>`
            : ""
        }
        ${
          trader.city
            ? `<div class="row"><span class="k">المدينة</span><span class="v">${escapeHtml(
                trader.city
              )}${trader.governorate ? `، ${escapeHtml(trader.governorate)}` : ""}</span></div>`
            : ""
        }
      </div>`
      : "";

    const bodyHtml = `
      <div class="info-grid">
        <div class="info-card">
          <h3>بيانات العميل</h3>
          <div class="row"><span class="k">الاسم</span><span class="v">${escapeHtml(
            customer?.name || "غير متوفر"
          )}</span></div>
          ${
            customer?.phone
              ? `<div class="row"><span class="k">الهاتف</span><span class="v">${escapeHtml(
                  customer.phone
                )}</span></div>`
              : ""
          }
          <div class="row"><span class="k">العنوان</span><span class="v">${escapeHtml(
            formatAddress(order.shippingAddress)
          )}</span></div>
        </div>
        <div class="info-card">
          <h3>حالة الطلب</h3>
          <div class="row"><span class="k">رقم الطلب</span><span class="v">${escapeHtml(
            order.orderNumber
          )}</span></div>
          <div class="row"><span class="k">الحالة</span><span class="v">${escapeHtml(
            this.translateStatus(subOrder.status)
          )}</span></div>
          <div class="row"><span class="k">طريقة الدفع</span><span class="v">${paymentMethodAr}</span></div>
          <div class="row"><span class="k">تاريخ الإصدار</span><span class="v">${formatInvoiceDate(
            new Date()
          )}</span></div>
        </div>
        ${traderCard}
      </div>

      <table>
        <thead>
          <tr>
            <th>تفاصيل المنتج</th>
            <th>كود الصنف</th>
            <th class="num">الكمية</th>${
              forTrader
                ? `
            <th class="num">سعر الوحدة (سعرك)</th>
            <th class="num">الإجمالي (سعرك)</th>`
                : ""
            }
          </tr>
        </thead>
        <tbody>
          ${itemsRows || `<tr><td colspan="${forTrader ? 5 : 3}" style="text-align:center;color:#94a3b8;">لا توجد أصناف</td></tr>`}
        </tbody>
      </table>

      <p style="font-size:12px;color:var(--muted);margin:14px 0 0;">الأسعار شاملة ضريبة القيمة المضافة</p>
      <div class="totals">
        <div class="box">
          ${
            forTrader
              ? `<div class="line"><span>المطلوب تحصيله من العميل</span><span class="v">${formatEGP(
                  supplierView.amountToCollectFromCustomer
                )}</span></div>
          ${
            supplierView.deliveryFee > 0
              ? `<div class="line"><span>منها مصاريف الشحن</span><span class="v">${formatEGP(
                  supplierView.deliveryFee
                )}</span></div>
          `
              : ""
          }<div class="grand"><span>مستحقك</span><span class="v">${formatEGP(
                  supplierView.amountOwedToSupplier
                )}</span></div>`
              : `<div class="grand"><span>المبلغ الإجمالي</span><span class="v">${formatEGP(
                  toDecimal(subOrder.total).toNumber()
                )}</span></div>`
          }
        </div>
      </div>

      ${
        order.notes
          ? `<div class="note"><strong>ملاحظات:</strong> ${escapeHtml(
              order.notes
            )}</div>`
          : ""
      }

      <div style="margin-top:28px;text-align:center;">
        <svg id="barcode" style="height:48px;"></svg>
      </div>
    `;

    const bodyScript = `
      <script src="https://cdn.jsdelivr.net/npm/jsbarcode@3.11.5/dist/JsBarcode.all.min.js" integrity="sha384-tOUygabpHGzWXpKv3qJM5f9tSgU6p5f4ooCayrNDwzm3/3/CDMzgHMLQZiMMGghV" crossorigin="anonymous"></script>
      <script>
        (function(){
          function draw(){ try { if (window.JsBarcode) JsBarcode("#barcode", ${JSON.stringify(
            order.orderNumber
          )}, { format:"CODE128", width:1.5, height:44, displayValue:false, lineColor:"#16213F", margin:0 }); } catch(e){} }
          if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function(){ setTimeout(draw, 60); }); else setTimeout(draw, 60);
        })();
      </script>
    `;

    return renderInvoiceShell({
      documentTitle: "تفاصيل الطلب",
      documentSubtitle: "ORDER DETAILS",
      invoiceNumber: order.orderNumber,
      company,
      bodyHtml,
      bodyScript,
    });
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
