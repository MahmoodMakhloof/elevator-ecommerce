/**
 * Seed shipping cost configuration settings
 * Run with: npx ts-node scripts/seed-shipping-settings.ts
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const shippingSettings = [
  {
    key: 'shipping_base_cost',
    value: '20',
    category: 'shipping',
    label: 'Base Shipping Cost (EGP)',
    description: 'Base shipping cost applied to all orders',
  },
  {
    key: 'shipping_per_km_rate',
    value: '0.5',
    category: 'shipping',
    label: 'Shipping Cost Per Kilometer (EGP/km)',
    description: 'Cost per kilometer for distance-based shipping calculation',
  },
  {
    key: 'shipping_per_volume_rate',
    value: '0.01',
    category: 'shipping',
    label: 'Shipping Cost Per Volume (EGP/cm³)',
    description: 'Cost per cubic centimeter for volume-based shipping calculation',
  },
  {
    key: 'shipping_per_weight_rate',
    value: '5',
    category: 'shipping',
    label: 'Shipping Cost Per Weight (EGP/kg)',
    description: 'Cost per kilogram for weight-based shipping calculation',
  },
  {
    key: 'shipping_max_cost',
    value: '500',
    category: 'shipping',
    label: 'Maximum Shipping Cost (EGP)',
    description: 'Maximum shipping cost cap (prevents excessive charges)',
  },
];

async function main() {
  console.log('Seeding shipping cost settings...');

  for (const setting of shippingSettings) {
    await prisma.systemSetting.upsert({
      where: { key: setting.key },
      update: {
        value: setting.value,
        category: setting.category,
        label: setting.label,
        description: setting.description,
      },
      create: setting,
    });

    console.log(`✓ ${setting.key}: ${setting.value} ${setting.category}`);
  }

  console.log('\n✅ Shipping cost settings seeded successfully!');
}

main()
  .catch((e) => {
    console.error('Error seeding shipping settings:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
