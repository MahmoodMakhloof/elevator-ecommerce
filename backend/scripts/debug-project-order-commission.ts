import { PrismaClient } from '@prisma/client';
import { toDecimal } from '../src/common/money.util';

const prisma = new PrismaClient();

async function main() {
  console.log('=== Debugging Project Order Commission ===\n');

  // Get recent project orders with commission records
  const projectOrders = await prisma.projectOrder.findMany({
    where: {
      orderNumber: {
        in: ['PRJ-2026-000002', 'PRJ-2026-000003']
      }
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
      commissionRecords: true,
      project: {
        include: {
          offers: {
            include: {
              items: true,
            }
          }
        }
      }
    },
  });

  for (const order of projectOrders) {
    console.log(`\n${'='.repeat(80)}`);
    console.log(`Project Order: ${order.orderNumber}`);
    console.log(`${'='.repeat(80)}`);
    
    console.log('\n1. ORDER DETAILS:');
    console.log(`   Total: ${order.total} EGP`);
    console.log(`   Commission Amount: ${order.commissionAmount} EGP`);
    console.log(`   Commission Rate: ${order.commissionRate}%`);
    console.log(`   Status: ${order.status}`);
    
    console.log('\n2. ORDER ITEMS:');
    let calculatedSupplierTotal = toDecimal(0);
    for (const item of order.items) {
      const itemTotal = toDecimal(item.unitPrice).times(item.quantity);
      calculatedSupplierTotal = calculatedSupplierTotal.plus(itemTotal);
      console.log(`   - ${item.item?.name || item.item?.nameAr || 'Unknown'}`);
      console.log(`     Quantity: ${item.quantity}`);
      console.log(`     Unit Price: ${item.unitPrice} EGP`);
      console.log(`     Total: ${itemTotal.toFixed(2)} EGP`);
    }
    console.log(`   Calculated Supplier Total: ${calculatedSupplierTotal.toFixed(2)} EGP`);

    console.log('\n3. COMMISSION CALCULATION:');
    const calculatedCommission = toDecimal(order.total).minus(calculatedSupplierTotal);
    const calculatedRate = calculatedSupplierTotal.gt(0)
      ? calculatedCommission.dividedBy(calculatedSupplierTotal).times(100)
      : toDecimal(0);
    console.log(`   Order Total: ${order.total} EGP`);
    console.log(`   Supplier Total: ${calculatedSupplierTotal} EGP`);
    console.log(`   Commission: ${calculatedCommission} EGP`);
    console.log(`   Rate: ${calculatedRate.toFixed(2)}%`);
    
    if (calculatedCommission.abs().lt(0.01)) {
      console.log(`   ⚠️  PROBLEM: Commission is zero! Order items have marked-up prices.`);
    }
    
    console.log('\n4. COMMISSION RECORDS:');
    if (order.commissionRecords.length > 0) {
      for (const record of order.commissionRecords) {
        console.log(`   Record ID: ${record.id}`);
        console.log(`   Supplier Price: ${record.supplierPrice} EGP`);
        console.log(`   Selling Price: ${record.sellingPrice} EGP`);
        console.log(`   Margin: ${record.margin} EGP`);
        console.log(`   Status: ${record.status}`);
      }
    } else {
      console.log(`   No commission records found`);
    }
    
    console.log('\n5. ORIGINAL OFFER:');
    const acceptedOffer = order.project?.offers?.find(o => o.supplierId === order.traderId);
    if (acceptedOffer) {
      console.log(`   Offer Total: ${acceptedOffer.totalPrice} EGP`);
      console.log(`   Supplier Total: ${acceptedOffer.supplierTotalPrice || 'NULL'} EGP`);
      console.log(`   Items:`);
      for (const offerItem of acceptedOffer.items) {
        console.log(`     - Unit Price: ${offerItem.unitPrice} EGP`);
        console.log(`       Supplier Unit Price: ${offerItem.supplierUnitPrice || 'NULL'} EGP`);
        console.log(`       Total: ${offerItem.totalPrice} EGP`);
        console.log(`       Supplier Total: ${offerItem.supplierTotalPrice || 'NULL'} EGP`);
      }
      
      if (!acceptedOffer.supplierTotalPrice) {
        console.log(`   ⚠️  PROBLEM: Offer doesn't have supplier prices stored!`);
        console.log(`   This means the offer was created before the fix.`);
      }
    } else {
      console.log(`   Offer not found or already deleted`);
    }
    
    console.log('\n6. DIAGNOSIS:');
    if (calculatedCommission.abs().lt(0.01)) {
      console.log(`   ❌ Commission is ZERO because:`);
      console.log(`      - Order items store marked-up prices (${calculatedSupplierTotal} EGP)`);
      console.log(`      - Order total is same as item total (${order.total} EGP)`);
      console.log(`      - No difference = no commission`);
      console.log(`   `);
      console.log(`   🔧 FIX NEEDED:`);
      if (!acceptedOffer?.supplierTotalPrice) {
        console.log(`      1. The offer was created BEFORE the fix`);
        console.log(`      2. Need to regenerate offers for this project`);
        console.log(`      3. Or manually calculate commission from platform rate`);
      } else {
        console.log(`      1. The acceptOffer() method is storing wrong prices`);
        console.log(`      2. Should store supplier prices, not marked-up prices`);
        console.log(`      3. Check projects.service.ts acceptOffer() method`);
      }
    } else {
      console.log(`   ✅ Commission calculation looks correct`);
    }
  }
  
  console.log(`\n${'='.repeat(80)}\n`);
}

main()
  .catch((error) => {
    console.error('Error:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
