/**
 * Seed Egypt governorates as Sections
 * Run with: npx ts-node scripts/seed-egypt-governorates.ts
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// Egypt governorates with coordinates (approximate center points)
const egyptGovernorates = [
  { name: 'Cairo', nameAr: 'القاهرة', lat: 30.0444, lon: 31.2357 },
  { name: 'Giza', nameAr: 'الجيزة', lat: 30.0131, lon: 31.2089 },
  { name: 'Alexandria', nameAr: 'الإسكندرية', lat: 31.2001, lon: 29.9187 },
  { name: 'Dakahlia', nameAr: 'الدقهلية', lat: 31.0409, lon: 31.3785 },
  { name: 'Red Sea', nameAr: 'البحر الأحمر', lat: 27.2574, lon: 33.8129 },
  { name: 'Beheira', nameAr: 'البحيرة', lat: 30.4700, lon: 30.1869 },
  { name: 'Fayoum', nameAr: 'الفيوم', lat: 29.3084, lon: 30.8441 },
  { name: 'Gharbia', nameAr: 'الغربية', lat: 30.8753, lon: 31.0335 },
  { name: 'Ismailia', nameAr: 'الإسماعيلية', lat: 30.5965, lon: 32.2715 },
  { name: 'Menofia', nameAr: 'المنوفية', lat: 30.4693, lon: 30.9314 },
  { name: 'Minya', nameAr: 'المنيا', lat: 28.1096, lon: 30.7503 },
  { name: 'Qalyubia', nameAr: 'القليوبية', lat: 30.1769, lon: 31.2067 },
  { name: 'New Valley', nameAr: 'الوادي الجديد', lat: 25.4510, lon: 28.8624 },
  { name: 'Suez', nameAr: 'السويس', lat: 29.9668, lon: 32.5498 },
  { name: 'Aswan', nameAr: 'أسوان', lat: 24.0889, lon: 32.8998 },
  { name: 'Asyut', nameAr: 'أسيوط', lat: 27.1783, lon: 31.1859 },
  { name: 'Beni Suef', nameAr: 'بني سويف', lat: 29.0661, lon: 31.0994 },
  { name: 'Port Said', nameAr: 'بورسعيد', lat: 31.2653, lon: 32.3019 },
  { name: 'Damietta', nameAr: 'دمياط', lat: 31.4167, lon: 31.8144 },
  { name: 'Sharkia', nameAr: 'الشرقية', lat: 30.5877, lon: 31.5022 },
  { name: 'South Sinai', nameAr: 'جنوب سيناء', lat: 28.5089, lon: 33.9630 },
  { name: 'Kafr El Sheikh', nameAr: 'كفر الشيخ', lat: 31.3070, lon: 30.8030 },
  { name: 'Matruh', nameAr: 'مطروح', lat: 31.3525, lon: 27.2374 },
  { name: 'Luxor', nameAr: 'الأقصر', lat: 25.6872, lon: 32.6396 },
  { name: 'Qena', nameAr: 'قنا', lat: 26.1644, lon: 32.7267 },
  { name: 'North Sinai', nameAr: 'شمال سيناء', lat: 31.1326, lon: 33.8033 },
  { name: 'Sohag', nameAr: 'سوهاج', lat: 26.5569, lon: 31.6948 },
];

async function main() {
  console.log('Seeding Egypt governorates as Sections...');

  // Get or create Egypt country
  let egypt = await prisma.country.findUnique({
    where: { code: 'EG' },
  });

  if (!egypt) {
    egypt = await prisma.country.create({
      data: {
        name: 'Egypt',
        nameAr: 'مصر',
        code: 'EG',
        isActive: true,
      },
    });
    console.log('✓ Created Egypt country');
  } else {
    console.log('✓ Egypt country already exists');
  }

  // Create or update sections
  let createdCount = 0;
  let updatedCount = 0;

  for (const gov of egyptGovernorates) {
    // Try to find existing section by name (MySQL is case-insensitive by default)
    const existing = await prisma.section.findFirst({
      where: {
        countryId: egypt.id,
        name: gov.name,
      },
    });

    if (existing) {
      await prisma.section.update({
        where: { id: existing.id },
        data: {
          nameAr: gov.nameAr,
          latitude: gov.lat,
          longitude: gov.lon,
          isActive: true,
        },
      });
      updatedCount++;
      console.log(`↻ Updated: ${gov.name} (${gov.nameAr})`);
    } else {
      await prisma.section.create({
        data: {
          name: gov.name,
          nameAr: gov.nameAr,
          countryId: egypt.id,
          latitude: gov.lat,
          longitude: gov.lon,
          isActive: true,
        },
      });
      createdCount++;
      console.log(`✓ Created: ${gov.name} (${gov.nameAr})`);
    }
  }

  console.log(`\n✅ Seeding completed!`);
  console.log(`   Created: ${createdCount} sections`);
  console.log(`   Updated: ${updatedCount} sections`);
  console.log(`   Total: ${egyptGovernorates.length} governorates`);
}

main()
  .catch((e) => {
    console.error('Error seeding governorates:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
