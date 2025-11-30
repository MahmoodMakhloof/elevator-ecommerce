import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function processPendingPayments() {
  console.log("🔍 Finding pending payments...");

  // Find payments that are stuck in PENDING status
  const pendingPayments = await prisma.payment.findMany({
    where: {
      status: "PENDING",
      webhookReceived: false,
    },
    include: {
      order: true,
    },
    orderBy: {
      createdAt: "desc",
    },
  });

  console.log(`Found ${pendingPayments.length} pending payments\n`);

  for (const payment of pendingPayments) {
    console.log(`\n📋 Payment ID: ${payment.id}`);
    console.log(`   Order: ${payment.order.orderNumber}`);
    console.log(`   Amount: ${payment.amount} ${payment.currency}`);
    console.log(`   Type: ${payment.paymentType}`);
    console.log(`   Created: ${payment.createdAt}`);
    console.log(`   Paymob Order ID: ${payment.paymobOrderId || "N/A"}`);

    // Check if this payment should be manually completed
    // For now, we'll just list them - you can manually update via Prisma Studio
  }

  console.log("\n\n💡 To manually complete a payment, run:");
  console.log(
    "   npx ts-node scripts/complete-payment.ts <payment-id> <paymob-transaction-id>"
  );
}

processPendingPayments()
  .catch((e) => {
    console.error("Error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
