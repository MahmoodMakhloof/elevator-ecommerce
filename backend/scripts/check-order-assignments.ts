import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function checkOrderAssignments() {
  console.log("🔍 Checking Order Assignments...\n");

  // Get recent orders
  const recentOrders = await prisma.order.findMany({
    take: 5,
    orderBy: { createdAt: "desc" },
    include: {
      orderItems: true,
      assignments: true,
      user: { select: { email: true, name: true } },
    },
  });

  console.log(`📦 Found ${recentOrders.length} recent orders\n`);

  for (const order of recentOrders) {
    console.log(`\n${"=".repeat(60)}`);
    console.log(`Order: ${order.orderNumber}`);
    console.log(`Status: ${order.status}`);
    console.log(`Customer: ${order.user.name} (${order.user.email})`);
    console.log(`Items: ${order.orderItems.length}`);
    console.log(`Assignments: ${order.assignments.length}`);

    if (order.assignments.length === 0) {
      console.log("⚠️  NO ASSIGNMENTS FOUND FOR THIS ORDER!");

      // Check if items have supplier listings
      for (const item of order.orderItems) {
        if (item.itemId) {
          const listings = await prisma.supplierListing.findMany({
            where: { itemId: item.itemId, status: "ACTIVE" },
            include: {
              supplier: {
                select: { companyName: true },
              },
            },
          });
          console.log(
            `  Item ${item.itemId}: ${listings.length} active suppliers`
          );
          listings.forEach((l) => {
            console.log(
              `    - ${l.supplier.companyName}: stock=${l.stock}, price=${l.minPrice}`
            );
          });
        }
      }
    } else {
      order.assignments.forEach((a) => {
        console.log(`  → Assignment: ${a.status} (supplier: ${a.supplierId})`);
      });
    }
  }

  // Check trader profiles
  console.log(`\n${"=".repeat(60)}`);
  console.log("👥 Checking Trader Profiles...\n");

  const traders = await prisma.traderProfile.findMany({
    take: 5,
    include: {
      user: { select: { email: true, name: true } },
      supplierListings: {
        where: { status: "ACTIVE" },
        take: 3,
      },
    },
  });

  console.log(`Found ${traders.length} traders\n`);
  traders.forEach((t) => {
    console.log(
      `- ${t.companyName} (${t.user.email}): ${t.supplierListings.length} active listings`
    );
  });

  console.log("\n✅ Check complete");
}

checkOrderAssignments()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
