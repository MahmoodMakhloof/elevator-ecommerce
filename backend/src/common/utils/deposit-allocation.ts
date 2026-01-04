export type DepositAllocatableSubOrder = {
  id: string;
  total: number;
  createdAt?: Date | string | null;
};

const roundToCurrency = (value: number): number => Math.round(value * 100) / 100;

/**
 * Calculate proportional deposit allocation across SubOrders.
 * The last SubOrder absorbs any rounding delta so allocations sum to depositAmount.
 */
export function allocateDepositAcrossSubOrders(
  subOrders: DepositAllocatableSubOrder[],
  orderTotal: number,
  depositAmount: number
): Record<string, number> {
  if (!depositAmount || depositAmount <= 0 || !orderTotal || orderTotal <= 0) {
    return {};
  }

  const sorted = [...subOrders].sort((a, b) => {
    const aTime = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const bTime = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return aTime - bTime;
  });

  if (sorted.length === 0) {
    return {};
  }

  const allocations: Record<string, number> = {};
  let remainingDeposit = roundToCurrency(depositAmount);

  sorted.forEach((subOrder, index) => {
    const isLast = index === sorted.length - 1;
    const proportionalShare = roundToCurrency((subOrder.total / orderTotal) * depositAmount);
    const share = isLast
      ? roundToCurrency(remainingDeposit)
      : Math.max(0, Math.min(proportionalShare, remainingDeposit));

    allocations[subOrder.id] = share;
    remainingDeposit = roundToCurrency(remainingDeposit - share);
  });

  // If rounding leaves a small delta, push it to the last SubOrder for exact matching.
  if (remainingDeposit !== 0 && sorted.length > 0) {
    const lastId = sorted[sorted.length - 1].id;
    allocations[lastId] = roundToCurrency((allocations[lastId] || 0) + remainingDeposit);
  }

  return allocations;
}

export function getSubOrderDepositShare(
  subOrderId: string,
  subOrders: DepositAllocatableSubOrder[],
  orderTotal: number,
  depositAmount: number
): number {
  const allocations = allocateDepositAcrossSubOrders(subOrders, orderTotal, depositAmount);
  return allocations[subOrderId] || 0;
}

