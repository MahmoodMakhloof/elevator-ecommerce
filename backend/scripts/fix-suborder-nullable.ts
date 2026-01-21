import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function fixSubOrderNullable() {
  console.log('=== Making subOrderId Nullable ===\n');

  try {
    console.log('Altering subOrderId column to allow NULL...');
    await prisma.$executeRawUnsafe(
      'ALTER TABLE `commission_records` MODIFY COLUMN `subOrderId` VARCHAR(191) NULL'
    );
    console.log('✅ subOrderId is now nullable');

    // Verify the change
    const columns = await prisma.$queryRawUnsafe<any[]>(
      `DESCRIBE commission_records`
    );

    const subOrderIdCol = columns.find(col => col.Field === 'subOrderId');
    console.log(`\nVerification:`);
    console.log(`  subOrderId Null: ${subOrderIdCol.Null}`);

    if (subOrderIdCol.Null === 'YES') {
      console.log('\n✅ Successfully made subOrderId nullable!');
    } else {
      console.log('\n❌ subOrderId is still NOT NULL');
    }
  } catch (error) {
    console.error('Error:', error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

fixSubOrderNullable().catch((error) => {
  console.error('Failed to fix subOrderId:', error);
  process.exit(1);
});
