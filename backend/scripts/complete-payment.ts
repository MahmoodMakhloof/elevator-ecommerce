import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function completePayment(paymentId: string, paymobTransactionId: string) {
  console.log(`\n🔄 Processing payment: ${paymentId}`);
  console.log("⚠️  Payment model has been removed from the system.");
  console.log("   Use ledger entries for payment tracking instead.");
  console.log("   This script is deprecated and no longer functional.\n");
  
  throw new Error("Payment model removed. Use ledger entries instead.");
}

// Get command line arguments
const paymentId = process.argv[2];
const transactionId = process.argv[3] || `MANUAL-${Date.now()}`;

if (!paymentId) {
  console.error(
    "❌ Usage: npx ts-node scripts/complete-payment.ts <payment-id> [transaction-id]"
  );
  process.exit(1);
}

completePayment(paymentId, transactionId)
  .catch((e) => {
    console.error("Error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
