export interface PaymentAnalyticsDto {
  overview: {
    totalPayments: number;
    successfulPayments: number;
    failedPayments: number;
    pendingPayments: number;
    totalRevenue: number;
    successRate: number;
  };
  deposits: {
    totalDepositsRequired: number;
    depositsPaid: number;
    depositsExpired: number;
    depositsPending: number;
    depositConversionRate: number;
    averageDepositAmount: number;
    totalDepositRevenue: number;
  };
  retries: {
    totalRetries: number;
    successfulRetries: number;
    failedRetries: number;
    retrySuccessRate: number;
    averageRetriesPerOrder: number;
    ordersRequiringRetry: number;
  };
  trends: {
    date: string;
    payments: number;
    successfulPayments: number;
    failedPayments: number;
    revenue: number;
  }[];
  paymentMethods: {
    method: string;
    count: number;
    successRate: number;
    totalAmount: number;
  }[];
  recentFailures: {
    id: string;
    orderId: string;
    amount: number;
    errorMessage: string;
    createdAt: Date;
    orderNumber: string;
    customerEmail: string;
  }[];
}
