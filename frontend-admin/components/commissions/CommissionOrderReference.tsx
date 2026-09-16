'use client';

interface CommissionOrderReferenceProps {
  commissionRecord: {
    subOrderId?: string | null;
    projectOrderId?: string | null;
    orderId?: string | null;
    subOrder?: {
      orderId?: string | null;
    } | null;
    projectOrder?: {
      orderNumber?: string | null;
    } | null;
  };
  showFullDetails?: boolean;
  className?: string;
}

/**
 * Component to display commission order reference
 * Handles both SubOrder and ProjectOrder commissions
 */
export function CommissionOrderReference({
  commissionRecord,
  showFullDetails = false,
  className = '',
}: CommissionOrderReferenceProps) {
  // SubOrder commission
  if (commissionRecord.subOrderId) {
    return (
      <div className={`space-y-1 ${className}`}>
        <p className="font-medium">
          الطلب الفرعي: {commissionRecord.subOrderId.slice(0, 8)}...
        </p>
        {showFullDetails && commissionRecord.subOrder?.orderId && (
          <p className="text-xs text-muted-foreground">
            الترتيب: {commissionRecord.subOrder.orderId.slice(0, 8)}...
          </p>
        )}
        {!showFullDetails && commissionRecord.orderId && (
          <p className="text-xs text-muted-foreground">
            الترتيب: {commissionRecord.orderId.slice(0, 8)}...
          </p>
        )}
      </div>
    );
  }

  // ProjectOrder commission
  if (commissionRecord.projectOrderId) {
    return (
      <div className={`space-y-1 ${className}`}>
        <p className="font-medium">
          المشروع: {commissionRecord.projectOrderId.slice(0, 8)}...
        </p>
        {showFullDetails && commissionRecord.projectOrder?.orderNumber && (
          <p className="text-xs text-muted-foreground">
            {commissionRecord.projectOrder.orderNumber}
          </p>
        )}
      </div>
    );
  }

  // No order reference
  return (
    <div className={className}>
      <p className="text-muted-foreground">غير متاح</p>
    </div>
  );
}

/**
 * Compact version for inline display
 */
export function CommissionOrderReferenceInline({
  commissionRecord,
}: CommissionOrderReferenceProps) {
  if (commissionRecord.subOrderId) {
    return (
      <span>
        الطلب الفرعي: {commissionRecord.subOrderId.slice(0, 8)}...
        {commissionRecord.subOrder?.orderId && (
          <> ، الطلب: {commissionRecord.subOrder.orderId.slice(0, 8)}...</>
        )}
      </span>
    );
  }

  if (commissionRecord.projectOrderId) {
    return (
      <span>
        المشروع: {commissionRecord.projectOrderId.slice(0, 8)}...
        {commissionRecord.projectOrder?.orderNumber && (
          <> | {commissionRecord.projectOrder.orderNumber}</>
        )}
      </span>
    );
  }

  return <span>غير متاح</span>;
}
