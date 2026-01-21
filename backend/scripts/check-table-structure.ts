import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function checkTableStructure() {
  console.log('=== Checking commission_records Table Structure ===\n');

  const columns = await prisma.$queryRawUnsafe<any[]>(
    `DESCRIBE commission_records`
  );

  console.log('Columns:');
  for (const col of columns) {
    console.log(`  ${col.Field}:`);
    console.log(`    Type: ${col.Type}`);
    console.log(`    Null: ${col.Null}`);
    console.log(`    Key: ${col.Key}`);
    console.log(`    Default: ${col.Default}`);
    console.log('');
  }

  const indexes = await prisma.$queryRawUnsafe<any[]>(
    `SHOW INDEX FROM commission_records`
  );

  console.log('\nIndexes:');
  for (const idx of indexes) {
    console.log(`  ${idx.Key_name}:`);
    console.log(`    Column: ${idx.Column_name}`);
    console.log(`    Unique: ${idx.Non_unique === 0 ? 'YES' : 'NO'}`);
    console.log('');
  }

  await prisma.$disconnect();
}

checkTableStructure().catch((error) => {
  console.error('Error:', error);
  process.exit(1);
});
