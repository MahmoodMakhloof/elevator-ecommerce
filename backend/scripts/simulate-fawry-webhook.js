/*
  Simulate a Fawry webhook flow:
  - Creates a test user and a pending order via Prisma
  - Posts a signed webhook payload to /api/v1/payments/webhook
  - Verifies the order paymentStatus updated to PAID

  Run: node backend/scripts/simulate-fawry-webhook.js
  Make sure backend is running (npm run start:dev) and .env has FAWRY_WEBHOOK_SECRET
*/

const axios = require('axios');
const { PrismaClient } = require('@prisma/client');
const crypto = require('crypto');

const prisma = new PrismaClient();

async function run() {
    try {
        const user = await prisma.user.create({
            data: {
                email: `test+${Date.now()}@example.com`,
                password: 'hashed-password',
                name: 'Integration Test User',
            },
        });

        const order = await prisma.order.create({
            data: {
                orderNumber: `TEST-${Date.now()}`,
                userId: user.id,
                total: 100,
                currency: 'EGP',
                shippingCost: 0,
                tax: 0,
                notes: 'integration test',
                paymentStatus: 'PENDING',
            },
        });

        console.log('Created test order', order.id);

        const payload = {
            merchantRefNum: order.id,
            paymentStatusCode: '200',
            orderId: order.id,
            amount: order.total,
        };

        const webhookSecret = process.env.FAWRY_WEBHOOK_SECRET || 'your_webhook_secret';
        const signature = crypto.createHmac('sha256', webhookSecret).update(JSON.stringify(payload)).digest('hex');

        const resp = await axios.post('http://localhost:4422/api/v1/payments/webhook', payload, {
            headers: {
                'Content-Type': 'application/json',
                'x-fawry-signature': signature,
            },
        });

        console.log('Webhook POST response status:', resp.status);

        const updated = await prisma.order.findUnique({ where: { id: order.id } });
        console.log('Updated order paymentStatus:', updated.paymentStatus);

        process.exit(0);
    } catch (err) {
        console.error('Error details:');
        if (err.response) {
            console.error('Status:', err.response.status);
            console.error('Headers:', err.response.headers);
            console.error('Data:', err.response.data);
        } else {
            console.error('Message:', err.message);
            console.error('Stack:', err.stack);
        }
        process.exit(1);
    } finally {
        await prisma.$disconnect();
    }
}

run();
