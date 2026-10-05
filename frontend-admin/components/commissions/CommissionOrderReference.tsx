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
          الطلب الفرعي: <bdi dir="ltr">{commissionRecord.subOrderId.slice(0, 8)}...</bdi>
        </p>
        {showFullDetails && commissionRecord.subOrder?.orderId && (
          <p className="text-xs text-muted-foreground">
            الطلب: <bdi dir="ltr">{commissionRecord.subOrder.orderId.slice(0, 8)}...</bdi>
          </p>
        )}
        {!showFullDetails && commissionRecord.orderId && (
          <p className="text-xs text-muted-foreground">
            الطلب: <bdi dir="ltr">{commissionRecord.orderId.slice(0, 8)}...</bdi>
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
          المشروع: <bdi dir="ltr">{commissionRecord.projectOrderId.slice(0, 8)}...</bdi>
        </p>
        {showFullDetails && commissionRecord.projectOrder?.orderNumber && (
          <p className="text-xs text-muted-foreground">
            <bdi dir="ltr">{commissionRecord.projectOrder.orderNumber}</bdi>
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
        الطلب الفرعي: <bdi dir="ltr">{commissionRecord.subOrderId.slice(0, 8)}...</bdi>
        {commissionRecord.subOrder?.orderId && (
          <> ، الطلب: <bdi dir="ltr">{commissionRecord.subOrder.orderId.slice(0, 8)}...</bdi></>
        )}
      </span>
    );
  }

  if (commissionRecord.projectOrderId) {
    return (
      <span>
        المشروع: <bdi dir="ltr">{commissionRecord.projectOrderId.slice(0, 8)}...</bdi>
        {commissionRecord.projectOrder?.orderNumber && (
          <> | <bdi dir="ltr">{commissionRecord.projectOrder.orderNumber}</bdi></>
        )}
      </span>
    );
  }

  return <span>غير متاح</span>;
}
