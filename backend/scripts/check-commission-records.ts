import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function checkCommissionRecords() {
  console.log('=== Checking Commission Records ===\n');

  // Check delivered project orders
  const deliveredOrders = await prisma.projectOrder.findMany({
    where: { status: 'DELIVERED' },
    select: {
      id: true,
      orderNumber: true,
      status: true,
      deliveredAt: true,
      commissionAccrued: true,
      commissionAmount: true,
      total: true,
      traderId: true,
      items: {
        select: {
          quantity: true,
          unitPrice: true,
          totalPrice: true,
        },
      },
    },
  });

  console.log(`Found ${deliveredOrders.length} delivered project orders\n`);

  for (const order of deliveredOrders) {
    console.log(`Order: ${order.orderNumber} (${order.id})`);
    console.log(`  Status: ${order.status}`);
    console.log(`  Delivered At: ${order.deliveredAt}`);
    console.log(`  Commission Accrued: ${order.commissionAccrued}`);
    console.log(`  Commission Amount: ${order.commissionAmount}`);
    console.log(`  Total: ${order.total}`);
    
    // Calculate supplier price
    const supplierPrice = order.items.reduce(
      (sum, item) => sum + item.unitPrice * item.quantity,
      0
    );
    console.log(`  Supplier Price (calculated): ${supplierPrice}`);
    console.log(`  Expected Margin: ${order.total - supplierPrice}`);

    // Check if commission record exists
    const commissionRecord = await prisma.commissionRecord.findFirst({
      where: { projectOrderId: order.id },
    });

    if (commissionRecord) {
      console.log(`  ✅ Commission Record EXISTS: ${commissionRecord.id}`);
      console.log(`     - Margin: ${commissionRecord.margin}`);
      console.log(`     - Status: ${commissionRecord.status}`);
    } else {
      console.log(`  ❌ Commission Record MISSING`);
    }

    // Check ledger entries
    const ledgerEntries = await prisma.commissionLedgerEntry.findMany({
      where: { 
        traderId: order.traderId,
        commissionRecord: {
          projectOrderId: order.id,
        },
      },
    });

    console.log(`  Ledger Entries: ${ledgerEntries.length}`);
    console.log('');
  }

  // Check all commission records
  const allCommissionRecords = await prisma.commissionRecord.findMany({
    where: { projectOrderId: { not: null } },
    select: {
      id: true,
      projectOrderId: true,
      margin: true,
      status: true,
      accruedAt: true,
    },
  });

  console.log(`\nTotal Commission Records for Project Orders: ${allCommissionRecords.length}`);

  await prisma.$disconnect();
}

checkCommissionRecords().catch((error) => {
  console.error('Error:', error);
  process.exit(1);
});
