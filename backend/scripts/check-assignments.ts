import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function checkAssignments() {
  console.log("\n🔍 Checking OrderAssignments...\n");
  
  const assignments = await prisma.orderAssignment.findMany({
    take: 5,
    orderBy: { createdAt: "desc" },
    include: {
      order: { select: { orderNumber: true, status: true } },
      item: { select: { name: true } },
    },
  });
  
  console.log(`Found ${assignments.length} assignments:`);
  assignments.forEach((a) => {
    console.log(`  - Order ${a.order.orderNumber}, Item: ${a.item?.name}, Status: ${a.status}, Supplier: ${a.supplierId}`);
  });

  console.log("\n🔍 Checking SupplierListings...\n");
  
  const listings = await prisma.supplierListing.findMany({
    take: 5,
    where: { status: "ACTIVE" },
    include: {
      item: { select: { name: true } },
      supplier: { select: { companyName: true } },
    },
  });
  
  console.log(`Found ${listings.length} active listings:`);
  listings.forEach((l) => {
    console.log(`  - ${l.item.name} by ${l.supplier.companyName}, Stock: ${l.stock}, Reserved: ${(l as any).reservedStock || 0}`);
  });

  console.log("\n🔍 Checking Recent Orders...\n");
  
  const orders = await prisma.order.findMany({
    take: 3,
    orderBy: { createdAt: "desc" },
    include: {
      orderItems: { select: { itemId: true, quantity: true } },
    },
  });
  
  console.log(`Found ${orders.length} recent orders:`);
  orders.forEach((o) => {
    console.log(`  - ${o.orderNumber}, Status: ${o.status}, Items: ${o.orderItems.length}, Trader: ${o.traderId || "none"}`);
  });

  await prisma.$disconnect();
}

checkAssignments().catch(console.error);
