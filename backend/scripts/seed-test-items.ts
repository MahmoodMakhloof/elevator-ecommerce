import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  console.log("🌱 Starting test items seeding...");

  // Get categories
  const categories = await prisma.category.findMany();
  if (categories.length === 0) {
    console.error("❌ No categories found. Run `npm run prisma:seed` first");
    return;
  }

  const doorsCategory = categories.find((c) => c.slug === "doors");
  const motorsCategory = categories.find((c) => c.slug === "motors");
  const cablesCategory = categories.find((c) => c.slug === "cables");
  const controlPanelsCategory = categories.find(
    (c) => c.slug === "control-panels"
  );

  // Get or create a trader for supplier listings
  const traderUser = await prisma.user.upsert({
    where: { email: "supplier@test.com" },
    update: {},
    create: {
      email: "supplier@test.com",
      password: "$2b$10$rQ8h8h8h8h8h8h8h8h8h8uOKqR3Z5Z5Z5Z5Z5Z5Z5Z5Z5Z5Z5Z5ZG", // password: 123456
      name: "Test Supplier",
      phone: "+201234567890",
      role: "TRADER",
    },
  });

  const traderProfile = await prisma.traderProfile.upsert({
    where: { userId: traderUser.id },
    update: {},
    create: {
      userId: traderUser.id,
      companyName: "Test Elevator Supplies Co.",
      companySlug: "test-elevator-supplies",
      description: "Leading supplier of elevator components",
      city: "Cairo",
      governorate: "Cairo",
      isVerified: true,
    },
  });

  // Create test items
  const testItems = [
    {
      name: "Semi-Automatic Door System",
      nameAr: "نظام باب نصف أوتوماتيك",
      description: "Complete semi-automatic door system with operators",
      descriptionAr: "نظام باب نصف أوتوماتيك كامل مع المشغلات",
      categoryId: doorsCategory?.id || categories[0].id,
      brand: "Otis",
      specifications: {
        doorType: "SEMI_AUTOMATIC",
        width: "800mm",
        height: "2000mm",
        material: "Stainless Steel",
        origin: "TURKEY",
      },
      images: [
        "https://images.unsplash.com/photo-1586023492125-27b2c045efd7?w=800",
        "https://images.unsplash.com/photo-1600607687920-4e2a09cf159d?w=800",
      ],
      supplierPrice: 15000,
      stockQuantity: 50,
    },
    {
      name: "Automatic Door System",
      nameAr: "نظام باب أوتوماتيك",
      description: "Full automatic door system with sensors",
      descriptionAr: "نظام باب أوتوماتيك كامل مع المستشعرات",
      categoryId: doorsCategory?.id || categories[0].id,
      brand: "Schindler",
      specifications: {
        doorType: "AUTOMATIC",
        width: "900mm",
        height: "2100mm",
        material: "Stainless Steel",
        origin: "EUROPE",
      },
      images: [
        "https://images.unsplash.com/photo-1600607687644-c7171b42498b?w=800",
      ],
      supplierPrice: 25000,
      stockQuantity: 30,
    },
    {
      name: "Gearless Traction Motor 1000kg",
      nameAr: "محرك جر بدون تروس 1000 كجم",
      description: "High-efficiency gearless motor for 1000kg capacity",
      descriptionAr: "محرك بدون تروس عالي الكفاءة لسعة 1000 كجم",
      categoryId: motorsCategory?.id || categories[0].id,
      brand: "Kone",
      specifications: {
        machineType: "GEARLESS",
        capacity: 1000,
        speed: 1.5,
        power: "7.5kW",
        origin: "ITALY",
      },
      images: [
        "https://images.unsplash.com/photo-1581092918056-0c4c3acd3789?w=800",
      ],
      supplierPrice: 45000,
      stockQuantity: 15,
    },
    {
      name: "Geared Traction Motor 630kg",
      nameAr: "محرك جر بتروس 630 كجم",
      description: "Standard geared motor for 630kg capacity",
      descriptionAr: "محرك بتروس قياسي لسعة 630 كجم",
      categoryId: motorsCategory?.id || categories[0].id,
      brand: "Mitsubishi",
      specifications: {
        machineType: "GEARED",
        capacity: 630,
        speed: 1.0,
        power: "5.5kW",
        origin: "CHINA",
      },
      images: [
        "https://images.unsplash.com/photo-1581092160607-ee22621dd758?w=800",
      ],
      supplierPrice: 28000,
      stockQuantity: 25,
    },
    {
      name: "Steel Suspension Cable 12mm",
      nameAr: "كابل تعليق فولاذي 12 مم",
      description: "High-strength steel suspension cable, 12mm diameter",
      descriptionAr: "كابل تعليق فولاذي عالي القوة، قطر 12 مم",
      categoryId: cablesCategory?.id || categories[0].id,
      brand: "Generic",
      specifications: {
        diameter: "12mm",
        material: "Steel",
        tensileStrength: "1960 MPa",
        unit: "meter",
      },
      images: [
        "https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=800",
      ],
      supplierPrice: 150,
      stockQuantity: 500,
    },
    {
      name: "PLC Control Panel",
      nameAr: "لوحة تحكم PLC",
      description: "Advanced PLC-based elevator control system",
      descriptionAr: "نظام تحكم مصعد متقدم يعتمد على PLC",
      categoryId: controlPanelsCategory?.id || categories[0].id,
      brand: "Siemens",
      specifications: {
        controlType: "PLC",
        floors: 20,
        features: ["Voice Announcement", "Energy Saving", "Fire Return"],
        voltage: "380V",
      },
      images: [
        "https://images.unsplash.com/photo-1581092160562-40aa08e78837?w=800",
      ],
      supplierPrice: 18000,
      stockQuantity: 20,
    },
    {
      name: "Microprocessor Control Panel",
      nameAr: "لوحة تحكم ميكروبروسيسور",
      description: "Standard microprocessor control panel for elevators",
      descriptionAr: "لوحة تحكم ميكروبروسيسور قياسية للمصاعد",
      categoryId: controlPanelsCategory?.id || categories[0].id,
      brand: "Monarch",
      specifications: {
        controlType: "MICROPROCESSOR",
        floors: 10,
        features: ["Basic Display", "Emergency Stop"],
        voltage: "220V",
      },
      images: [
        "https://images.unsplash.com/photo-1581092162384-8987c1d64718?w=800",
      ],
      supplierPrice: 12000,
      stockQuantity: 35,
    },
  ];

  for (const itemData of testItems) {
    const { supplierPrice, stockQuantity, ...itemFields } = itemData;

    // Create Item
    const item = await prisma.item.create({
      data: itemFields,
    });

    // Create Supplier Listing
    await prisma.supplierListing.upsert({
      where: {
        itemId_supplierId: {
          supplierId: traderProfile.id,
          itemId: item.id,
        },
      },
      update: {
        minPrice: supplierPrice,
        maxPrice: supplierPrice,
        stock: stockQuantity,
        status: "ACTIVE",
        leadTimeDays: 7,
      },
      create: {
        supplierId: traderProfile.id,
        itemId: item.id,
        minPrice: supplierPrice,
        maxPrice: supplierPrice,
        stock: stockQuantity,
        status: "ACTIVE",
        leadTimeDays: 7,
      },
    });

    console.log(
      `✅ Created item: ${item.name} with listing (${supplierPrice} EGP, stock: ${stockQuantity})`
    );
  }

  console.log("\n🎉 Test items seeding completed!");
  console.log(`📦 Created ${testItems.length} items with supplier listings`);
  console.log(`🏪 Supplier: ${traderProfile.companyName}`);
}

main()
  .catch((e) => {
    console.error("❌ Error seeding test items:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
