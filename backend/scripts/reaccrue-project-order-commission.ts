import { PrismaClient } from '@prisma/client';
import { toDecimal } from '../src/common/money.util';

const prisma = new PrismaClient();

async function main() {
  console.log('=== Re-accruing Commission for Delivered Project Orders ===\n');

  // Find delivered project orders with zero commission in records
  const deliveredOrders = await prisma.projectOrder.findMany({
    where: {
      status: 'DELIVERED',
      commissionAccrued: true,
    },
    include: {
      items: true,
      trader: {
        select: {
          id: true,
          companyName: true,
        }
      },
      commissionRecords: true,
    },
  });

  console.log(`Found ${deliveredOrders.length} delivered project orders with commission accrued\n`);

  let fixed = 0;
  let skipped = 0;

  for (const order of deliveredOrders) {
    const existingRecord = order.commissionRecords[0];
    
    if (!existingRecord) {
      console.log(`\n⚠️  ${order.orderNumber}: No commission record found, skipping`);
      skipped++;
      continue;
    }

    // Check if commission record has zero margin
    if (toDecimal(existingRecord.margin).eq(0)) {
      console.log(`\n${order.orderNumber} (${order.trader?.companyName || 'Unknown'})`);
      console.log(`  Current commission record margin: ${existingRecord.margin} EGP`);
      
      // Calculate correct values
      const supplierPrice = order.items.reduce(
        (sum, item) => sum.plus(toDecimal(item.unitPrice).times(item.quantity)),
        toDecimal(0)
      );
      const sellingPrice = toDecimal(order.total);
      const margin = sellingPrice.minus(supplierPrice);
      
      console.log(`  Correct values:`);
      console.log(`    Supplier Price: ${supplierPrice.toFixed(2)} EGP`);
      console.log(`    Selling Price: ${sellingPrice.toFixed(2)} EGP`);
      console.log(`    Margin: ${margin.toFixed(2)} EGP`);
      
      if (margin.abs().lt(0.01)) {
        console.log(`  ⚠️  Margin is still zero! Order needs to be fixed first.`);
        console.log(`  Run: npx ts-node scripts/fix-zero-commission-orders.ts`);
        skipped++;
        continue;
      }
      
      // Get current trader balance
      const previousEntry = await prisma.commissionLedgerEntry.findFirst({
        where: { traderId: order.traderId },
        orderBy: { createdAt: 'desc' },
      });
      
      const currentBalance = toDecimal(previousEntry?.balanceAfter || 0);
      const oldMargin = toDecimal(existingRecord.margin);
      const marginDifference = margin.minus(oldMargin);
      
      console.log(`  Trader balance adjustment: ${marginDifference.toFixed(2)} EGP`);
      
      // Update in transaction
      await prisma.$transaction(async (tx) => {
        // Update commission record
        await tx.commissionRecord.update({
          where: { id: existingRecord.id },
          data: {
            supplierPrice,
            sellingPrice,
            margin,
          },
        });
        
        // Update trader balance
        await tx.traderProfile.update({
          where: { id: order.traderId },
          data: {
            commissionBalance: {
              increment: marginDifference,
            },
          },
        });
        
        // Create adjustment ledger entry
        await tx.commissionLedgerEntry.create({
          data: {
            traderId: order.traderId,
            entryType: 'ACCRUED',
            amount: marginDifference,
            balanceBefore: currentBalance,
            balanceAfter: currentBalance.plus(marginDifference),
            commissionRecordId: existingRecord.id,
            description: `Commission adjustment for ProjectOrder ${order.orderNumber} (was ${oldMargin.toFixed(2)}, now ${margin.toFixed(2)})`,
          },
        });
      });
      
      console.log(`  ✓ Fixed! New margin: ${margin.toFixed(2)} EGP`);
      fixed++;
    } else {
      console.log(`${order.orderNumber}: Already has correct commission (${existingRecord.margin.toFixed(2)} EGP)`);
      skipped++;
    }
  }

  console.log('\n=== Summary ===');
  console.log(`Total delivered orders: ${deliveredOrders.length}`);
  console.log(`Fixed: ${fixed}`);
  console.log(`Already correct: ${skipped}`);
  console.log('\n✓ Done!');
}

main()
  .catch((error) => {
    console.error('Error:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
