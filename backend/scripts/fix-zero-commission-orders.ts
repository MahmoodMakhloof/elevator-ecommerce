import { PrismaClient } from '@prisma/client';
import { round2, toDecimal } from '../src/common/money.util';

const prisma = new PrismaClient();

async function main() {
  console.log('=== Fixing Project Orders with Zero Commission ===\n');

  // Get platform commission rate from settings
  const commissionRateSetting = await prisma.systemSetting.findUnique({
    where: { key: 'platform_commission_rate' },
  });
  const platformCommissionRate = commissionRateSetting 
    ? parseFloat(commissionRateSetting.value) 
    : 0.025; // Default 2.5%

  console.log(`Platform commission rate: ${(platformCommissionRate * 100).toFixed(2)}%\n`);

  // Get all project orders with zero or null commission
  const projectOrders = await prisma.projectOrder.findMany({
    where: {
      OR: [
        { commissionAmount: null },
        { commissionAmount: 0 },
        { commissionRate: null },
        { commissionRate: 0 },
      ]
    },
    include: {
      items: {
        include: {
          item: {
            select: {
              name: true,
              nameAr: true,
            }
          }
        }
      },
      trader: {
        select: {
          companyName: true,
        }
      }
    },
  });

  console.log(`Found ${projectOrders.length} project orders with zero/null commission\n`);

  if (projectOrders.length === 0) {
    console.log('✓ No orders to fix!');
    return;
  }

  let fixed = 0;
  let skipped = 0;

  for (const order of projectOrders) {
    console.log(`\nProcessing ${order.orderNumber} (${order.trader?.companyName || 'Unknown trader'})`);
    console.log(`  Current Total: ${order.total} EGP`);
    
    // Calculate supplier total from items (these are currently marked-up prices)
    const currentItemTotal = order.items.reduce(
      (sum, item) => sum.plus(toDecimal(item.unitPrice).times(item.quantity)),
      toDecimal(0)
    );

    console.log(`  Current Item Total: ${currentItemTotal} EGP`);

    // Check if items have marked-up prices (total ≈ item total)
    const hasMarkedUpPrices = toDecimal(order.total).minus(currentItemTotal).abs().lt(1);
    
    if (hasMarkedUpPrices) {
      console.log(`  ⚠️  Items have marked-up prices, need to reverse-calculate supplier prices`);
      
      // Reverse-calculate supplier prices from marked-up prices
      // marked-up price = supplier price × (1 + commission rate)
      // supplier price = marked-up price / (1 + commission rate)
      const supplierTotal = toDecimal(order.total).dividedBy(1 + platformCommissionRate);
      const commissionAmount = toDecimal(order.total).minus(supplierTotal);
      const commissionRate = commissionAmount.dividedBy(supplierTotal).times(100);
      
      console.log(`  Calculated Supplier Total: ${supplierTotal.toFixed(2)} EGP`);
      console.log(`  Calculated Commission: ${commissionAmount.toFixed(2)} EGP (${commissionRate.toFixed(2)}%)`);
      
      // Update project order
      await prisma.projectOrder.update({
        where: { id: order.id },
        data: {
          commissionAmount,
          commissionRate: commissionRate.toNumber(),
        },
      });

      // Update project order items with supplier prices
      for (const item of order.items) {
        const supplierUnitPrice = toDecimal(item.unitPrice).dividedBy(1 + platformCommissionRate);
        const supplierTotalPrice = supplierUnitPrice.times(item.quantity);
        
        await prisma.projectOrderItem.update({
          where: { id: item.id },
          data: {
            unitPrice: supplierUnitPrice,
            totalPrice: supplierTotalPrice,
          },
        });
      }
      
      console.log(`  ✓ Fixed! Commission: ${commissionAmount.toFixed(2)} EGP`);
      fixed++;
    } else {
      // Items already have supplier prices, just calculate commission
      const supplierTotal = currentItemTotal;
      const commissionAmount = toDecimal(order.total).minus(supplierTotal);
      const commissionRate = supplierTotal.gt(0)
        ? commissionAmount.dividedBy(supplierTotal).times(100)
        : toDecimal(0);
      
      console.log(`  Supplier Total: ${supplierTotal.toFixed(2)} EGP`);
      console.log(`  Commission: ${commissionAmount.toFixed(2)} EGP (${commissionRate.toFixed(2)}%)`);
      
      await prisma.projectOrder.update({
        where: { id: order.id },
        data: {
          commissionAmount,
          commissionRate: commissionRate.toNumber(),
        },
      });

      console.log(`  ✓ Fixed! Commission: ${commissionAmount.toFixed(2)} EGP`);
      fixed++;
    }
  }

  console.log('\n=== Summary ===');
  console.log(`Total orders processed: ${projectOrders.length}`);
  console.log(`Fixed: ${fixed}`);
  console.log(`Skipped: ${skipped}`);
  console.log('\n✓ Done!');
  
  console.log('\n⚠️  IMPORTANT: If commission was already accrued for these orders,');
  console.log('you need to re-accrue it with the correct values.');
  console.log('Run: npx ts-node scripts/retry-commission-accrual.ts');
}

main()
  .catch((error) => {
    console.error('Error:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
