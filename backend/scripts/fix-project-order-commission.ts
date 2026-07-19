import { PrismaClient } from '@prisma/client';
import { toDecimal } from '../src/common/money.util';

const prisma = new PrismaClient();

async function main() {
  console.log('Fixing commission values for existing project orders...\n');

  // Get all project orders
  const projectOrders = await prisma.projectOrder.findMany({
    include: {
      items: true,
    },
  });

  console.log(`Found ${projectOrders.length} project orders to check\n`);

  let fixed = 0;
  let skipped = 0;

  for (const order of projectOrders) {
    // Calculate supplier total from items
    const supplierTotal = order.items.reduce(
      (sum, item) => sum.plus(toDecimal(item.unitPrice).times(item.quantity)),
      toDecimal(0)
    );

    // Calculate commission
    const commissionAmount = toDecimal(order.total).minus(supplierTotal);
    const commissionRate = supplierTotal.gt(0)
      ? commissionAmount.dividedBy(supplierTotal).times(100)
      : toDecimal(0);

    // Check if needs update
    const needsUpdate =
      order.commissionAmount === null ||
      order.commissionRate === null ||
      toDecimal(order.commissionAmount).minus(commissionAmount).abs().gte(0.01) ||
      toDecimal(order.commissionRate).minus(commissionRate).abs().gte(0.01);

    if (needsUpdate) {
      console.log(`Fixing ProjectOrder ${order.orderNumber}:`);
      console.log(`  Total: ${order.total} EGP`);
      console.log(`  Supplier Total: ${supplierTotal} EGP`);
      console.log(`  Commission: ${commissionAmount} EGP (${commissionRate.toFixed(2)}%)`);

      await prisma.projectOrder.update({
        where: { id: order.id },
        data: {
          commissionAmount,
          commissionRate: commissionRate.toNumber(),
        },
      });

      fixed++;
      console.log(`  ✓ Updated\n`);
    } else {
      skipped++;
    }
  }

  console.log('\n=== Summary ===');
  console.log(`Total project orders: ${projectOrders.length}`);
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
