import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function fixConstraints() {
  console.log('=== Fixing Commission Record Constraints ===\n');

  try {
    // Drop unique constraints if they exist
    console.log('Dropping unique constraint on subOrderId...');
    await prisma.$executeRawUnsafe(
      'ALTER TABLE `commission_records` DROP INDEX `commission_records_subOrderId_key`'
    ).catch(() => console.log('  (constraint does not exist, skipping)'));

    console.log('Dropping unique constraint on projectOrderId...');
    await prisma.$executeRawUnsafe(
      'ALTER TABLE `commission_records` DROP INDEX `commission_records_projectOrderId_key`'
    ).catch(() => console.log('  (constraint does not exist, skipping)'));

    // Check if regular indexes exist
    const indexes = await prisma.$queryRawUnsafe<any[]>(
      `SHOW INDEX FROM commission_records WHERE Key_name IN ('commission_records_subOrderId_idx', 'commission_records_projectOrderId_idx')`
    );

    const hasSubOrderIdx = indexes.some(idx => idx.Key_name === 'commission_records_subOrderId_idx');
    const hasProjectOrderIdx = indexes.some(idx => idx.Key_name === 'commission_records_projectOrderId_idx');

    // Create regular indexes if they don't exist
    if (!hasSubOrderIdx) {
      console.log('Creating index on subOrderId...');
      await prisma.$executeRawUnsafe(
        'CREATE INDEX `commission_records_subOrderId_idx` ON `commission_records`(`subOrderId`)'
      );
      console.log('  ✅ Index created');
    } else {
      console.log('  ℹ️  Index on subOrderId already exists');
    }

    if (!hasProjectOrderIdx) {
      console.log('Creating index on projectOrderId...');
      await prisma.$executeRawUnsafe(
        'CREATE INDEX `commission_records_projectOrderId_idx` ON `commission_records`(`projectOrderId`)'
      );
      console.log('  ✅ Index created');
    } else {
      console.log('  ℹ️  Index on projectOrderId already exists');
    }

    console.log('\n✅ Constraints fixed successfully!');
  } catch (error) {
    console.error('Error:', error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

fixConstraints().catch((error) => {
  console.error('Failed to fix constraints:', error);
  process.exit(1);
});
