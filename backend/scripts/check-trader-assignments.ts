import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function checkTraderAccess() {
  console.log("🔍 Checking Trader Access to Assignments...\n");

  // Get the trader user
  const traderUser = await prisma.user.findUnique({
    where: { email: "mahmoodmakhloof@elevatorparts.com" },
    include: {
      traderProfile: true,
    },
  });

  if (!traderUser) {
    console.log("❌ Trader user not found!");
    return;
  }

  console.log(`✅ Found trader: ${traderUser.name}`);
  console.log(`   Role: ${traderUser.role}`);
  console.log(`   Trader Profile ID: ${traderUser.traderProfile?.id}\n`);

  if (!traderUser.traderProfile) {
    console.log("❌ No trader profile found for this user!");
    return;
  }

  const traderId = traderUser.traderProfile.id;

  // Check pending assignments for this trader
  const pendingAssignments = await prisma.orderAssignment.findMany({
    where: {
      supplierId: traderId,
      status: "PENDING",
      timeoutAt: { gte: new Date() },
    },
    include: {
      order: {
        include: {
          user: { select: { name: true, email: true } },
          orderItems: true,
        },
      },
      item: true,
    },
    orderBy: { createdAt: "desc" },
  });

  console.log(`📋 Pending Assignments: ${pendingAssignments.length}\n`);

  if (pendingAssignments.length === 0) {
    console.log("⚠️  NO PENDING ASSIGNMENTS FOR THIS TRADER!");

    // Check all assignments for this trader
    const allAssignments = await prisma.orderAssignment.findMany({
      where: { supplierId: traderId },
      orderBy: { createdAt: "desc" },
      take: 5,
    });

    console.log(`\n📊 All assignments (recent 5): ${allAssignments.length}`);
    allAssignments.forEach((a) => {
      console.log(
        `  - Order: ${a.orderId}, Status: ${a.status}, Timeout: ${a.timeoutAt}`
      );
    });
  } else {
    pendingAssignments.forEach((a) => {
      console.log(`${"=".repeat(60)}`);
      console.log(`Assignment ID: ${a.id}`);
      console.log(`Order: ${a.order.orderNumber}`);
      console.log(`Customer: ${a.order.user.name}`);
      console.log(`Item: ${a.item?.name || "N/A"}`);
      console.log(`Score: ${a.supplierScore}`);
      console.log(`Timeout: ${a.timeoutAt}`);
      console.log(
        `Remaining: ${Math.max(0, Math.floor((a.timeoutAt.getTime() - new Date().getTime()) / 60000))} minutes`
      );
    });
  }

  console.log("\n✅ Check complete");
}

checkTraderAccess()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
