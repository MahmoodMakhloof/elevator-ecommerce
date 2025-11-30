import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

interface SupplierScore {
  supplierId: string;
  listingId: string;
  minPrice: number;
  score: number;
}

/**
 * Backfill script: Create OrderAssignment records for existing PENDING orders
 * that don't have assignments yet, using the same supplier selection logic.
 */
async function backfillOrderAssignments() {
  console.log("🔄 Starting order assignment backfill...\n");

  // Get timeout setting
  const timeoutSetting = await prisma.systemSetting.findUnique({
    where: { key: "supplier_accept_timeout_minutes" },
  });
  const timeoutMinutes = timeoutSetting
    ? parseInt(timeoutSetting.value, 10)
    : 30;

  // Find all PENDING orders
  const pendingOrders = await prisma.order.findMany({
    where: {
      status: "PENDING",
    },
    include: {
      orderItems: {
        where: {
          itemId: { not: null },
        },
      },
    },
  });

  console.log(`📦 Found ${pendingOrders.length} pending orders\n`);

  let processedOrders = 0;
  let createdAssignments = 0;
  let skippedItems = 0;

  for (const order of pendingOrders) {
    console.log(`\n📋 Processing Order ${order.orderNumber} (${order.id})`);

    for (const item of order.orderItems) {
      if (!item.itemId) {
        console.log(`  ⚠️  Skipping item without itemId`);
        skippedItems++;
        continue;
      }

      // Check if assignment already exists
      const existingAssignment = await prisma.orderAssignment.findFirst({
        where: {
          orderId: order.id,
          itemId: item.itemId,
        },
      });

      if (existingAssignment) {
        console.log(
          `  ℹ️  Item ${item.itemId} already has assignment (${existingAssignment.status})`
        );
        continue;
      }

      // Find best supplier for this item
      const listings = await prisma.supplierListing.findMany({
        where: {
          itemId: item.itemId,
          status: "ACTIVE",
        },
      });

      if (!listings || listings.length === 0) {
        console.log(`  ❌ No available suppliers for item ${item.itemId}`);
        skippedItems++;
        continue;
      }

      // Simple scoring: prefer lowest price with enough stock
      const viable = listings.filter(
        (l) => (l.stock || 0) >= (item.quantity || 1)
      );

      if (viable.length === 0) {
        console.log(
          `  ❌ No suppliers with sufficient stock for item ${item.itemId}`
        );
        skippedItems++;
        continue;
      }

      // Score by price and supplier score
      const scored: SupplierScore[] = viable.map((l) => ({
        supplierId: l.supplierId,
        listingId: l.id,
        minPrice: l.minPrice,
        score: l.supplierScore || 0,
      }));

      // Sort by score desc, then price asc
      scored.sort((a, b) => b.score - a.score || a.minPrice - b.minPrice);

      const best = scored[0];
      const timeoutAt = new Date();
      timeoutAt.setMinutes(timeoutAt.getMinutes() + timeoutMinutes);

      // Create assignment
      await prisma.orderAssignment.create({
        data: {
          orderId: order.id,
          itemId: item.itemId,
          supplierId: best.supplierId,
          supplierScore: best.score,
          attemptOrder: 1,
          status: "PENDING",
          timeoutAt,
        },
      });

      // Reserve stock
      await prisma.supplierListing.updateMany({
        where: {
          itemId: item.itemId,
          supplierId: best.supplierId,
        },
        data: {
          reservedStock: { increment: item.quantity || 1 },
        },
      });

      console.log(
        `  ✅ Created assignment for item ${item.itemId} → supplier ${best.supplierId}`
      );
      createdAssignments++;
    }

    processedOrders++;
  }

  console.log("\n" + "=".repeat(60));
  console.log("📊 Backfill Summary:");
  console.log(`  Orders processed: ${processedOrders}`);
  console.log(`  Assignments created: ${createdAssignments}`);
  console.log(`  Items skipped: ${skippedItems}`);
  console.log("=".repeat(60) + "\n");

  console.log("✅ Backfill completed successfully!");
}

// Execute
backfillOrderAssignments()
  .catch((error) => {
    console.error("\n❌ Backfill failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
