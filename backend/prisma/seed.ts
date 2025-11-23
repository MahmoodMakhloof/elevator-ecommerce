import { PrismaClient } from "@prisma/client";
import * as bcrypt from "bcrypt";

const prisma = new PrismaClient();

async function main() {
  // Create admin user
  const adminPassword = await bcrypt.hash("admin123", 10);

  const admin = await prisma.user.upsert({
    where: { email: "admin@elevatorparts.com" },
    update: {},
    create: {
      email: "admin@elevatorparts.com",
      password: adminPassword,
      name: "System Administrator",
      phone: "+201234567890",
      role: "ADMIN",
      isActive: true,
    },
  });

  console.log("✅ Admin user created/updated:", admin.email);

  // Create test trader user
  const traderPassword = await bcrypt.hash("trader123", 10);

  const trader = await prisma.user.upsert({
    where: { email: "trader@elevatorparts.com" },
    update: {},
    create: {
      email: "trader@elevatorparts.com",
      password: traderPassword,
      name: "Test Trader",
      phone: "+201234567891",
      role: "TRADER",
      isActive: true,
      traderProfile: {
        create: {
          companyName: "Elevator Parts Co.",
          companySlug: "elevator-parts-co",
          description: "Leading supplier of elevator spare parts",
          phone: "+201234567891",
          city: "Cairo",
          governorate: "Cairo",
        },
      },
    },
    include: { traderProfile: true },
  });

  console.log("✅ Test trader created/updated:", trader.email);

  // Create test customer user
  const customerPassword = await bcrypt.hash("customer123", 10);

  const customer = await prisma.user.upsert({
    where: { email: "customer@elevatorparts.com" },
    update: {},
    create: {
      email: "customer@elevatorparts.com",
      password: customerPassword,
      name: "Test Customer",
      phone: "+201234567892",
      role: "CUSTOMER",
      isActive: true,
    },
  });

  console.log("✅ Test customer created/updated:", customer.email);

  // Create categories
  const categories = await Promise.all([
    prisma.category.upsert({
      where: { slug: "motors" },
      update: {},
      create: {
        name: "Motors",
        nameAr: "محركات",
        slug: "motors",
        description: "Elevator motors and components",
      },
    }),
    prisma.category.upsert({
      where: { slug: "cables" },
      update: {},
      create: {
        name: "Cables",
        nameAr: "كابلات",
        slug: "cables",
        description: "Steel cables and ropes",
      },
    }),
    prisma.category.upsert({
      where: { slug: "control-panels" },
      update: {},
      create: {
        name: "Control Panels",
        nameAr: "لوحات التحكم",
        slug: "control-panels",
        description: "Control panels and electronic components",
      },
    }),
    prisma.category.upsert({
      where: { slug: "doors" },
      update: {},
      create: {
        name: "Doors",
        nameAr: "أبواب",
        slug: "doors",
        description: "Elevator doors and accessories",
      },
    }),
  ]);

  console.log("✅ Categories created/updated:", categories.length);

  // Create sample products with images
  if (trader.traderProfile) {
    const sampleProducts = [
      {
        name: "Gearless Motor 1000kg",
        nameAr: "محرك بدون تروس 1000 كجم",
        sku: "MOTOR-GL-1000",
        description:
          "High-efficiency gearless motor for passenger elevators up to 1000kg capacity",
        price: 45000,
        categoryId: categories[0].id,
        stock: 5,
        images: [
          "https://images.unsplash.com/photo-1581092918056-0c4c3acd3789?w=800&q=80",
        ],
      },
      {
        name: "Steel Cable 12mm",
        nameAr: "كابل فولاذي 12 ملم",
        sku: "CABLE-ST-12MM",
        description: "Premium quality steel cable 12mm diameter, 100m length",
        price: 8500,
        categoryId: categories[1].id,
        stock: 15,
        images: [
          "https://images.unsplash.com/photo-1587293852726-70cdb56c2866?w=800&q=80",
        ],
      },
      {
        name: "Digital Control Panel",
        nameAr: "لوحة تحكم رقمية",
        sku: "PANEL-DIG-001",
        description:
          "Modern digital control panel with LCD display and safety features",
        price: 12000,
        categoryId: categories[2].id,
        stock: 8,
        isFeatured: true,
        images: [
          "https://images.unsplash.com/photo-1558346490-a72e53ae2d4f?w=800&q=80",
        ],
      },
      {
        name: "Automatic Door System",
        nameAr: "نظام باب أوتوماتيكي",
        sku: "DOOR-AUTO-001",
        description:
          "Complete automatic door system with sensors and safety mechanisms",
        price: 28000,
        categoryId: categories[3].id,
        stock: 3,
        isFeatured: true,
        images: [
          "https://images.unsplash.com/photo-1516455590571-18256e5bb9ff?w=800&q=80",
        ],
      },
      {
        name: "Encoder System",
        nameAr: "نظام الترميز",
        sku: "ENC-SYS-001",
        description: "High-precision encoder for elevator position tracking",
        price: 6500,
        categoryId: categories[0].id,
        stock: 12,
        images: [
          "https://images.unsplash.com/photo-1581092160562-40aa08e78837?w=800&q=80",
        ],
      },
      {
        name: "Emergency Brake System",
        nameAr: "نظام الفرامل الطارئة",
        sku: "BRAKE-EMG-001",
        description: "Safety brake system for emergency stops",
        price: 15000,
        categoryId: categories[0].id,
        stock: 6,
        images: [
          "https://images.unsplash.com/photo-1581092795360-fd1ca04f0952?w=800&q=80",
        ],
      },
    ];

    for (const productData of sampleProducts) {
      const { images, ...productFields } = productData;
      const product = await prisma.product.upsert({
        where: { sku: productData.sku },
        update: {},
        create: {
          ...productFields,
          traderId: trader.traderProfile.id,
          images: {
            create: images.map((url, idx) => ({
              url,
              alt: productData.name,
              isPrimary: idx === 0,
            })),
          },
        },
      });
      console.log(`✅ Product created: ${product.name}`);
    }
  }
}

main()
  .catch((e) => {
    console.error("❌ Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
