import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Applying migration: add_supplier_prices_to_offers');

  try {
    // Add supplierTotalPrice to supplier_offers
    await prisma.$executeRawUnsafe(`
      ALTER TABLE \`supplier_offers\` 
      ADD COLUMN IF NOT EXISTS \`supplierTotalPrice\` DOUBLE NULL AFTER \`totalPrice\`
    `);
    console.log('✓ Added supplierTotalPrice to supplier_offers');

    // Add supplierUnitPrice and supplierTotalPrice to supplier_offer_items
    await prisma.$executeRawUnsafe(`
      ALTER TABLE \`supplier_offer_items\` 
      ADD COLUMN IF NOT EXISTS \`supplierUnitPrice\` DOUBLE NULL AFTER \`unitPrice\`
    `);
    console.log('✓ Added supplierUnitPrice to supplier_offer_items');

    await prisma.$executeRawUnsafe(`
      ALTER TABLE \`supplier_offer_items\` 
      ADD COLUMN IF NOT EXISTS \`supplierTotalPrice\` DOUBLE NULL AFTER \`totalPrice\`
    `);
    console.log('✓ Added supplierTotalPrice to supplier_offer_items');

    console.log('\n✓ Migration completed successfully!');
    console.log('\nNext steps:');
    console.log('1. Run: npm run prisma:generate');
    console.log('2. Restart your backend server');
  } catch (error) {
    console.error('✗ Migration failed:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();
