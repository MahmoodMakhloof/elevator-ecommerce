import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function checkNullSubOrder() {
  console.log('=== Checking Commission Records with NULL subOrderId ===\n');

  const records = await prisma.commissionRecord.findMany({
    where: { subOrderId: null },
    select: {
      id: true,
      subOrderId: true,
      projectOrderId: true,
      margin: true,
      status: true,
      createdAt: true,
    },
  });

  console.log(`Found ${records.length} commission records with NULL subOrderId\n`);

  for (const record of records) {
    console.log(`Record: ${record.id}`);
    console.log(`  subOrderId: ${record.subOrderId}`);
    console.log(`  projectOrderId: ${record.projectOrderId}`);
    console.log(`  margin: ${record.margin}`);
    console.log(`  status: ${record.status}`);
    console.log('');
  }

  await prisma.$disconnect();
}

checkNullSubOrder().catch((error) => {
  console.error('Error:', error);
  process.exit(1);
});
