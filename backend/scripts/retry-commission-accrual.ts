import { PrismaClient } from '@prisma/client';
import { toDecimal } from '../src/common/money.util';

const prisma = new PrismaClient();

async function retryCommissionAccrual() {
  console.log('=== Retrying Commission Accrual for Delivered Project Orders ===\n');

  // Find all delivered project orders without commission
  const deliveredOrders = await prisma.projectOrder.findMany({
    where: {
      status: 'DELIVERED',
      commissionAccrued: false,
    },
    include: {
      items: true,
      trader: true,
    },
  });

  console.log(`Found ${deliveredOrders.length} delivered orders without commission\n`);

  for (const order of deliveredOrders) {
    console.log(`Processing order: ${order.orderNumber} (${order.id})`);
    
    const supplierPrice = order.items.reduce(
      (sum, item) => sum.plus(toDecimal(item.unitPrice).times(item.quantity)),
      toDecimal(0)
    );
    const margin = toDecimal(order.total).minus(supplierPrice);
    
    console.log(`  Total: ${order.total} EGP`);
    console.log(`  Supplier Price: ${supplierPrice} EGP`);
    console.log(`  Expected Margin: ${margin} EGP`);

    try {
      // Manually create commission record
      const result = await prisma.$transaction(async (tx) => {
        // Get current balance
        const previousEntry = await tx.commissionLedgerEntry.findFirst({
          where: { traderId: order.traderId },
          orderBy: { createdAt: 'desc' },
        });
        const balanceBefore = toDecimal(previousEntry?.balanceAfter || 0);

        // Create CommissionRecord
        const commissionRecord = await tx.commissionRecord.create({
          data: {
            projectOrderId: order.id,
            traderId: order.traderId,
            supplierPrice,
            sellingPrice: order.total,
            margin,
            status: 'ACCRUED',
            accruedAt: new Date(),
          },
        });

        const balanceAfter = balanceBefore.plus(margin);

        // Update ProjectOrder
        await tx.projectOrder.update({
          where: { id: order.id },
          data: {
            commissionAccrued: true,
            commissionAmount: margin,
          },
        });

        // Update TraderProfile balance
        await tx.traderProfile.update({
          where: { id: order.traderId },
          data: {
            commissionBalance: { increment: margin },
          },
        });

        // Create Ledger Entry
        await tx.commissionLedgerEntry.create({
          data: {
            traderId: order.traderId,
            entryType: 'ACCRUED',
            amount: margin,
            balanceBefore,
            balanceAfter,
            commissionRecordId: commissionRecord.id,
            description: `Commission accrued for ProjectOrder ${order.orderNumber}`,
          },
        });

        return commissionRecord;
      });

      console.log(`  ✅ Commission accrued successfully!`);
      console.log(`     Commission Record ID: ${result.id}`);
      console.log(`     Margin: ${result.margin} EGP`);
      console.log(`     Status: ${result.status}`);
    } catch (error) {
      console.error(`  ❌ Failed to accrue commission:`, error.message);
    }
    console.log('');
  }

  await prisma.$disconnect();
}

retryCommissionAccrual().catch((error) => {
  console.error('Error:', error);
  process.exit(1);
});
