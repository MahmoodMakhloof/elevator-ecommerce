const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();

async function completePayment(paymentId, paymobTransactionId) {
    console.log(`\n🔄 Processing payment: ${paymentId}`);

    // Get payment details
    const payment = await prisma.payment.findUnique({
        where: { id: paymentId },
        include: { order: { include: { orderItems: true } } },
    });

    if (!payment) {
        console.error("❌ Payment not found");
        return;
    }

    console.log(`   Order: ${payment.order.orderNumber}`);
    console.log(`   Amount: ${payment.amount} ${payment.currency}`);
    console.log(`   Current Status: ${payment.status}`);

    if (payment.status === "COMPLETED") {
        console.log("✅ Payment already completed");
        return;
    }

    try {
        await prisma.$transaction(async (tx) => {
            // 1. Update payment status
            await tx.payment.update({
                where: { id: payment.id },
                data: {
                    status: "COMPLETED",
                    paymobTransactionId,
                    completedAt: new Date(),
                    paidAt: new Date(),
                    webhookReceived: true,
                },
            });

            // 2. Update order status
            const orderUpdate = {};

            if (payment.paymentType === "DEPOSIT") {
                orderUpdate.depositPaid = true;
                orderUpdate.depositAmount = payment.amount;
                orderUpdate.paymentStatus = "DEPOSIT_PAID";
                if (payment.order.status === "PENDING") {
                    orderUpdate.status = "CONFIRMED";
                }
            } else if (payment.paymentType === "FULL") {
                orderUpdate.paymentStatus = "PAID";
            }

            await tx.order.update({
                where: { id: payment.orderId },
                data: orderUpdate,
            });

            // 3. Update deposit if exists
            if (payment.paymentType === "DEPOSIT") {
                const existingDeposit = await tx.deposit.findUnique({
                    where: { orderId: payment.orderId },
                });

                if (existingDeposit) {
                    await tx.deposit.update({
                        where: { id: existingDeposit.id },
                        data: {
                            status: "PAID",
                            paidAt: new Date(),
                            paymentId: payment.id,
                            paymobOrderId: payment.paymobOrderId,
                        },
                    });
                }
            }

            // 4. Create invoice
            const existingInvoice = await tx.invoice.findFirst({
                where: { paymentId: payment.id },
            });

            if (!existingInvoice) {
                const invoiceNumber = `INV-${Date.now()}-${payment.order.orderNumber}`;

                await tx.invoice.create({
                    data: {
                        invoiceNumber,
                        orderId: payment.orderId,
                        userId: payment.userId,
                        paymentId: payment.id,
                        invoiceType: "CLIENT",
                        subtotal: payment.amount,
                        platformFee: 0,
                        vatAmount: 0,
                        vatPercentage: 14,
                        total: payment.amount,
                        items: [],
                        status: "PAID",
                        issuedAt: new Date(),
                        paidAt: new Date(),
                    },
                });

                console.log(`   Created Invoice: ${invoiceNumber}`);
            }

            // 5. Create ledger entry
            const existingLedger = await tx.ledgerEntry.findFirst({
                where: {
                    paymentId: payment.id,
                    entryType: "PAYMENT_RECEIVED",
                },
            });

            if (!existingLedger) {
                const checksum = `${payment.id}-${payment.amount}-${Date.now()}`;

                await tx.ledgerEntry.create({
                    data: {
                        userId: payment.userId,
                        orderId: payment.orderId,
                        paymentId: payment.id,
                        entryType: "PAYMENT_RECEIVED",
                        description: `${payment.paymentType} payment successful`,
                        amount: payment.amount,
                        currency: payment.currency,
                        direction: "CREDIT",
                        balanceBefore: 0,
                        balanceAfter: payment.amount,
                        checksum,
                    },
                });
            }
        });

        console.log("\n✅ Payment completed successfully!");
        console.log(`   Payment Status: COMPLETED`);
        console.log(`   Order Status: Updated`);
    } catch (error) {
        console.error("\n❌ Error completing payment:", error);
        throw error;
    }
}

// Get command line arguments
const paymentId = process.argv[2];
const transactionId = process.argv[3] || `MANUAL-${Date.now()}`;

if (!paymentId) {
    console.error(
        "❌ Usage: node scripts/complete-payment.js <payment-id> [transaction-id]"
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
