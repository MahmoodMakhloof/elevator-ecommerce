import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function checkAcceptedOrders() {
  console.log("🔍 Checking Accepted Orders...\n");

  const trader = await prisma.traderProfile.findUnique({
    where: {
      userId: (await prisma.user.findUnique({
        where: { email: "mahmoodmakhloof@elevatorparts.com" },
      }))!.id,
    },
  });

  if (!trader) {
    console.log("❌ Trader not found");
    return;
  }

  console.log(`✅ Trader: ${trader.companyName} (ID: ${trader.id})\n`);

  // Check accepted assignments
  const acceptedAssignments = await prisma.orderAssignment.findMany({
    where: {
      supplierId: trader.id,
      status: "ACCEPTED",
    },
    include: {
      order: {
        include: {
          user: { select: { name: true, email: true } },
        },
      },
    },
  });

  console.log(`📋 Accepted Assignments: ${acceptedAssignments.length}\n`);

  acceptedAssignments.forEach((a) => {
    console.log(`- Order ${a.order.orderNumber}:`);
    console.log(`  Status: ${a.order.status}`);
    console.log(`  Trader ID on Order: ${a.order.traderId}`);
    console.log(`  Customer: ${a.order.user.name}`);
    console.log();
  });

  // Check orders assigned to this trader
  const traderOrders = await prisma.order.findMany({
    where: { traderId: trader.id },
    include: {
      user: { select: { name: true } },
      orderItems: true,
    },
  });

  console.log(`📦 Orders assigned to trader: ${traderOrders.length}\n`);

  traderOrders.forEach((o) => {
    console.log(
      `- ${o.orderNumber}: ${o.status}, ${o.orderItems.length} items`
    );
  });

  console.log("\n✅ Check complete");
}

checkAcceptedOrders()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
