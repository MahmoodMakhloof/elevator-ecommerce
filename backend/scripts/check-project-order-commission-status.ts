import { PrismaClient } from '@prisma/client';
import { toDecimal } from '../src/common/money.util';

const prisma = new PrismaClient();

async function main() {
  console.log('=== Project Order Commission Status Check ===\n');

  // Check if migration columns exist
  console.log('1. Checking database schema...');
  try {
    const offers = await prisma.$queryRaw`
      SELECT COLUMN_NAME 
      FROM INFORMATION_SCHEMA.COLUMNS 
      WHERE TABLE_NAME = 'supplier_offers' 
      AND COLUMN_NAME = 'supplierTotalPrice'
    `;
    
    const offerItems = await prisma.$queryRaw`
      SELECT COLUMN_NAME 
      FROM INFORMATION_SCHEMA.COLUMNS 
      WHERE TABLE_NAME = 'supplier_offer_items' 
      AND COLUMN_NAME IN ('supplierUnitPrice', 'supplierTotalPrice')
    `;

    if (Array.isArray(offers) && offers.length > 0) {
      console.log('   ✓ supplier_offers.supplierTotalPrice exists');
    } else {
      console.log('   ✗ supplier_offers.supplierTotalPrice missing - run migration!');
    }

    if (Array.isArray(offerItems) && offerItems.length === 2) {
      console.log('   ✓ supplier_offer_items supplier price columns exist');
    } else {
      console.log('   ✗ supplier_offer_items supplier price columns missing - run migration!');
    }
  } catch (error) {
    console.log('   ✗ Error checking schema:', error.message);
  }

  // Check project orders
  console.log('\n2. Checking project orders...');
  const projectOrders = await prisma.projectOrder.findMany({
    include: {
      items: true,
      trader: {
        select: {
          companyName: true,
        },
      },
    },
  });

  console.log(`   Found ${projectOrders.length} project orders\n`);

  let withCommission = 0;
  let withoutCommission = 0;
  let needsRecalculation = 0;

  if (projectOrders.length === 0) {
    console.log('   No project orders to check.');
  } else {
    for (const order of projectOrders) {
      const supplierTotal = order.items.reduce(
        (sum, item) => sum.plus(toDecimal(item.unitPrice).times(item.quantity)),
        toDecimal(0)
      );
      const expectedCommission = toDecimal(order.total).minus(supplierTotal);
      const expectedRate = supplierTotal.gt(0)
        ? expectedCommission.dividedBy(supplierTotal).times(100)
        : toDecimal(0);

      const hasCommission = order.commissionAmount !== null && order.commissionRate !== null;
      const isCorrect = hasCommission &&
        toDecimal(order.commissionAmount).minus(expectedCommission).abs().lt(0.01) &&
        toDecimal(order.commissionRate).minus(expectedRate).abs().lt(0.01);

      if (hasCommission) {
        withCommission++;
      } else {
        withoutCommission++;
      }

      if (!isCorrect) {
        needsRecalculation++;
      }

      console.log(`   ${order.orderNumber} (${order.trader?.companyName || 'No trader'})`);
      console.log(`     Total: ${order.total.toFixed(2)} EGP`);
      console.log(`     Supplier Total: ${supplierTotal.toFixed(2)} EGP`);
      console.log(`     Expected Commission: ${expectedCommission.toFixed(2)} EGP (${expectedRate.toFixed(2)}%)`);
      
      if (hasCommission) {
        console.log(`     Current Commission: ${order.commissionAmount?.toFixed(2)} EGP (${order.commissionRate?.toFixed(2)}%)`);
        if (isCorrect) {
          console.log(`     Status: ✓ Correct`);
        } else {
          console.log(`     Status: ⚠ Needs recalculation`);
        }
      } else {
        console.log(`     Current Commission: NULL`);
        console.log(`     Status: ✗ Missing`);
      }
      console.log('');
    }

    console.log('\n=== Summary ===');
    console.log(`Total project orders: ${projectOrders.length}`);
    console.log(`With commission: ${withCommission}`);
    console.log(`Without commission: ${withoutCommission}`);
    console.log(`Need recalculation: ${needsRecalculation}`);

    if (withoutCommission > 0 || needsRecalculation > 0) {
      console.log('\n⚠ Action required: Run fix-project-order-commission.ts');
    } else {
      console.log('\n✓ All project orders have correct commission values!');
    }
  }

  // Check offers
  console.log('\n3. Checking offers...');
  const offers = await prisma.supplierOffer.findMany({
    include: {
      items: true,
      project: {
        select: {
          name: true,
        },
      },
    },
    take: 5,
  });

  console.log(`   Found ${offers.length} recent offers\n`);

  let offersWithSupplierPrices = 0;
  let offersWithoutSupplierPrices = 0;

  for (const offer of offers) {
    const hasSupplierPrice = offer.supplierTotalPrice !== null;
    const itemsWithSupplierPrices = offer.items.filter(
      item => item.supplierUnitPrice !== null
    ).length;

    if (hasSupplierPrice) {
      offersWithSupplierPrices++;
    } else {
      offersWithoutSupplierPrices++;
    }

    console.log(`   Offer for "${offer.project.name}"`);
    console.log(`     Total: ${offer.totalPrice.toFixed(2)} EGP`);
    console.log(`     Supplier Total: ${offer.supplierTotalPrice?.toFixed(2) || 'NULL'} EGP`);
    console.log(`     Items with supplier prices: ${itemsWithSupplierPrices}/${offer.items.length}`);
    console.log(`     Status: ${hasSupplierPrice ? '✓ Has supplier prices' : '✗ Missing supplier prices'}`);
    console.log('');
  }

  if (offersWithoutSupplierPrices > 0) {
    console.log('   ⚠ Some offers missing supplier prices - regenerate offers for affected projects');
  }

  console.log('\n=== Recommendations ===');
  
  if (withoutCommission > 0 || needsRecalculation > 0) {
    console.log('1. Run: npx ts-node scripts/fix-project-order-commission.ts');
  }
  
  if (offersWithoutSupplierPrices > 0) {
    console.log('2. Regenerate offers for projects that haven\'t been ordered yet');
  }
  
  if (withCommission === projectOrders.length && offersWithSupplierPrices === offers.length) {
    console.log('✓ Everything looks good! No action needed.');
  }
}

main()
  .catch((error) => {
    console.error('Error:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
