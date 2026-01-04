import { PrismaClient } from "@prisma/client";
import * as bcrypt from "bcrypt";

const prisma = new PrismaClient();

async function main() {
  console.log("🌱 Starting comprehensive database seeding...\n");

  // ============================================
  // 1. USERS (1 Admin, 2 Traders, 1 Customer)
  // ============================================
  console.log("👥 Creating users...");

  // Admin User
  const adminPassword = await bcrypt.hash("Admin@123", 10);
  const admin = await prisma.user.upsert({
    where: { email: "admin@montralifts.com" },
    update: { password: adminPassword },
    create: {
      email: "admin@montralifts.com",
      password: adminPassword,
      name: "Admin User",
      phone: "+201234567890",
      role: "ADMIN",
      isActive: true,
    },
  });
  console.log("✅ Admin created:", admin.email);

  // Trader 1
  const trader1Password = await bcrypt.hash("trader123", 10);
  let trader1 = await prisma.user.upsert({
    where: { email: "trader1@elevatorparts.com" },
    update: {},
    create: {
      email: "trader1@elevatorparts.com",
      password: trader1Password,
      name: "Ahmed Elevator Supplies",
      phone: "+201234567891",
      role: "TRADER",
      isActive: true,
      traderProfile: {
        create: {
          companyName: "Ahmed Elevator Supplies Co.",
          companySlug: "ahmed-elevator-supplies",
          description: "Leading supplier of elevator spare parts and components",
          descriptionAr: "مورد رائد لقطع غيار المصاعد والمكونات",
          phone: "+201234567891",
          city: "Cairo",
          governorate: "Cairo",
          country: "Egypt",
          isVerified: true,
          isActive: true,
        },
      },
    },
    include: { traderProfile: true },
  });
  
  // Ensure trader profile exists (fetch if not included in upsert)
  if (!trader1.traderProfile) {
    trader1 = await prisma.user.findUniqueOrThrow({
      where: { email: "trader1@elevatorparts.com" },
      include: { traderProfile: true },
    });
  }
  console.log("✅ Trader 1 created:", trader1.email);

  // Trader 2
  const trader2Password = await bcrypt.hash("trader123", 10);
  let trader2 = await prisma.user.upsert({
    where: { email: "trader2@elevatorparts.com" },
    update: {},
    create: {
      email: "trader2@elevatorparts.com",
      password: trader2Password,
      name: "Mohamed Elevator Solutions",
      phone: "+201234567892",
      role: "TRADER",
      isActive: true,
      traderProfile: {
        create: {
          companyName: "Mohamed Elevator Solutions",
          companySlug: "mohamed-elevator-solutions",
          description: "Premium elevator components and systems",
          descriptionAr: "مكونات وأنظمة مصاعد فاخرة",
          phone: "+201234567892",
          city: "Alexandria",
          governorate: "Alexandria",
          country: "Egypt",
          isVerified: true,
          isActive: true,
        },
      },
    },
    include: { traderProfile: true },
  });
  
  // Ensure trader profile exists (fetch if not included in upsert)
  if (!trader2.traderProfile) {
    trader2 = await prisma.user.findUniqueOrThrow({
      where: { email: "trader2@elevatorparts.com" },
      include: { traderProfile: true },
    });
  }
  console.log("✅ Trader 2 created:", trader2.email);

  // Customer
  const customerPassword = await bcrypt.hash("customer123", 10);
  const customer = await prisma.user.upsert({
    where: { email: "customer@elevatorparts.com" },
    update: {},
    create: {
      email: "customer@elevatorparts.com",
      password: customerPassword,
      name: "Test Customer",
      phone: "+201234567893",
      role: "CUSTOMER",
      isActive: true,
    },
  });
  console.log("✅ Customer created:", customer.email);

  // ============================================
  // 2. CATEGORIES (with Subcategories)
  // ============================================
  console.log("\n📁 Creating categories...");

  // Main Categories
  const motorsCategory = await prisma.category.upsert({
    where: { slug: "motors" },
    update: {},
    create: {
      name: "Motors",
      nameAr: "محركات",
      slug: "motors",
      description: "Elevator motors and traction systems",
      descriptionAr: "محركات المصاعد وأنظمة الجر",
      isActive: true,
      order: 1,
    },
  });

  const doorsCategory = await prisma.category.upsert({
    where: { slug: "doors" },
    update: {},
    create: {
      name: "Doors",
      nameAr: "أبواب",
      slug: "doors",
      description: "Elevator doors and door systems",
      descriptionAr: "أبواب المصاعد وأنظمة الأبواب",
      isActive: true,
      order: 2,
    },
  });

  const controlPanelsCategory = await prisma.category.upsert({
    where: { slug: "control-panels" },
    update: {},
    create: {
      name: "Control Panels",
      nameAr: "لوحات التحكم",
      slug: "control-panels",
      description: "Elevator control panels and systems",
      descriptionAr: "لوحات تحكم المصاعد والأنظمة",
      isActive: true,
      order: 3,
    },
  });

  const cablesCategory = await prisma.category.upsert({
    where: { slug: "cables" },
    update: {},
    create: {
      name: "Cables",
      nameAr: "كابلات",
      slug: "cables",
      description: "Steel cables and suspension ropes",
      descriptionAr: "كابلات فولاذية وحبال التعليق",
      isActive: true,
      order: 4,
    },
  });

  const railsCategory = await prisma.category.upsert({
    where: { slug: "rails" },
    update: {},
    create: {
      name: "Rails",
      nameAr: "قضبان",
      slug: "rails",
      description: "Guide rails and rail systems",
      descriptionAr: "قضبان التوجيه وأنظمة القضبان",
      isActive: true,
      order: 5,
    },
  });

  const accessoriesCategory = await prisma.category.upsert({
    where: { slug: "accessories" },
    update: {},
    create: {
      name: "Accessories",
      nameAr: "إكسسوارات",
      slug: "accessories",
      description: "Elevator accessories and spare parts",
      descriptionAr: "إكسسوارات المصاعد وقطع الغيار",
      isActive: true,
      order: 6,
    },
  });

  // Subcategories for Motors
  const gearedMotors = await prisma.category.upsert({
    where: { slug: "geared-motors" },
    update: {},
    create: {
      name: "Geared Motors",
      nameAr: "محركات بتروس",
      slug: "geared-motors",
      description: "Geared traction motors",
      descriptionAr: "محركات جر بتروس",
      parentId: motorsCategory.id,
      isActive: true,
      order: 1,
    },
  });

  const gearlessMotors = await prisma.category.upsert({
    where: { slug: "gearless-motors" },
    update: {},
    create: {
      name: "Gearless Motors",
      nameAr: "محركات بدون تروس",
      slug: "gearless-motors",
      description: "Gearless traction motors",
      descriptionAr: "محركات جر بدون تروس",
      parentId: motorsCategory.id,
      isActive: true,
      order: 2,
    },
  });

  // Subcategories for Doors
  const automaticDoors = await prisma.category.upsert({
    where: { slug: "automatic-doors" },
    update: {},
    create: {
      name: "Automatic Doors",
      nameAr: "أبواب أوتوماتيكية",
      slug: "automatic-doors",
      description: "Fully automatic door systems",
      descriptionAr: "أنظمة أبواب أوتوماتيكية كاملة",
      parentId: doorsCategory.id,
      isActive: true,
      order: 1,
    },
  });

  const semiAutomaticDoors = await prisma.category.upsert({
    where: { slug: "semi-automatic-doors" },
    update: {},
    create: {
      name: "Semi-Automatic Doors",
      nameAr: "أبواب نصف أوتوماتيكية",
      slug: "semi-automatic-doors",
      description: "Semi-automatic door systems",
      descriptionAr: "أنظمة أبواب نصف أوتوماتيكية",
      parentId: doorsCategory.id,
      isActive: true,
      order: 2,
    },
  });

  // Subcategories for Control Panels
  const plcPanels = await prisma.category.upsert({
    where: { slug: "plc-panels" },
    update: {},
    create: {
      name: "PLC Control Panels",
      nameAr: "لوحات تحكم PLC",
      slug: "plc-panels",
      description: "PLC-based control systems",
      descriptionAr: "أنظمة تحكم تعتمد على PLC",
      parentId: controlPanelsCategory.id,
      isActive: true,
      order: 1,
    },
  });

  const microprocessorPanels = await prisma.category.upsert({
    where: { slug: "microprocessor-panels" },
    update: {},
    create: {
      name: "Microprocessor Panels",
      nameAr: "لوحات ميكروبروسيسور",
      slug: "microprocessor-panels",
      description: "Microprocessor-based control systems",
      descriptionAr: "أنظمة تحكم تعتمد على الميكروبروسيسور",
      parentId: controlPanelsCategory.id,
      isActive: true,
      order: 2,
    },
  });

  console.log("✅ Categories created (6 main + 6 subcategories)");

  // ============================================
  // 3. ITEMS (Products)
  // ============================================
  console.log("\n📦 Creating items...");

  const items = [
    // Motors
    {
      name: "Gearless Traction Motor 1000kg",
      nameAr: "محرك جر بدون تروس 1000 كجم",
      description: "High-efficiency gearless motor for 1000kg capacity elevators",
      descriptionAr: "محرك بدون تروس عالي الكفاءة للمصاعد بسعة 1000 كجم",
      categoryId: gearlessMotors.id,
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
    },
    {
      name: "Geared Traction Motor 630kg",
      nameAr: "محرك جر بتروس 630 كجم",
      description: "Standard geared motor for 630kg capacity elevators",
      descriptionAr: "محرك بتروس قياسي للمصاعد بسعة 630 كجم",
      categoryId: gearedMotors.id,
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
    },
    {
      name: "Gearless Motor 1600kg",
      nameAr: "محرك بدون تروس 1600 كجم",
      description: "Premium gearless motor for high-capacity elevators",
      descriptionAr: "محرك بدون تروس فاخر للمصاعد عالية السعة",
      categoryId: gearlessMotors.id,
      brand: "Otis",
      specifications: {
        machineType: "GEARLESS",
        capacity: 1600,
        speed: 2.0,
        power: "11kW",
        origin: "EUROPE",
      },
      images: [
        "https://images.unsplash.com/photo-1581092918056-0c4c3acd3789?w=800",
      ],
    },
    // Doors
    {
      name: "Automatic Door System 900mm",
      nameAr: "نظام باب أوتوماتيك 900 مم",
      description: "Full automatic door system with sensors and safety features",
      descriptionAr: "نظام باب أوتوماتيك كامل مع مستشعرات وميزات السلامة",
      categoryId: automaticDoors.id,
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
    },
    {
      name: "Semi-Automatic Door System 800mm",
      nameAr: "نظام باب نصف أوتوماتيك 800 مم",
      description: "Complete semi-automatic door system with operators",
      descriptionAr: "نظام باب نصف أوتوماتيك كامل مع المشغلات",
      categoryId: semiAutomaticDoors.id,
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
      ],
    },
    // Control Panels
    {
      name: "PLC Control Panel 20 Floors",
      nameAr: "لوحة تحكم PLC 20 طابق",
      description: "Advanced PLC-based elevator control system for up to 20 floors",
      descriptionAr: "نظام تحكم مصعد متقدم يعتمد على PLC حتى 20 طابق",
      categoryId: plcPanels.id,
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
    },
    {
      name: "Microprocessor Control Panel 10 Floors",
      nameAr: "لوحة تحكم ميكروبروسيسور 10 طوابق",
      description: "Standard microprocessor control panel for elevators up to 10 floors",
      descriptionAr: "لوحة تحكم ميكروبروسيسور قياسية للمصاعد حتى 10 طوابق",
      categoryId: microprocessorPanels.id,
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
    },
    // Cables
    {
      name: "Steel Suspension Cable 12mm",
      nameAr: "كابل تعليق فولاذي 12 مم",
      description: "High-strength steel suspension cable, 12mm diameter",
      descriptionAr: "كابل تعليق فولاذي عالي القوة، قطر 12 مم",
      categoryId: cablesCategory.id,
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
    },
    {
      name: "Steel Suspension Cable 10mm",
      nameAr: "كابل تعليق فولاذي 10 مم",
      description: "Standard steel suspension cable, 10mm diameter",
      descriptionAr: "كابل تعليق فولاذي قياسي، قطر 10 مم",
      categoryId: cablesCategory.id,
      brand: "Generic",
      specifications: {
        diameter: "10mm",
        material: "Steel",
        tensileStrength: "1770 MPa",
        unit: "meter",
      },
      images: [
        "https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=800",
      ],
    },
    // Rails
    {
      name: "Guide Rail T89",
      nameAr: "قضيب توجيه T89",
      description: "Standard T89 guide rail for elevator cars and counterweights",
      descriptionAr: "قضيب توجيه T89 قياسي لعربات المصاعد والأوزان الموازنة",
      categoryId: railsCategory.id,
      brand: "Generic",
      specifications: {
        type: "T89",
        material: "Steel",
        length: "5000mm",
        weight: "8.5 kg/m",
      },
      images: [
        "https://images.unsplash.com/photo-1581092162384-8987c1d64718?w=800",
      ],
    },
  ];

  const createdItems = [];
  const itemsMap: Record<string, any> = {}; // Map to store items by key for BOM rules
  
  for (const itemData of items) {
    // Check if item exists first
    const existing = await prisma.item.findFirst({
      where: {
        name: itemData.name,
        categoryId: itemData.categoryId,
      },
    });

    const item = existing || await prisma.item.create({
      data: itemData,
    });
    createdItems.push(item);
    
    // Store items by their characteristics for BOM rules
    if (item.specifications) {
      const specs = item.specifications as any;
      if (specs.doorType) {
        itemsMap[`door_${specs.doorType}`] = item;
      }
      if (specs.machineType) {
        itemsMap[`machine_${specs.machineType}`] = item;
      }
      if (specs.controlType) {
        itemsMap[`controller_${specs.controlType}`] = item;
      }
    }
  }
  console.log(`✅ Created ${createdItems.length} items`);

  // Create supplier listings for items
  console.log("\n🏪 Creating supplier listings...");
  
  // Verify trader profiles exist before creating listings
  if (!trader1.traderProfile) {
    throw new Error("Trader 1 profile not found. Cannot create supplier listings.");
  }
  if (!trader2.traderProfile) {
    throw new Error("Trader 2 profile not found. Cannot create supplier listings.");
  }

  const supplierListings = [
    // Trader 1 listings
    { item: createdItems[0], supplier: trader1.traderProfile, price: 45000, stock: 15 },
    { item: createdItems[1], supplier: trader1.traderProfile, price: 28000, stock: 25 },
    { item: createdItems[3], supplier: trader1.traderProfile, price: 25000, stock: 30 },
    { item: createdItems[4], supplier: trader1.traderProfile, price: 15000, stock: 50 },
    { item: createdItems[5], supplier: trader1.traderProfile, price: 18000, stock: 20 },
    { item: createdItems[7], supplier: trader1.traderProfile, price: 150, stock: 500 },
    { item: createdItems[9], supplier: trader1.traderProfile, price: 200, stock: 300 },
    // Trader 2 listings
    { item: createdItems[2], supplier: trader2.traderProfile, price: 55000, stock: 10 },
    { item: createdItems[5], supplier: trader2.traderProfile, price: 20000, stock: 15 },
    { item: createdItems[6], supplier: trader2.traderProfile, price: 12000, stock: 35 },
    { item: createdItems[8], supplier: trader2.traderProfile, price: 140, stock: 400 },
    { item: createdItems[9], supplier: trader2.traderProfile, price: 180, stock: 350 },
  ];

  for (const listing of supplierListings) {
    await prisma.supplierListing.upsert({
      where: {
        itemId_supplierId: {
          itemId: listing.item.id,
          supplierId: listing.supplier.id,
        },
      },
      update: {
        minPrice: listing.price,
        maxPrice: listing.price,
        stock: listing.stock,
        status: "ACTIVE",
        leadTimeDays: 7,
      },
      create: {
        supplierId: listing.supplier.id,
        itemId: listing.item.id,
        minPrice: listing.price,
        maxPrice: listing.price,
        stock: listing.stock,
        status: "ACTIVE",
        leadTimeDays: 7,
      },
    });
  }
  console.log(`✅ Created ${supplierListings.length} supplier listings`);

  // ============================================
  // 4. SYSTEM SETTINGS
  // ============================================
  console.log("\n⚙️ Creating system settings...");

  const systemSettings = [
    // Pricing
    {
      key: "commission_rate",
      value: "0.03",
      category: "pricing",
      label: "Commission Rate (%)",
      description: "Platform commission percentage on supplier prices (e.g., 0.03 for 3%)",
    },
    {
      key: "commission_max_cap_egp",
      value: "1000",
      category: "pricing",
      label: "Max Commission Cap (EGP)",
      description: "Maximum commission amount per item unit in EGP",
    },
    {
      key: "tax_rate",
      value: "0.14",
      category: "pricing",
      label: "Tax Rate (VAT %)",
      description: "Value Added Tax rate (e.g., 0.14 for 14% VAT)",
    },
    // Payment/Deposit
    {
      key: "deposit_expiry_hours",
      value: "48",
      category: "payment",
      label: "Deposit Expiry Hours",
      description: "Hours before deposit expires and order is auto-cancelled",
    },
    {
      key: "deposit_large_order_threshold",
      value: "100000",
      category: "payment",
      label: "Large Order Threshold (EGP)",
      description: "Order amount above which deposit is always required",
    },
    {
      key: "deposit_large_order_percentage",
      value: "20",
      category: "payment",
      label: "Large Order Deposit Percentage",
      description: "Deposit percentage for large orders (e.g., 20 for 20%)",
    },
    {
      key: "deposit_medium_order_threshold_min",
      value: "20000",
      category: "payment",
      label: "Medium Order Min Threshold (EGP)",
      description: "Minimum order amount for medium-order deposit rules",
    },
    {
      key: "deposit_medium_order_threshold_max",
      value: "100000",
      category: "payment",
      label: "Medium Order Max Threshold (EGP)",
      description: "Maximum order amount for medium-order deposit rules",
    },
    {
      key: "deposit_medium_order_percentage",
      value: "15",
      category: "payment",
      label: "Medium Order Deposit Percentage",
      description: "Deposit percentage for medium orders for new users (e.g., 15 for 15%)",
    },
    {
      key: "trusted_user_months",
      value: "6",
      category: "payment",
      label: "Trusted User Months",
      description: "Account age in months to be considered trusted user",
    },
    // Orders
    {
      key: "supplier_accept_timeout_minutes",
      value: "30",
      category: "orders",
      label: "Supplier Accept Timeout (Minutes)",
      description: "Time limit for supplier to accept or reject an order assignment",
    },
    {
      key: "order_assignment_mode",
      value: "automatic",
      category: "orders",
      label: "Order Assignment Mode",
      description: "Order assignment mode: 'automatic' or 'manual'",
    },
    // General
    {
      key: "support_email",
      value: "support@elevator-parts.com",
      category: "general",
      label: "Support Email",
      description: "Customer support email address (used in invoices and communications)",
    },
  ];

  for (const setting of systemSettings) {
    await prisma.systemSetting.upsert({
      where: { key: setting.key },
      update: {},
      create: setting,
    });
  }
  console.log(`✅ Created ${systemSettings.length} system settings`);

  // ============================================
  // 5. CMS COMPANY SETTINGS
  // ============================================
  console.log("\n🏢 Creating CMS company settings...");

  const cmsSettings = [
    { key: "site.title", value: "MontraLifts - Elevator Parts Marketplace" },
    { key: "site.description", value: "Your trusted marketplace for elevator spare parts and components" },
    { key: "company.name", value: "MontraLifts" },
    { key: "company.email", value: "info@montralifts.com" },
    { key: "company.phone", value: "+201016180477" },
    { key: "company.address", value: "القاهرة، مصر" },
    { key: "company.logo", value: "/logo.png" },
    { key: "social.whatsapp", value: "201016180477" },
    { key: "social.facebook", value: "https://facebook.com/montralifts" },
    { key: "social.linkedin", value: "https://linkedin.com/company/montralifts" },
  ];

  for (const setting of cmsSettings) {
    await prisma.companySetting.upsert({
      where: { key: setting.key },
      update: {},
      create: setting,
    });
  }
  console.log(`✅ Created ${cmsSettings.length} CMS settings`);

  // ============================================
  // 6. BOM PATTERNS
  // ============================================
  console.log("\n📋 Creating BOM patterns...");

  // Check if BOM pattern exists, if not create it
  let standardBomPattern = await prisma.bomPattern.findFirst({
    where: { name: "Standard Elevator BOM Pattern" },
  });

  if (!standardBomPattern) {
    standardBomPattern = await prisma.bomPattern.create({
      data: {
        name: "Standard Elevator BOM Pattern",
        description: "Standard bill of materials pattern for typical elevator installations",
        isActive: true,
        priority: 1,
      },
    });
  }

  // Create BOM pattern items with selection rules
  const bomPatternItems = [
    {
      patternId: standardBomPattern.id,
      bomCategory: "DOOR" as const,
      label: "Landing Doors",
      productRole: "landing_door",
      quantityFormula: "stops",
      unit: "PCS" as const,
      categoryId: doorsCategory.id,
      sortOrder: 1,
      // Rules: Select door based on doorType specification
      itemSelectionRules: itemsMap.door_AUTOMATIC && itemsMap.door_SEMI_AUTOMATIC ? [
        {
          when: { doorType: "AUTOMATIC" },
          useItemId: itemsMap.door_AUTOMATIC.id,
        },
        {
          when: { doorType: "SEMI_AUTOMATIC" },
          useItemId: itemsMap.door_SEMI_AUTOMATIC.id,
        },
        {
          default: true,
          useItemId: itemsMap.door_AUTOMATIC.id, // Default to automatic
        },
      ] : null,
    },
    {
      patternId: standardBomPattern.id,
      bomCategory: "MACHINE" as const,
      label: "Traction Machine",
      productRole: "traction_machine",
      quantityFormula: "1",
      unit: "SET" as const,
      categoryId: motorsCategory.id,
      sortOrder: 2,
      // Rules: Select motor based on machineType specification
      itemSelectionRules: itemsMap.machine_GEARLESS && itemsMap.machine_GEARED ? [
        {
          when: { machineType: "GEARLESS" },
          useItemId: itemsMap.machine_GEARLESS.id,
        },
        {
          when: { machineType: "GEARED" },
          useItemId: itemsMap.machine_GEARED.id,
        },
        {
          default: true,
          useItemId: itemsMap.machine_GEARED.id, // Default to geared
        },
      ] : null,
    },
    {
      patternId: standardBomPattern.id,
      bomCategory: "CONTROLLER" as const,
      label: "Control Panel",
      productRole: "control_panel",
      quantityFormula: "1",
      unit: "SET" as const,
      categoryId: controlPanelsCategory.id,
      sortOrder: 3,
      // Rules: Select control panel based on controlType specification
      itemSelectionRules: itemsMap.controller_PLC && itemsMap.controller_MICROPROCESSOR ? [
        {
          when: { controlType: "PLC" },
          useItemId: itemsMap.controller_PLC.id,
        },
        {
          when: { controlType: "MICROPROCESSOR" },
          useItemId: itemsMap.controller_MICROPROCESSOR.id,
        },
        {
          default: true,
          useItemId: itemsMap.controller_PLC.id, // Default to PLC
        },
      ] : null,
    },
    {
      patternId: standardBomPattern.id,
      bomCategory: "CABLE" as const,
      label: "Suspension Cables",
      productRole: "suspension_cable",
      quantityFormula: "stops * 2",
      unit: "M" as const,
      categoryId: cablesCategory.id,
      sortOrder: 4,
      // No rules needed - cables are generic
      itemSelectionRules: null,
    },
    {
      patternId: standardBomPattern.id,
      bomCategory: "RAIL" as const,
      label: "Guide Rails",
      productRole: "guide_rail",
      quantityFormula: "stops * 2",
      unit: "M" as const,
      categoryId: railsCategory.id,
      sortOrder: 5,
      // No rules needed - rails are generic
      itemSelectionRules: null,
    },
  ];

  for (const item of bomPatternItems) {
    // Check if BOM pattern item exists
    const existing = await prisma.bomPatternItem.findFirst({
      where: {
        patternId: item.patternId,
        productRole: item.productRole,
      },
    });

    // Prepare data for upsert
    const itemData: any = {
      patternId: item.patternId,
      bomCategory: item.bomCategory,
      label: item.label,
      productRole: item.productRole,
      quantityFormula: item.quantityFormula,
      unit: item.unit,
      categoryId: item.categoryId,
      sortOrder: item.sortOrder,
    };

    // Add itemSelectionRules if they exist
    if (item.itemSelectionRules) {
      itemData.itemSelectionRules = item.itemSelectionRules;
    }

    if (existing) {
      // Update existing item with rules
      await prisma.bomPatternItem.update({
        where: { id: existing.id },
        data: itemData,
      });
    } else {
      // Create new item
      await prisma.bomPatternItem.create({
        data: itemData,
      });
    }
  }
  
  const itemsWithRules = bomPatternItems.filter(item => item.itemSelectionRules !== null).length;
  console.log(`✅ Created BOM pattern with ${bomPatternItems.length} items (${itemsWithRules} with selection rules)`);

  // ============================================
  // 7. CMS SERVICES
  // ============================================
  console.log("\n🛠️ Creating CMS services...");

  const services = [
    {
      title: "Elevator Installation",
      slug: "elevator-installation",
      description: "Professional elevator installation services for residential and commercial buildings. Our expert team ensures safe and efficient installation following international standards.",
      shortDescription: "Professional elevator installation services",
      icon: "🚀",
      image: "https://images.unsplash.com/photo-1581092160562-40aa08e78837?w=800",
      order: 1,
      isActive: true,
      seoTitle: "Elevator Installation Services | MontraLifts",
      seoDescription: "Professional elevator installation services for residential and commercial buildings",
      seoKeywords: "elevator installation, lift installation, elevator services",
    },
    {
      title: "Maintenance & Repair",
      slug: "maintenance-repair",
      description: "Comprehensive maintenance and repair services to keep your elevators running smoothly. Regular inspections, preventive maintenance, and 24/7 emergency support.",
      shortDescription: "Comprehensive maintenance and repair services",
      icon: "🔧",
      image: "https://images.unsplash.com/photo-1581092162384-8987c1d64718?w=800",
      order: 2,
      isActive: true,
      seoTitle: "Elevator Maintenance & Repair | MontraLifts",
      seoDescription: "Comprehensive maintenance and repair services for elevators",
      seoKeywords: "elevator maintenance, lift repair, elevator service",
    },
    {
      title: "Modernization",
      slug: "modernization",
      description: "Upgrade your existing elevators with modern technology. Improve safety, efficiency, and aesthetics with our modernization solutions.",
      shortDescription: "Upgrade your elevators with modern technology",
      icon: "⚡",
      image: "https://images.unsplash.com/photo-1581092918056-0c4c3acd3789?w=800",
      order: 3,
      isActive: true,
      seoTitle: "Elevator Modernization Services | MontraLifts",
      seoDescription: "Upgrade your existing elevators with modern technology",
      seoKeywords: "elevator modernization, lift upgrade, elevator renovation",
    },
    {
      title: "Spare Parts Supply",
      slug: "spare-parts-supply",
      description: "Wide range of genuine elevator spare parts and components. Fast delivery and competitive prices for all major elevator brands.",
      shortDescription: "Genuine elevator spare parts and components",
      icon: "📦",
      image: "https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=800",
      order: 4,
      isActive: true,
      seoTitle: "Elevator Spare Parts Supply | MontraLifts",
      seoDescription: "Wide range of genuine elevator spare parts and components",
      seoKeywords: "elevator parts, lift components, elevator spare parts",
    },
  ];

  for (const service of services) {
    await prisma.service.upsert({
      where: { slug: service.slug },
      update: {},
      create: service,
    });
  }
  console.log(`✅ Created ${services.length} services`);

  // ============================================
  // 8. CMS LIFT TYPES
  // ============================================
  console.log("\n🏢 Creating CMS lift types...");

  const liftTypes = [
    {
      title: "Passenger Elevators",
      slug: "passenger-elevators",
      description: "High-performance passenger elevators designed for residential and commercial buildings. Available in various capacities and speeds to meet your needs.",
      shortDescription: "High-performance passenger elevators",
      icon: "👥",
      image: "https://images.unsplash.com/photo-1581092160562-40aa08e78837?w=800",
      order: 1,
      isActive: true,
      seoTitle: "Passenger Elevators | MontraLifts",
      seoDescription: "High-performance passenger elevators for residential and commercial buildings",
      seoKeywords: "passenger elevator, passenger lift, commercial elevator",
    },
    {
      title: "Freight Elevators",
      slug: "freight-elevators",
      description: "Heavy-duty freight elevators for industrial and commercial use. Designed to handle heavy loads and frequent use in warehouses and factories.",
      shortDescription: "Heavy-duty freight elevators",
      icon: "📦",
      image: "https://images.unsplash.com/photo-1581092918056-0c4c3acd3789?w=800",
      order: 2,
      isActive: true,
      seoTitle: "Freight Elevators | MontraLifts",
      seoDescription: "Heavy-duty freight elevators for industrial and commercial use",
      seoKeywords: "freight elevator, cargo lift, industrial elevator",
    },
    {
      title: "Home Elevators",
      slug: "home-elevators",
      description: "Elegant and compact home elevators perfect for residential use. Add luxury and convenience to your home with our stylish designs.",
      shortDescription: "Elegant and compact home elevators",
      icon: "🏠",
      image: "https://images.unsplash.com/photo-1600607687644-c7171b42498b?w=800",
      order: 3,
      isActive: true,
      seoTitle: "Home Elevators | MontraLifts",
      seoDescription: "Elegant and compact home elevators for residential use",
      seoKeywords: "home elevator, residential lift, domestic elevator",
    },
    {
      title: "Hospital Elevators",
      slug: "hospital-elevators",
      description: "Specialized hospital elevators designed for medical facilities. Features include smooth operation, large capacity, and advanced safety systems.",
      shortDescription: "Specialized elevators for medical facilities",
      icon: "🏥",
      image: "https://images.unsplash.com/photo-1581092162384-8987c1d64718?w=800",
      order: 4,
      isActive: true,
      seoTitle: "Hospital Elevators | MontraLifts",
      seoDescription: "Specialized hospital elevators for medical facilities",
      seoKeywords: "hospital elevator, medical lift, healthcare elevator",
    },
  ];

  for (const liftType of liftTypes) {
    await prisma.liftType.upsert({
      where: { slug: liftType.slug },
      update: {},
      create: liftType,
    });
  }
  console.log(`✅ Created ${liftTypes.length} lift types`);

  // ============================================
  // 9. CMS BLOG POSTS
  // ============================================
  console.log("\n📝 Creating CMS blog posts...");

  const blogPosts = [
    {
      title: "Understanding Elevator Safety Standards",
      slug: "understanding-elevator-safety-standards",
      content: `
# Understanding Elevator Safety Standards

Elevator safety is paramount in the industry. This comprehensive guide covers all the essential safety standards and regulations that govern elevator installation and maintenance.

## Key Safety Standards

1. **EN 81 Series** - European elevator safety standards
2. **ASME A17.1** - American elevator safety code
3. **ISO 8100** - International elevator safety standards

## Regular Maintenance

Regular maintenance is crucial for elevator safety. Our team follows strict protocols to ensure your elevators meet all safety requirements.

## Emergency Procedures

Understanding emergency procedures can save lives. Always know how to use the emergency phone and alarm system in your elevator.
      `.trim(),
      excerpt: "A comprehensive guide to elevator safety standards and regulations",
      featuredImage: "https://images.unsplash.com/photo-1581092160562-40aa08e78837?w=800",
      author: "MontraLifts Team",
      tags: ["Safety", "Standards", "Maintenance"],
      published: true,
      publishedAt: new Date(),
      order: 1,
      seoTitle: "Understanding Elevator Safety Standards | MontraLifts Blog",
      seoDescription: "A comprehensive guide to elevator safety standards and regulations",
      seoKeywords: "elevator safety, safety standards, elevator regulations",
    },
    {
      title: "Modern Elevator Technology Trends",
      slug: "modern-elevator-technology-trends",
      content: `
# Modern Elevator Technology Trends

The elevator industry is constantly evolving with new technologies. Here are the latest trends shaping the future of vertical transportation.

## Smart Elevators

IoT-enabled elevators that can predict maintenance needs and optimize performance.

## Energy Efficiency

Modern elevators are designed to consume less energy while maintaining high performance.

## Destination Control Systems

Advanced destination control systems reduce wait times and improve user experience.
      `.trim(),
      excerpt: "Explore the latest technology trends in the elevator industry",
      featuredImage: "https://images.unsplash.com/photo-1581092918056-0c4c3acd3789?w=800",
      author: "MontraLifts Team",
      tags: ["Technology", "Innovation", "Trends"],
      published: true,
      publishedAt: new Date(),
      order: 2,
      seoTitle: "Modern Elevator Technology Trends | MontraLifts Blog",
      seoDescription: "Explore the latest technology trends in the elevator industry",
      seoKeywords: "elevator technology, smart elevators, elevator innovation",
    },
    {
      title: "Choosing the Right Elevator for Your Building",
      slug: "choosing-right-elevator",
      content: `
# Choosing the Right Elevator for Your Building

Selecting the right elevator is crucial for your building's functionality and efficiency. This guide helps you make an informed decision.

## Factors to Consider

1. **Building Type** - Residential, commercial, or industrial
2. **Traffic Volume** - Expected number of users
3. **Building Height** - Number of floors
4. **Budget** - Initial cost and maintenance expenses

## Types of Elevators

- Passenger elevators
- Freight elevators
- Home elevators
- Hospital elevators

## Maintenance Requirements

Consider long-term maintenance costs when choosing an elevator system.
      `.trim(),
      excerpt: "A guide to help you choose the right elevator for your building",
      featuredImage: "https://images.unsplash.com/photo-1600607687644-c7171b42498b?w=800",
      author: "MontraLifts Team",
      tags: ["Guide", "Selection", "Building"],
      published: true,
      publishedAt: new Date(),
      order: 3,
      seoTitle: "Choosing the Right Elevator for Your Building | MontraLifts Blog",
      seoDescription: "A guide to help you choose the right elevator for your building",
      seoKeywords: "choose elevator, elevator selection, building elevator",
    },
  ];

  for (const post of blogPosts) {
    await prisma.blogPost.upsert({
      where: { slug: post.slug },
      update: {},
      create: {
        ...post,
        tags: post.tags as any,
      },
    });
  }
  console.log(`✅ Created ${blogPosts.length} blog posts`);

  // ============================================
  // 10. CMS PORTFOLIO PROJECTS
  // ============================================
  console.log("\n🎨 Creating CMS portfolio projects...");

  const portfolioProjects = [
    {
      title: "Luxury Residential Complex - New Cairo",
      slug: "luxury-residential-complex-new-cairo",
      description: "Complete elevator installation for a luxury residential complex in New Cairo. Installed 8 passenger elevators with modern destination control systems.",
      shortDescription: "8 passenger elevators for luxury residential complex",
      location: "New Cairo, Egypt",
      image: "https://images.unsplash.com/photo-1600607687644-c7171b42498b?w=800",
      gallery: [
        "https://images.unsplash.com/photo-1581092160562-40aa08e78837?w=800",
        "https://images.unsplash.com/photo-1581092918056-0c4c3acd3789?w=800",
      ],
      elevatorType: "Passenger Elevators",
      details: {
        elevatorsCount: 8,
        capacity: "1000kg",
        speed: "1.5 m/s",
        floors: 20,
        completionDate: "2024-01-15",
      },
      order: 1,
      isActive: true,
      seoTitle: "Luxury Residential Complex Elevator Project | MontraLifts",
      seoDescription: "Complete elevator installation for luxury residential complex",
      seoKeywords: "residential elevator, luxury elevator, elevator project",
    },
    {
      title: "Commercial Tower - Downtown Cairo",
      slug: "commercial-tower-downtown-cairo",
      description: "Modernization project for a 30-story commercial tower. Upgraded 12 elevators with energy-efficient systems and smart destination control.",
      shortDescription: "Modernization of 12 elevators in commercial tower",
      location: "Downtown Cairo, Egypt",
      image: "https://images.unsplash.com/photo-1581092918056-0c4c3acd3789?w=800",
      gallery: [
        "https://images.unsplash.com/photo-1581092162384-8987c1d64718?w=800",
        "https://images.unsplash.com/photo-1600607687644-c7171b42498b?w=800",
      ],
      elevatorType: "Passenger Elevators",
      details: {
        elevatorsCount: 12,
        capacity: "1600kg",
        speed: "2.5 m/s",
        floors: 30,
        completionDate: "2024-03-20",
      },
      order: 2,
      isActive: true,
      seoTitle: "Commercial Tower Elevator Modernization | MontraLifts",
      seoDescription: "Modernization project for commercial tower elevators",
      seoKeywords: "commercial elevator, elevator modernization, office elevator",
    },
    {
      title: "Hospital Elevator Installation - Alexandria",
      slug: "hospital-elevator-alexandria",
      description: "Specialized hospital elevator installation with advanced safety features and smooth operation for patient transport.",
      shortDescription: "Specialized hospital elevators with advanced safety",
      location: "Alexandria, Egypt",
      image: "https://images.unsplash.com/photo-1581092162384-8987c1d64718?w=800",
      gallery: [
        "https://images.unsplash.com/photo-1581092160562-40aa08e78837?w=800",
      ],
      elevatorType: "Hospital Elevators",
      details: {
        elevatorsCount: 6,
        capacity: "2000kg",
        speed: "1.0 m/s",
        floors: 8,
        completionDate: "2024-02-10",
      },
      order: 3,
      isActive: true,
      seoTitle: "Hospital Elevator Installation | MontraLifts",
      seoDescription: "Specialized hospital elevator installation with advanced safety",
      seoKeywords: "hospital elevator, medical lift, healthcare elevator",
    },
  ];

  for (const project of portfolioProjects) {
    await prisma.portfolioProject.upsert({
      where: { slug: project.slug },
      update: {},
      create: {
        ...project,
        gallery: project.gallery as any,
        details: project.details as any,
      },
    });
  }
  console.log(`✅ Created ${portfolioProjects.length} portfolio projects`);

  // ============================================
  // 11. CMS CLIENTS
  // ============================================
  console.log("\n👥 Creating CMS clients...");

  const clients = [
    {
      name: "Emaar Misr",
      logo: "https://images.unsplash.com/photo-1560179707-f14e90ef3623?w=200",
      website: "https://emaarmisr.com",
      order: 1,
      isActive: true,
    },
    {
      name: "SODIC",
      logo: "https://images.unsplash.com/photo-1560179707-f14e90ef3623?w=200",
      website: "https://sodic.com",
      order: 2,
      isActive: true,
    },
    {
      name: "Palm Hills",
      logo: "https://images.unsplash.com/photo-1560179707-f14e90ef3623?w=200",
      website: "https://palmhills.com",
      order: 3,
      isActive: true,
    },
    {
      name: "Talaat Moustafa Group",
      logo: "https://images.unsplash.com/photo-1560179707-f14e90ef3623?w=200",
      website: "https://tmg.com.eg",
      order: 4,
      isActive: true,
    },
    {
      name: "Orascom Development",
      logo: "https://images.unsplash.com/photo-1560179707-f14e90ef3623?w=200",
      website: "https://orascomdh.com",
      order: 5,
      isActive: true,
    },
  ];

  for (const client of clients) {
    const existing = await prisma.client.findFirst({
      where: { name: client.name },
    });
    if (existing) {
      await prisma.client.update({
        where: { id: existing.id },
        data: client,
      });
    } else {
      await prisma.client.create({
        data: client,
      });
    }
  }
  console.log(`✅ Created ${clients.length} clients`);

  // ============================================
  // 12. CMS HERO SECTION
  // ============================================
  console.log("\n🎯 Creating CMS hero section...");

  const heroSection = {
    slogan: "Elevate Your Building Experience",
    description: "Your trusted partner for premium elevator solutions, installation, and maintenance services across Egypt.",
    bannerImage: "https://images.unsplash.com/photo-1581092160562-40aa08e78837?w=1200",
    ctaText: "Explore Our Services",
    ctaUrl: "/services",
    isActive: true,
  };

  // Check if hero section exists, if not create it
  const existingHero = await prisma.heroSection.findFirst();
  if (!existingHero) {
    await prisma.heroSection.create({
      data: heroSection,
    });
    console.log("✅ Created hero section");
  } else {
    await prisma.heroSection.update({
      where: { id: existingHero.id },
      data: heroSection,
    });
    console.log("✅ Updated hero section");
  }

  // ============================================
  // 13. CMS MARKETPLACE SETTINGS
  // ============================================
  console.log("\n🛒 Creating CMS marketplace settings...");

  // Get some item IDs for featured products (use first few items)
  const featuredItemIds = createdItems.slice(0, 6).map(item => item.id);

  const marketplaceSettings = {
    featuredProductsIds: featuredItemIds,
    bestSellerCategoryId: motorsCategory.id,
    newArrivalsCount: 6,
    showMarketplaceSection: true,
    marketplaceCta: "Browse All Products",
  };

  // Check if marketplace settings exist, if not create it
  const existingMarketplace = await prisma.marketplaceSetting.findFirst();
  if (!existingMarketplace) {
    await prisma.marketplaceSetting.create({
      data: {
        ...marketplaceSettings,
        featuredProductsIds: marketplaceSettings.featuredProductsIds as any,
      },
    });
    console.log("✅ Created marketplace settings");
  } else {
    await prisma.marketplaceSetting.update({
      where: { id: existingMarketplace.id },
      data: {
        ...marketplaceSettings,
        featuredProductsIds: marketplaceSettings.featuredProductsIds as any,
      },
    });
    console.log("✅ Updated marketplace settings");
  }

  // ============================================
  // 14. CMS FAQs
  // ============================================
  console.log("\n❓ Creating CMS FAQs...");

  const faqs = [
    {
      question: "What types of elevators do you offer?",
      answer: "We offer a wide range of elevators including passenger elevators, freight elevators, home elevators, and hospital elevators. Each type is designed to meet specific needs and requirements.",
      category: "General",
      order: 1,
      isActive: true,
    },
    {
      question: "How long does elevator installation take?",
      answer: "Installation time varies depending on the type and complexity of the elevator. Typically, a standard passenger elevator installation takes 4-8 weeks from start to completion.",
      category: "Installation",
      order: 2,
      isActive: true,
    },
    {
      question: "Do you provide maintenance services?",
      answer: "Yes, we provide comprehensive maintenance and repair services. Our maintenance plans include regular inspections, preventive maintenance, and 24/7 emergency support.",
      category: "Maintenance",
      order: 3,
      isActive: true,
    },
    {
      question: "What safety standards do you follow?",
      answer: "We strictly adhere to international safety standards including EN 81, ASME A17.1, and ISO 8100. All our installations and maintenance work comply with these rigorous safety requirements.",
      category: "Safety",
      order: 4,
      isActive: true,
    },
    {
      question: "Can you modernize existing elevators?",
      answer: "Absolutely! We offer comprehensive modernization services to upgrade your existing elevators with modern technology, improving safety, efficiency, and aesthetics.",
      category: "Modernization",
      order: 5,
      isActive: true,
    },
    {
      question: "Do you supply spare parts?",
      answer: "Yes, we have a wide range of genuine elevator spare parts and components. We stock parts for all major elevator brands and offer fast delivery.",
      category: "Parts",
      order: 6,
      isActive: true,
    },
  ];

  for (const faq of faqs) {
    const existing = await prisma.fAQ.findFirst({
      where: { question: faq.question },
    });
    if (existing) {
      await prisma.fAQ.update({
        where: { id: existing.id },
        data: faq,
      });
    } else {
      await prisma.fAQ.create({
        data: faq,
      });
    }
  }
  console.log(`✅ Created ${faqs.length} FAQs`);

  // ============================================
  // SUMMARY
  // ============================================
  console.log("\n" + "=".repeat(50));
  console.log("✅ Database seeding completed successfully!");
  console.log("=".repeat(50));
  console.log("\n📊 Summary:");
  console.log(`   👥 Users: 1 Admin, 2 Traders, 1 Customer`);
  console.log(`   📁 Categories: 6 main + 6 subcategories`);
  console.log(`   📦 Items: ${createdItems.length}`);
  console.log(`   🏪 Supplier Listings: ${supplierListings.length}`);
  console.log(`   ⚙️ System Settings: ${systemSettings.length}`);
  console.log(`   🏢 CMS Company Settings: ${cmsSettings.length}`);
  console.log(`   📋 BOM Patterns: 1 pattern with ${bomPatternItems.length} items`);
  console.log(`   🛠️ Services: ${services.length}`);
  console.log(`   🏢 Lift Types: ${liftTypes.length}`);
  console.log(`   📝 Blog Posts: ${blogPosts.length}`);
  console.log(`   🎨 Portfolio Projects: ${portfolioProjects.length}`);
  console.log(`   👥 Clients: ${clients.length}`);
  console.log(`   🎯 Hero Section: 1`);
  console.log(`   🛒 Marketplace Settings: 1`);
  console.log(`   ❓ FAQs: ${faqs.length}`);
  console.log("\n🔑 Credentials:");
  console.log("   Admin: admin@montralifts.com / Admin@123");
  console.log("   Trader 1: trader1@elevatorparts.com / trader123");
  console.log("   Trader 2: trader2@elevatorparts.com / trader123");
  console.log("   Customer: customer@elevatorparts.com / customer123");
  
  console.log("\n📦 Sample Item IDs (for testing orders):");
  for (let i = 0; i < Math.min(5, createdItems.length); i++) {
    console.log(`   ${i + 1}. ${createdItems[i].name} (${createdItems[i].sku}): ${createdItems[i].id}`);
  }
  console.log("\n");
}

main()
  .catch((e) => {
    console.error("❌ Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
