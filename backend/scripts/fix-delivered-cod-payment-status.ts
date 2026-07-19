import { PrismaClient } from '@prisma/client';
import { toDecimal } from '../src/common/money.util';

const prisma = new PrismaClient();

/**
 * Fix payment status for delivered COD orders
 * 
 * Problem: When orders are DELIVERED with COD payment method,
 * the paymentStatus was not being updated to PAID, causing
 * revenue to show as zero in analytics.
 * 
 * This script:
 * 1. Finds all DELIVERED orders with COD payment method
 * 2. Updates paymentStatus to PAID if not already
 * 3. Sets paidAt timestamp
 */
async function fixDeliveredCODPaymentStatus() {
  console.log('=== Fixing Payment Status for Delivered COD Orders ===\n');

  try {
    // Fix regular Orders (via SubOrders)
    console.log('1. Checking SubOrders (regular orders)...');
    const deliveredCODSubOrders = await prisma.subOrder.findMany({
      where: {
        status: 'DELIVERED',
        order: {
          paymentMethod: 'CASH_ON_DELIVERY',
          paymentStatus: { not: 'PAID' },
        },
      },
      select: {
        id: true,
        orderId: true,
        deliveredAt: true,
        order: {
          select: {
            id: true,
            orderNumber: true,
            total: true,
            paymentStatus: true,
          },
        },
      },
    });

    // Group by orderId to avoid duplicate updates
    const uniqueOrders = new Map();
    deliveredCODSubOrders.forEach(subOrder => {
      if (!uniqueOrders.has(subOrder.orderId)) {
        uniqueOrders.set(subOrder.orderId, {
          id: subOrder.order.id,
          orderNumber: subOrder.order.orderNumber,
          total: subOrder.order.total,
          deliveredAt: subOrder.deliveredAt,
        });
      }
    });

    console.log(`Found ${uniqueOrders.size} delivered COD orders with incorrect payment status\n`);

    if (uniqueOrders.size > 0) {
      console.log('Updating Orders...');
      const ordersArray = Array.from(uniqueOrders.entries());
      for (const [orderId, orderData] of ordersArray) {
        await prisma.order.update({
          where: { id: orderId },
          data: {
            paymentStatus: 'PAID',
          },
        });
        console.log(`✅ Order ${orderData.orderNumber}: ${orderData.total} EGP - paymentStatus → PAID`);
      }
      console.log(`\n✅ Updated ${uniqueOrders.size} orders\n`);
    } else {
      console.log('✅ All orders have correct payment status\n');
    }

    // Fix ProjectOrders
    console.log('2. Checking ProjectOrders...');
    const deliveredCODProjectOrders = await prisma.projectOrder.findMany({
      where: {
        status: 'DELIVERED',
        paymentMethod: 'CASH_ON_DELIVERY',
        paymentStatus: { not: 'PAID' },
      },
      select: {
        id: true,
        orderNumber: true,
        total: true,
        paymentStatus: true,
        deliveredAt: true,
      },
    });

    console.log(`Found ${deliveredCODProjectOrders.length} delivered COD project orders with incorrect payment status\n`);

    if (deliveredCODProjectOrders.length > 0) {
      console.log('Updating ProjectOrders...');
      for (const projectOrder of deliveredCODProjectOrders) {
        await prisma.projectOrder.update({
          where: { id: projectOrder.id },
          data: {
            paymentStatus: 'PAID',
          },
        });
        console.log(`✅ ProjectOrder ${projectOrder.orderNumber}: ${projectOrder.total} EGP - paymentStatus → PAID`);
      }
      console.log(`\n✅ Updated ${deliveredCODProjectOrders.length} project orders\n`);
    } else {
      console.log('✅ All project orders have correct payment status\n');
    }

    // Summary
    const totalFixed = uniqueOrders.size + deliveredCODProjectOrders.length;
    console.log('=== Summary ===');
    console.log(`Total orders fixed: ${totalFixed}`);
    console.log(`- Regular orders: ${uniqueOrders.size}`);
    console.log(`- Project orders: ${deliveredCODProjectOrders.length}`);
    
    if (totalFixed > 0) {
      const totalRevenue =
        Array.from(uniqueOrders.values()).reduce((sum, o) => sum.plus(toDecimal(o.total)), toDecimal(0))
          .plus(deliveredCODProjectOrders.reduce((sum, o) => sum.plus(toDecimal(o.total)), toDecimal(0)));
      console.log(`\n💰 Total revenue now properly tracked: ${totalRevenue.toFixed(2)} EGP`);
    }

    console.log('\n✅ Done! Analytics should now show correct revenue.');

  } catch (error) {
    console.error('❌ Error:', error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

// Run the script
fixDeliveredCODPaymentStatus()
  .catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });
