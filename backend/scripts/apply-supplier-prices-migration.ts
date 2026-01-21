import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Applying migration: add_supplier_prices_to_offers');

  try {
    // Check if columns already exist
    const supplierOffersColumns = await prisma.$queryRaw`
      SELECT COLUMN_NAME 
      FROM INFORMATION_SCHEMA.COLUMNS 
      WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'supplier_offers' 
      AND COLUMN_NAME = 'supplierTotalPrice'
    `;

    if (Array.isArray(supplierOffersColumns) && supplierOffersColumns.length === 0) {
      await prisma.$executeRawUnsafe(`
        ALTER TABLE \`supplier_offers\` 
        ADD COLUMN \`supplierTotalPrice\` DOUBLE NULL AFTER \`totalPrice\`
      `);
      console.log('✓ Added supplierTotalPrice to supplier_offers');
    } else {
      console.log('✓ supplierTotalPrice already exists in supplier_offers');
    }

    // Check supplier_offer_items columns
    const offerItemsColumns = await prisma.$queryRaw`
      SELECT COLUMN_NAME 
      FROM INFORMATION_SCHEMA.COLUMNS 
      WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'supplier_offer_items' 
      AND COLUMN_NAME IN ('supplierUnitPrice', 'supplierTotalPrice')
    `;

    const existingColumns = Array.isArray(offerItemsColumns) 
      ? offerItemsColumns.map((row: any) => row.COLUMN_NAME) 
      : [];

    if (!existingColumns.includes('supplierUnitPrice')) {
      await prisma.$executeRawUnsafe(`
        ALTER TABLE \`supplier_offer_items\` 
        ADD COLUMN \`supplierUnitPrice\` DOUBLE NULL AFTER \`unitPrice\`
      `);
      console.log('✓ Added supplierUnitPrice to supplier_offer_items');
    } else {
      console.log('✓ supplierUnitPrice already exists in supplier_offer_items');
    }

    if (!existingColumns.includes('supplierTotalPrice')) {
      await prisma.$executeRawUnsafe(`
        ALTER TABLE \`supplier_offer_items\` 
        ADD COLUMN \`supplierTotalPrice\` DOUBLE NULL AFTER \`totalPrice\`
      `);
      console.log('✓ Added supplierTotalPrice to supplier_offer_items');
    } else {
      console.log('✓ supplierTotalPrice already exists in supplier_offer_items');
    }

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
