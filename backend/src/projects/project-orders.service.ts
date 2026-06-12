import { SAFE_USER_SELECT } from "../common/safe-user.select";
import { Injectable, BadRequestException, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { OrderStatus } from '@prisma/client';
import { CommissionService } from '../commissions/commission.service';
import { DeliveryNotesService } from '../delivery-notes/delivery-notes.service';
import { SettingsService } from '../settings/settings.service';

/**
 * Valid status transitions for ProjectOrders
 * Maps current status to array of allowed next statuses
 * 
 * State Machine:
 * PENDING → CONFIRMED → SHIPPED → DELIVERED (terminal)
 *        ↓          ↓         ↓
 *        └──────────┴─────────┴→ CANCELLED (terminal)
 * 
 * Note: PROCESSING status exists in schema but is not used in this flow
 * Traders can confirm orders (PENDING → CONFIRMED) to accept them
 */
const VALID_STATUS_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['SHIPPED', 'CANCELLED'],
  PROCESSING: ['SHIPPED', 'CANCELLED'], // Legacy support
  SHIPPED: ['DELIVERED', 'CANCELLED'],
  DELIVERED: [], // Terminal state - no transitions allowed
  CANCELLED: [], // Terminal state - no transitions allowed
};

@Injectable()
export class ProjectOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly commissionService: CommissionService,
    private readonly deliveryNotesService: DeliveryNotesService,
    private readonly settingsService: SettingsService,
  ) {}

  /**
   * Get project order details with authorization check
   * 
   * @param projectOrderId - Project order ID
   * @param traderId - Trader ID for authorization
   * @returns Project order with full details
   * @throws NotFoundException if project order not found
   * @throws ForbiddenException if trader is not authorized
   */
  async getProjectOrderDetails(projectOrderId: string, traderId: string) {
    const projectOrder = await this.prisma.projectOrder.findUnique({
      where: { id: projectOrderId },
      include: {
        items: {
          include: {
            item: true,
          },
        },
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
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
        project: {
          select: {
            id: true,
            name: true,
            description: true,
          },
        },
        commissionRecords: {
          select: {
            id: true,
            margin: true,
            status: true,
            accruedAt: true,
          },
          orderBy: {
            createdAt: 'desc',
          },
          take: 1,
        },
        deliveryNote: {
          select: {
            id: true,
            deliveryNoteNumber: true,
            status: true,
            deliveredAt: true,
          },
        },
      },
    });

    if (!projectOrder) {
      throw new NotFoundException(`Project order ${projectOrderId} not found`);
    }

    // Authorization check: trader can only access their own orders
    if (projectOrder.traderId !== traderId) {
      throw new ForbiddenException('You are not authorized to access this project order');
    }

    // Ensure backward compatibility by providing default values for new fields
    return this.normalizeProjectOrderResponse(projectOrder);
  }

  /**
   * Normalize project order response to ensure backward compatibility
   * Provides default values for nullable fields added in status management feature
   * 
   * This method ensures that:
   * - All new status tracking fields (shippedAt, deliveredAt, etc.) default to null
   * - Commission fields have appropriate defaults (false for boolean, null for numbers)
   * - Related records (commissionRecord, deliveryNote) are explicitly null if not present
   * - Existing ProjectOrders without these fields can be queried without errors
   * 
   * @param projectOrder - Raw project order from database
   * @returns Normalized project order with default values for all new fields
   * @private
   */
  private normalizeProjectOrderResponse(projectOrder: any) {
    // Calculate commission info for display
    const supplierTotal = projectOrder.items?.reduce(
      (sum, item) => sum + item.unitPrice * item.quantity,
      0
    ) || 0;
    
    const commissionAmount = projectOrder.commissionAmount ?? (projectOrder.total - supplierTotal);
    const commissionRate = projectOrder.commissionRate ?? 
      (supplierTotal > 0 ? ((projectOrder.total - supplierTotal) / supplierTotal) * 100 : 0);

    return {
      ...projectOrder,
      // Status tracking fields - provide null as default (already nullable in schema)
      shippedAt: projectOrder.shippedAt ?? null,
      deliveredAt: projectOrder.deliveredAt ?? null,
      deliveryFailedAt: projectOrder.deliveryFailedAt ?? null,
      deliveryFailureReason: projectOrder.deliveryFailureReason ?? null,
      cancellationReason: projectOrder.cancellationReason ?? null,
      
      // Commission fields - provide defaults and calculated values
      commissionRate: commissionRate,
      commissionAmount: commissionAmount,
      commissionAccrued: projectOrder.commissionAccrued ?? false,
      
      // Ensure related records are null if not present
      // Get the most recent commission record if multiple exist
      commissionRecord: projectOrder.commissionRecords?.[0] ?? null,
      deliveryNote: projectOrder.deliveryNote ?? null,
    };
  }

  /**
   * Validate if a status transition is allowed
   * 
   * @param currentStatus - Current order status
   * @param newStatus - Target status to transition to
   * @returns true if transition is valid, false otherwise
   * 
   * @example
   * validateStatusTransition('CONFIRMED', 'SHIPPED') // returns true
   * validateStatusTransition('DELIVERED', 'SHIPPED') // returns false
   */
  validateStatusTransition(
    currentStatus: OrderStatus,
    newStatus: OrderStatus,
  ): boolean {
    // Get allowed transitions for current status
    const allowedTransitions = VALID_STATUS_TRANSITIONS[currentStatus] || [];
    
    // Check if new status is in the allowed list
    return allowedTransitions.includes(newStatus);
  }

  /**
   * Check if a status is a terminal state (no further transitions allowed)
   * 
   * @param status - Status to check
   * @returns true if status is terminal (DELIVERED or CANCELLED)
   */
  isTerminalState(status: OrderStatus): boolean {
    return status === 'DELIVERED' || status === 'CANCELLED';
  }

  /**
   * Get allowed next statuses for a given current status
   * 
   * @param currentStatus - Current order status
   * @returns Array of allowed next statuses
   */
  getAllowedNextStatuses(currentStatus: OrderStatus): OrderStatus[] {
    return VALID_STATUS_TRANSITIONS[currentStatus] || [];
  }

  /**
   * Validate status transition and throw exception if invalid
   * 
   * @param currentStatus - Current order status
   * @param newStatus - Target status to transition to
   * @throws BadRequestException if transition is invalid
   */
  private validateStatusTransitionOrThrow(
    currentStatus: OrderStatus,
    newStatus: OrderStatus,
  ): void {
    if (!this.validateStatusTransition(currentStatus, newStatus)) {
      const allowedStatuses = this.getAllowedNextStatuses(currentStatus);
      
      if (this.isTerminalState(currentStatus)) {
        throw new BadRequestException(
          `Cannot change status from ${currentStatus}. This is a terminal state and cannot be modified.`
        );
      }
      
      throw new BadRequestException(
        `Invalid status transition from ${currentStatus} to ${newStatus}. ` +
        `Allowed transitions: ${allowedStatuses.length > 0 ? allowedStatuses.join(', ') : 'none'}`
      );
    }
  }

  /**
   * Update project order status with validation and side effects
   * 
   * @param projectOrderId - Project order ID
   * @param newStatus - Target status
   * @param traderId - Trader ID for authorization
   * @returns Updated project order
   * @throws NotFoundException if project order not found
   * @throws ForbiddenException if trader is not authorized
   * @throws BadRequestException if status transition is invalid
   * 
   * Side effects:
   * - SHIPPED: Creates delivery note, sets shippedAt timestamp
   * - DELIVERED: Sets deliveredAt timestamp, triggers commission accrual
   * - CANCELLED: Sets cancellationReason (if provided)
   */
  async updateStatus(
    projectOrderId: string,
    newStatus: OrderStatus,
    traderId: string,
    cancellationReason?: string,
  ) {
    // 1. Get project order with authorization check
    const projectOrder = await this.prisma.projectOrder.findUnique({
      where: { id: projectOrderId },
      include: {
        items: {
          include: {
            item: true,
          },
        },
        user: { select: SAFE_USER_SELECT },
        trader: true,
      },
    });

    if (!projectOrder) {
      throw new NotFoundException(`Project order ${projectOrderId} not found`);
    }

    // 2. Authorization check
    if (projectOrder.traderId !== traderId) {
      throw new ForbiddenException(
        'You are not authorized to update this project order'
      );
    }

    // 3. Validate status transition
    this.validateStatusTransitionOrThrow(projectOrder.status, newStatus);

    // 4. Prepare update data based on new status
    const updateData: any = {
      status: newStatus,
    };

    // Set appropriate timestamp based on status
    if (newStatus === OrderStatus.SHIPPED) {
      updateData.shippedAt = new Date();
    } else if (newStatus === OrderStatus.DELIVERED) {
      updateData.deliveredAt = new Date();
    } else if (newStatus === OrderStatus.CANCELLED) {
      updateData.cancellationReason = cancellationReason || 'Cancelled by trader';
    }

    // 5. Update project order in database
    const updatedOrder = await this.prisma.projectOrder.update({
      where: { id: projectOrderId },
      data: updateData,
      include: {
        items: {
          include: {
            item: true,
          },
        },
        user: { select: SAFE_USER_SELECT },
        trader: true,
        deliveryNote: true,
        commissionRecords: true,
      },
    });

    // 6. Handle side effects based on status
    if (newStatus === OrderStatus.SHIPPED) {
      // Create delivery note when order is shipped
      await this.createDeliveryNoteForProjectOrder(projectOrderId, traderId);
    } else if (newStatus === OrderStatus.DELIVERED) {
      // Trigger commission accrual when order is delivered
      await this.triggerCommissionAccrual(projectOrderId);
    }

    // Return normalized response for backward compatibility
    return this.normalizeProjectOrderResponse(updatedOrder);
  }

  /**
   * Report delivery failure for a shipped project order
   * 
   * @param projectOrderId - Project order ID
   * @param reason - Failure reason code
   * @param notes - Additional notes
   * @param traderId - Trader ID for authorization
   * @returns Updated project order
   * @throws NotFoundException if project order not found
   * @throws ForbiddenException if trader is not authorized
   * @throws BadRequestException if order is not in SHIPPED status
   */
  async reportDeliveryFailure(
    projectOrderId: string,
    reason: string,
    notes: string | undefined,
    traderId: string,
  ) {
    // 1. Get project order with authorization check
    const projectOrder = await this.prisma.projectOrder.findUnique({
      where: { id: projectOrderId },
    });

    if (!projectOrder) {
      throw new NotFoundException(`Project order ${projectOrderId} not found`);
    }

    // 2. Authorization check
    if (projectOrder.traderId !== traderId) {
      throw new ForbiddenException(
        'You are not authorized to update this project order'
      );
    }

    // 3. Validate current status is SHIPPED
    if (projectOrder.status !== OrderStatus.SHIPPED) {
      throw new BadRequestException(
        `Cannot report delivery failure for project order with status ${projectOrder.status}. Must be SHIPPED.`
      );
    }

    // 4. Update project order with delivery failure information
    const updatedOrder = await this.prisma.projectOrder.update({
      where: { id: projectOrderId },
      data: {
        status: OrderStatus.CANCELLED, // Using CANCELLED as DELIVERY_FAILED doesn't exist in schema
        deliveryFailedAt: new Date(),
        deliveryFailureReason: {
          reason,
          notes: notes || '',
          reportedAt: new Date().toISOString(),
        },
      },
      include: {
        items: {
          include: {
            item: true,
          },
        },
        user: { select: SAFE_USER_SELECT },
        trader: true,
        deliveryNote: true,
        commissionRecords: true,
      },
    });

    // Return normalized response for backward compatibility
    return this.normalizeProjectOrderResponse(updatedOrder);
  }

  /**
   * Cancel a project order
   * 
   * @param projectOrderId - Project order ID
   * @param reason - Cancellation reason
   * @param traderId - Trader ID for authorization
   * @returns Updated project order
   */
  async cancelProjectOrder(
    projectOrderId: string,
    reason: string,
    traderId: string,
  ) {
    return this.updateStatus(
      projectOrderId,
      OrderStatus.CANCELLED,
      traderId,
      reason,
    );
  }

  /**
   * Create delivery note for project order when shipped
   * Delegates to DeliveryNotesService for consistent delivery note creation
   * 
   * @param projectOrderId - Project order ID
   * @param traderId - Trader ID
   * @private
   */
  private async createDeliveryNoteForProjectOrder(
    projectOrderId: string,
    traderId: string,
  ) {
    return this.deliveryNotesService.createDeliveryNote(
      { projectOrderId, traderId },
      undefined // no notes
    );
  }

  /**
   * Trigger commission accrual after delivery
   * This is called asynchronously and errors are logged but don't block status update
   * 
   * @param projectOrderId - Project order ID
   * @private
   */
  private async triggerCommissionAccrual(projectOrderId: string): Promise<void> {
    try {
      // Get project order to check payment method
      const projectOrder = await this.prisma.projectOrder.findUnique({
        where: { id: projectOrderId },
        select: { id: true, paymentMethod: true, paymentStatus: true },
      });

      // Accrue commission
      await this.commissionService.accrueProjectOrderCommission(projectOrderId);

      // Update paymentStatus to PAID for COD orders when delivered
      // This ensures revenue is counted in analytics
      if (projectOrder?.paymentMethod === 'CASH_ON_DELIVERY' && projectOrder.paymentStatus !== 'PAID') {
        await this.prisma.projectOrder.update({
          where: { id: projectOrderId },
          data: {
            paymentStatus: 'PAID',
          },
        });
        console.log(`ProjectOrder ${projectOrderId} paymentStatus updated to PAID (COD delivered)`);
      }
    } catch (error) {
      // Log error but don't throw - commission can be retried manually
      console.error(`Failed to accrue commission for ProjectOrder ${projectOrderId}:`, error);
    }
  }

  /**
   * Generate invoice HTML for project order
   * Includes: order number, customer info, trader info, item list with prices, totals, status
   * Reuses SubOrder invoice template structure
   * 
   * @param projectOrderId - Project order ID
   * @param traderId - Trader ID for authorization
   * @returns HTML string
   */
  async generateInvoiceHTML(projectOrderId: string, traderId: string): Promise<string> {
    // Get project order with full details
    const projectOrder = await this.prisma.projectOrder.findUnique({
      where: { id: projectOrderId },
      include: {
        items: {
          include: {
            item: true,
          },
        },
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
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
        project: true,
      },
    });

    if (!projectOrder) {
      throw new NotFoundException(`Project order ${projectOrderId} not found`);
    }

    // Authorization check
    if (projectOrder.traderId !== traderId) {
      throw new ForbiddenException('You are not authorized to view this project order');
    }

    // Get company information from settings
    const companyInfo = await this.settingsService.getCompanyInfo();

    // Format address helper
    const formatAddress = (address: any): string => {
      if (!address) return 'غير متوفر';
      if (typeof address === 'string') return address;
      if (typeof address === 'object') {
        const parts = [
          address.street,
          address.city,
          address.governorate,
          address.postalCode,
        ].filter(Boolean);
        return parts.join(', ') || 'غير متوفر';
      }
      return 'غير متوفر';
    };

    const shippingAddress = projectOrder.shippingAddress;
    const customer = projectOrder.user;
    const trader = projectOrder.trader;

    // Calculate totals
    const supplierTotal = projectOrder.items.reduce(
      (sum, item) => sum + item.unitPrice * item.quantity,
      0
    );
    const sellingTotal = projectOrder.total;
    const commission = projectOrder.commissionAmount ?? (sellingTotal - supplierTotal);
    const shippingCost = projectOrder.shippingCost ?? 0;
    const tax = projectOrder.tax ?? 0;

    // Prepare items with pricing
    const items = projectOrder.items.map((item) => ({
      name: item.item?.name || item.item?.nameAr || 'Unknown Item',
      nameAr: item.item?.nameAr || item.item?.name || 'Unknown Item',
      sku: item.itemId?.slice(0, 8) || 'N/A',
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      totalPrice: item.totalPrice,
      description: item.item?.descriptionAr || item.item?.description || '-',
    }));

    // Status text in Arabic
    const statusMap = {
      PENDING: 'قيد الانتظار',
      CONFIRMED: 'مؤكد',
      PROCESSING: 'قيد المعالجة',
      SHIPPED: 'تم الشحن',
      DELIVERED: 'تم التسليم',
      CANCELLED: 'ملغي',
    };
    const statusText = statusMap[projectOrder.status] || projectOrder.status;

    // Build header with company logo
    const logoHtml = companyInfo.logo 
      ? `<img src="${companyInfo.logo}" alt="${companyInfo.name}" class="logo-img" />`
      : '';

    // Helper to format currency
    const formatCurrency = (amount: number) => {
      return new Intl.NumberFormat('ar-EG', {
        style: 'currency',
        currency: 'EGP',
        minimumFractionDigits: 2
      }).format(amount);
    };

    const html = `
<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>فاتورة طلب مشروع - ${projectOrder.orderNumber}</title>
  <link href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700;800&display=swap" rel="stylesheet">
  <script src="https://cdn.jsdelivr.net/npm/jsbarcode@3.11.5/dist/JsBarcode.all.min.js"></script>
  <style>
    :root {
      --primary: #1e293b;
      --secondary: #64748b;
      --border: #e2e8f0;
      --bg-header: #f8fafc;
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

    .status-badge {
      display: inline-block;
      padding: 4px 10px;
      border-radius: 4px;
      font-size: 11px;
      font-weight: 700;
      background: #e0f2fe;
      color: #0369a1;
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
      width: 350px;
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
        <div class="doc-title">فاتورة طلب مشروع</div>
        <div class="meta-data">
          <span class="meta-val">${projectOrder.orderNumber}</span> <span class="meta-label">رقم الطلب</span>
          <span class="meta-val">${projectOrder.id.slice(0, 8)}</span> <span class="meta-label">الرقم المرجعي</span>
          <span class="meta-val">${new Date(projectOrder.createdAt).toLocaleDateString('ar-EG')}</span> <span class="meta-label">تاريخ الإصدار</span>
          ${projectOrder.project?.name ? `<span class="meta-val">${projectOrder.project.name}</span> <span class="meta-label">اسم المشروع</span>` : ''}
        </div>
      </div>
    </header>

    <div class="info-grid">
      
      <div class="info-box">
        <h3>بيانات العميل</h3>
        <div class="info-content">
          <p><strong>${customer?.name || 'غير متوفر'}</strong></p>
          <p class="info-sub">${customer?.phone || ''}</p>
          <p class="info-sub">${customer?.email || ''}</p>
          <p style="margin-top: 8px; font-size: 12px;">
            ${formatAddress(shippingAddress)}
          </p>
        </div>
      </div>

      <div class="info-box">
        <h3>حالة الطلب والدفع</h3>
        <div class="info-content">
          <p><span style="color:var(--secondary)">الحالة الحالية:</span></p>
          <p><span class="status-badge">${statusText}</span></p>
          
          <div style="margin-top: 10px;">
             <p><span style="color:var(--secondary)">طريقة الدفع:</span></p>
             <p><strong>${projectOrder.paymentMethod || 'غير محدد'}</strong></p>
          </div>
        </div>
      </div>

      ${trader ? `
      <div class="info-box">
        <h3>معلومات التاجر (المورد)</h3>
        <div class="info-content">
          <p><strong>${trader.companyName || trader.user?.name || 'تاجر'}</strong></p>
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
            <th style="width: 40%">تفاصيل المنتج</th>
            <th style="width: 20%">كود الصنف (SKU)</th>
            <th style="width: 10%; text-align: center;">الكمية</th>
            <th style="width: 15%; text-align: center;">سعر الوحدة</th>
            <th style="width: 15%; text-align: center;">الإجمالي</th>
          </tr>
        </thead>
        <tbody>
          ${items.map((item) => `
            <tr>
              <td>
                <strong>${item.nameAr}</strong>
                ${item.description !== '-' ? `<br><span style="font-size: 11px; color: var(--secondary);">${item.description}</span>` : ''}
              </td>
              <td style="font-family: monospace; color: var(--secondary);">${item.sku}</td>
              <td style="text-align: center; font-weight: bold;">${item.quantity}</td>
              <td style="text-align: center;">${formatCurrency(item.unitPrice)}</td>
              <td style="text-align: center; font-weight: bold;">${formatCurrency(item.totalPrice)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>

    <div class="footer-layout">
      
      <div class="notes-section">
        <div class="notes-title">ملاحظات وتعليمات:</div>
        <div class="notes-text">
          ${projectOrder.notes ? projectOrder.notes : 'لا توجد ملاحظات إضافية على هذا الطلب.'}
        </div>
      </div>

      <div class="totals-section">
        <div class="total-row">
          <span class="total-label">المجموع الفرعي (سعر المورد)</span>
          <span class="total-value">${formatCurrency(supplierTotal)}</span>
        </div>
        ${shippingCost > 0 ? `
        <div class="total-row">
          <span class="total-label">تكلفة الشحن</span>
          <span class="total-value">${formatCurrency(shippingCost)}</span>
        </div>
        ` : ''}
        ${tax > 0 ? `
        <div class="total-row">
          <span class="total-label">الضريبة</span>
          <span class="total-value">${formatCurrency(tax)}</span>
        </div>
        ` : ''}
        ${projectOrder.status === 'DELIVERED' && commission > 0 ? `
        <div class="total-row">
          <span class="total-label">عمولة المنصة</span>
          <span class="total-value">${formatCurrency(commission)}</span>
        </div>
        ` : ''}
        <div class="total-row final">
          <span class="total-label">المبلغ الإجمالي</span>
          <span class="total-value">${formatCurrency(sellingTotal)}</span>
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
          JsBarcode("#barcode", "${projectOrder.orderNumber}", {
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
}
