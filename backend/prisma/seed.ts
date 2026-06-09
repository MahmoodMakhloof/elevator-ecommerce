import { PrismaClient } from "@prisma/client";
import * as bcrypt from "bcrypt";
import { applyImages } from "./seed-images";
import { seedFinancials } from "./seed-financials";

const prisma = new PrismaClient();

async function main() {
  console.log("🌱 Starting comprehensive database seeding...\n");

  // ============================================
  // 1. USERS (1 Admin, 2 Traders, 1 Customer)
  // ============================================
  console.log("👥 Creating users...");

  // Admin User (Main)
  const adminPassword = await bcrypt.hash("Admin@123", 10);
  const admin = await prisma.user.upsert({
    where: { email: "admin@montralift.com" },
    update: { password: adminPassword, isActive: true },
    create: {
      email: "admin@montralift.com",
      password: adminPassword,
      name: "Admin User",
      phone: "+201234567890",
      role: "ADMIN",
      isActive: true,
    },
  });
  console.log("✅ Admin created:", admin.email);

  // Legacy Admin User (for backward compatibility)
  const legacyAdminPassword = await bcrypt.hash("admin123", 10);
  const legacyAdmin = await prisma.user.upsert({
    where: { email: "admin@elevatorparts.com" },
    update: { password: legacyAdminPassword, isActive: true },
    create: {
      email: "admin@elevatorparts.com",
      password: legacyAdminPassword,
      name: "Legacy Admin User",
      phone: "+201234567890",
      role: "ADMIN",
      isActive: true,
    },
  });
  console.log("✅ Legacy Admin created:", legacyAdmin.email);

  // Helper function to create traders
  const createTrader = async (data: {
    email: string;
    name: string;
    companyName: string;
    companySlug: string;
    description: string;
    descriptionAr: string;
    phone: string;
    city: string;
    governorate: string;
  }) => {
    const password = await bcrypt.hash("trader123", 10);
    let trader = await prisma.user.upsert({
      where: { email: data.email },
      update: { password, isActive: true },
      create: {
        email: data.email,
        password,
        name: data.name,
        phone: data.phone,
        role: "TRADER",
        isActive: true,
        traderProfile: {
          create: {
            companyName: data.companyName,
            companySlug: data.companySlug,
            description: data.description,
            descriptionAr: data.descriptionAr,
            phone: data.phone,
            city: data.city,
            governorate: data.governorate,
            country: "Egypt",
            isVerified: true,
            isActive: true,
          },
        },
      },
      include: { traderProfile: true },
    });

    if (!trader.traderProfile) {
      trader = await prisma.user.findUniqueOrThrow({
        where: { email: data.email },
        include: { traderProfile: true },
      });
    }
    return trader;
  };

  // Trader 1 - Ahmed Elevator Supplies (Cairo)
  const trader1 = await createTrader({
    email: "trader1@elevatorparts.com",
    name: "Ahmed Elevator Supplies",
    companyName: "Ahmed Elevator Supplies Co.",
    companySlug: "ahmed-elevator-supplies",
    description: "Leading supplier of elevator spare parts and components. Specializing in motors and control systems.",
    descriptionAr: "مورد رائد لقطع غيار المصاعد والمكونات. متخصص في المحركات وأنظمة التحكم.",
    phone: "+201234567891",
    city: "Cairo",
    governorate: "Cairo",
  });
  console.log("✅ Trader 1 created:", trader1.email);

  // Trader 2 - Mohamed Elevator Solutions (Alexandria)
  const trader2 = await createTrader({
    email: "trader2@elevatorparts.com",
    name: "Mohamed Elevator Solutions",
    companyName: "Mohamed Elevator Solutions",
    companySlug: "mohamed-elevator-solutions",
    description: "Premium elevator components and systems. Expert in door systems and safety equipment.",
    descriptionAr: "مكونات وأنظمة مصاعد فاخرة. خبير في أنظمة الأبواب ومعدات السلامة.",
    phone: "+201234567892",
    city: "Alexandria",
    governorate: "Alexandria",
  });
  console.log("✅ Trader 2 created:", trader2.email);

  // Trader 3 - Nile Elevator Parts (Giza)
  const trader3 = await createTrader({
    email: "trader3@elevatorparts.com",
    name: "Nile Elevator Parts",
    companyName: "Nile Elevator Parts & Services",
    companySlug: "nile-elevator-parts",
    description: "Comprehensive elevator parts supplier. Specializing in cables, ropes, and mechanical components.",
    descriptionAr: "مورد شامل لقطع غيار المصاعد. متخصص في الكابلات والحبال والمكونات الميكانيكية.",
    phone: "+201234567893",
    city: "Giza",
    governorate: "Giza",
  });
  console.log("✅ Trader 3 created:", trader3.email);

  // Trader 4 - Delta Lift Components (Mansoura)
  const trader4 = await createTrader({
    email: "trader4@elevatorparts.com",
    name: "Delta Lift Components",
    companyName: "Delta Lift Components Ltd.",
    companySlug: "delta-lift-components",
    description: "Quality elevator components at competitive prices. Focus on buttons, panels, and electrical parts.",
    descriptionAr: "مكونات مصاعد عالية الجودة بأسعار تنافسية. التركيز على الأزرار واللوحات والأجزاء الكهربائية.",
    phone: "+201234567894",
    city: "Mansoura",
    governorate: "Dakahlia",
  });
  console.log("✅ Trader 4 created:", trader4.email);

  // Trader 5 - Pharaoh Elevators Trading (Luxor)
  const trader5 = await createTrader({
    email: "trader5@elevatorparts.com",
    name: "Pharaoh Elevators Trading",
    companyName: "Pharaoh Elevators Trading Co.",
    companySlug: "pharaoh-elevators-trading",
    description: "Import and distribution of international elevator brands. Complete solutions provider.",
    descriptionAr: "استيراد وتوزيع ماركات المصاعد العالمية. مزود حلول شاملة.",
    phone: "+201234567895",
    city: "Luxor",
    governorate: "Luxor",
  });
  console.log("✅ Trader 5 created:", trader5.email);

  // Trader - Elevator Parts Co. (for backward compatibility)
  const trader = await createTrader({
    email: "trader@elevatorparts.com",
    name: "Elevator Parts Co.",
    companyName: "Elevator Parts Co.",
    companySlug: "elevator-parts-co",
    description: "Leading supplier of elevator spare parts and components.",
    descriptionAr: "مورد رائد لقطع غيار المصاعد والمكونات.",
    phone: "+201234567896",
    city: "Cairo",
    governorate: "Cairo",
  });
  console.log("✅ Trader (legacy) created:", trader.email);

  // Customer
  const customerPassword = await bcrypt.hash("customer123", 10);
  const customer = await prisma.user.upsert({
    where: { email: "customer@elevatorparts.com" },
    update: { password: customerPassword, isActive: true },
    create: {
      email: "customer@elevatorparts.com",
      password: customerPassword,
      name: "Test Customer",
      phone: "+201234567896",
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

  const safetyEquipmentCategory = await prisma.category.upsert({
    where: { slug: "safety-equipment" },
    update: {},
    create: {
      name: "Safety Equipment",
      nameAr: "معدات السلامة",
      slug: "safety-equipment",
      description: "Elevator safety equipment and devices",
      descriptionAr: "معدات وأجهزة سلامة المصاعد",
      isActive: true,
      order: 6,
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
      order: 7,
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

  console.log("✅ Categories created (7 main + 6 subcategories)");

  // ============================================
  // 3. ITEMS (Products)
  // ============================================
  console.log("\n📦 Creating items...");

  const items = [
    // ========== MOTORS (Gearless) ==========
    {
      name: "Kone Gearless Motor 1000kg",
      nameAr: "محرك كوني بدون تروس 1000 كجم",
      description: "High-efficiency Kone gearless motor for 1000kg capacity elevators with energy-saving features",
      descriptionAr: "محرك كوني بدون تروس عالي الكفاءة للمصاعد بسعة 1000 كجم مع ميزات توفير الطاقة",
      categoryId: gearlessMotors.id,
      brand: "Kone",
      specifications: { machineType: "GEARLESS", capacity: 1000, speed: 1.5, power: "7.5kW", origin: "ITALY" },
      images: ["https://images.unsplash.com/photo-1581092918056-0c4c3acd3789?w=800"],
    },
    {
      name: "Otis Gearless Motor 1600kg",
      nameAr: "محرك أوتيس بدون تروس 1600 كجم",
      description: "Premium Otis gearless motor for high-capacity elevators up to 1600kg",
      descriptionAr: "محرك أوتيس بدون تروس فاخر للمصاعد عالية السعة حتى 1600 كجم",
      categoryId: gearlessMotors.id,
      brand: "Otis",
      specifications: { machineType: "GEARLESS", capacity: 1600, speed: 2.0, power: "11kW", origin: "EUROPE" },
      images: ["https://images.unsplash.com/photo-1581092918056-0c4c3acd3789?w=800"],
    },
    {
      name: "Schindler Gearless Motor 800kg",
      nameAr: "محرك شيندلر بدون تروس 800 كجم",
      description: "Compact Schindler gearless motor ideal for residential buildings, 800kg capacity",
      descriptionAr: "محرك شيندلر بدون تروس مدمج مثالي للمباني السكنية، سعة 800 كجم",
      categoryId: gearlessMotors.id,
      brand: "Schindler",
      specifications: { machineType: "GEARLESS", capacity: 800, speed: 1.0, power: "5.5kW", origin: "EUROPE" },
      images: ["https://images.unsplash.com/photo-1581092918056-0c4c3acd3789?w=800"],
    },
    {
      name: "Mitsubishi Gearless Motor 2000kg",
      nameAr: "محرك ميتسوبيشي بدون تروس 2000 كجم",
      description: "Heavy-duty Mitsubishi gearless motor for commercial applications, 2000kg capacity",
      descriptionAr: "محرك ميتسوبيشي بدون تروس للخدمة الشاقة للتطبيقات التجارية، سعة 2000 كجم",
      categoryId: gearlessMotors.id,
      brand: "Mitsubishi",
      specifications: { machineType: "GEARLESS", capacity: 2000, speed: 2.5, power: "15kW", origin: "JAPAN" },
      images: ["https://images.unsplash.com/photo-1581092918056-0c4c3acd3789?w=800"],
    },
    
    // ========== MOTORS (Geared) ==========
    {
      name: "Mitsubishi Geared Motor 630kg",
      nameAr: "محرك ميتسوبيشي بتروس 630 كجم",
      description: "Reliable Mitsubishi geared motor for 630kg capacity elevators",
      descriptionAr: "محرك ميتسوبيشي بتروس موثوق للمصاعد بسعة 630 كجم",
      categoryId: gearedMotors.id,
      brand: "Mitsubishi",
      specifications: { machineType: "GEARED", capacity: 630, speed: 1.0, power: "5.5kW", origin: "CHINA" },
      images: ["https://images.unsplash.com/photo-1581092160607-ee22621dd758?w=800"],
    },
    {
      name: "ThyssenKrupp Geared Motor 1000kg",
      nameAr: "محرك تيسين كروب بتروس 1000 كجم",
      description: "German-engineered geared motor with superior durability, 1000kg capacity",
      descriptionAr: "محرك بتروس ألماني الصنع ذو متانة فائقة، سعة 1000 كجم",
      categoryId: gearedMotors.id,
      brand: "ThyssenKrupp",
      specifications: { machineType: "GEARED", capacity: 1000, speed: 1.5, power: "7.5kW", origin: "GERMANY" },
      images: ["https://images.unsplash.com/photo-1581092160607-ee22621dd758?w=800"],
    },
    {
      name: "Generic Geared Motor 450kg",
      nameAr: "محرك عام بتروس 450 كجم",
      description: "Budget-friendly geared motor for small residential elevators, 450kg capacity",
      descriptionAr: "محرك بتروس اقتصادي للمصاعد السكنية الصغيرة، سعة 450 كجم",
      categoryId: gearedMotors.id,
      brand: "Generic",
      specifications: { machineType: "GEARED", capacity: 450, speed: 0.63, power: "4kW", origin: "CHINA" },
      images: ["https://images.unsplash.com/photo-1581092160607-ee22621dd758?w=800"],
    },

    // ========== DOORS (Automatic) ==========
    {
      name: "Schindler Automatic Door 900mm",
      nameAr: "باب شيندلر أوتوماتيك 900 مم",
      description: "Full automatic Schindler door system with infrared sensors and safety edge",
      descriptionAr: "نظام باب شيندلر أوتوماتيك كامل مع مستشعرات الأشعة تحت الحمراء وحافة السلامة",
      categoryId: automaticDoors.id,
      brand: "Schindler",
      specifications: { doorType: "AUTOMATIC", width: "900mm", height: "2100mm", material: "Stainless Steel", origin: "EUROPE" },
      images: ["https://images.unsplash.com/photo-1600607687644-c7171b42498b?w=800"],
    },
    {
      name: "Kone Automatic Door 1000mm",
      nameAr: "باب كوني أوتوماتيك 1000 مم",
      description: "Wide Kone automatic door system for commercial buildings with high traffic",
      descriptionAr: "نظام باب كوني أوتوماتيك واسع للمباني التجارية ذات الحركة العالية",
      categoryId: automaticDoors.id,
      brand: "Kone",
      specifications: { doorType: "AUTOMATIC", width: "1000mm", height: "2200mm", material: "Stainless Steel", origin: "ITALY" },
      images: ["https://images.unsplash.com/photo-1600607687644-c7171b42498b?w=800"],
    },
    {
      name: "Otis Automatic Door 800mm",
      nameAr: "باب أوتيس أوتوماتيك 800 مم",
      description: "Standard Otis automatic door for residential and light commercial use",
      descriptionAr: "باب أوتيس أوتوماتيك قياسي للاستخدام السكني والتجاري الخفيف",
      categoryId: automaticDoors.id,
      brand: "Otis",
      specifications: { doorType: "AUTOMATIC", width: "800mm", height: "2000mm", material: "Painted Steel", origin: "USA" },
      images: ["https://images.unsplash.com/photo-1600607687644-c7171b42498b?w=800"],
    },
    {
      name: "Selcom Automatic Door 1200mm",
      nameAr: "باب سيلكوم أوتوماتيك 1200 مم",
      description: "Extra-wide Selcom automatic door for freight elevators and accessibility",
      descriptionAr: "باب سيلكوم أوتوماتيك عريض جداً لمصاعد الشحن وسهولة الوصول",
      categoryId: automaticDoors.id,
      brand: "Selcom",
      specifications: { doorType: "AUTOMATIC", width: "1200mm", height: "2400mm", material: "Stainless Steel", origin: "ITALY" },
      images: ["https://images.unsplash.com/photo-1600607687644-c7171b42498b?w=800"],
    },

    // ========== DOORS (Semi-Automatic) ==========
    {
      name: "Semi-Auto Door System 800mm",
      nameAr: "نظام باب نصف أوتوماتيك 800 مم",
      description: "Complete semi-automatic door system with manual opening, automatic closing",
      descriptionAr: "نظام باب نصف أوتوماتيك كامل مع فتح يدوي وإغلاق أوتوماتيكي",
      categoryId: semiAutomaticDoors.id,
      brand: "Generic",
      specifications: { doorType: "SEMI_AUTOMATIC", width: "800mm", height: "2000mm", material: "Painted Steel", origin: "TURKEY" },
      images: ["https://images.unsplash.com/photo-1586023492125-27b2c045efd7?w=800"],
    },
    {
      name: "Semi-Auto Door System 700mm",
      nameAr: "نظام باب نصف أوتوماتيك 700 مم",
      description: "Compact semi-automatic door for small residential elevators",
      descriptionAr: "باب نصف أوتوماتيك مدمج للمصاعد السكنية الصغيرة",
      categoryId: semiAutomaticDoors.id,
      brand: "Generic",
      specifications: { doorType: "SEMI_AUTOMATIC", width: "700mm", height: "2000mm", material: "Steel", origin: "CHINA" },
      images: ["https://images.unsplash.com/photo-1586023492125-27b2c045efd7?w=800"],
    },

    // ========== CONTROL PANELS (PLC) ==========
    {
      name: "Siemens PLC Panel 20 Floors",
      nameAr: "لوحة تحكم سيمنز PLC 20 طابق",
      description: "Advanced Siemens PLC elevator control system for up to 20 floors with voice announcement",
      descriptionAr: "نظام تحكم سيمنز PLC متقدم للمصاعد حتى 20 طابق مع الإعلان الصوتي",
      categoryId: plcPanels.id,
      brand: "Siemens",
      specifications: { controlType: "PLC", floors: 20, features: ["Voice Announcement", "Energy Saving", "Fire Return"], voltage: "380V" },
      images: ["https://images.unsplash.com/photo-1581092160562-40aa08e78837?w=800"],
    },
    {
      name: "Schneider PLC Panel 30 Floors",
      nameAr: "لوحة تحكم شنايدر PLC 30 طابق",
      description: "Premium Schneider PLC system for high-rise buildings up to 30 floors",
      descriptionAr: "نظام شنايدر PLC فاخر للمباني الشاهقة حتى 30 طابق",
      categoryId: plcPanels.id,
      brand: "Schneider",
      specifications: { controlType: "PLC", floors: 30, features: ["Touch Screen", "Remote Monitoring", "Energy Management"], voltage: "380V" },
      images: ["https://images.unsplash.com/photo-1581092160562-40aa08e78837?w=800"],
    },
    {
      name: "Mitsubishi PLC Panel 15 Floors",
      nameAr: "لوحة تحكم ميتسوبيشي PLC 15 طابق",
      description: "Reliable Mitsubishi PLC control panel for mid-rise buildings",
      descriptionAr: "لوحة تحكم ميتسوبيشي PLC موثوقة للمباني متوسطة الارتفاع",
      categoryId: plcPanels.id,
      brand: "Mitsubishi",
      specifications: { controlType: "PLC", floors: 15, features: ["LCD Display", "Group Control", "Fire Mode"], voltage: "380V" },
      images: ["https://images.unsplash.com/photo-1581092160562-40aa08e78837?w=800"],
    },

    // ========== CONTROL PANELS (Microprocessor) ==========
    {
      name: "Monarch Microprocessor Panel 10 Floors",
      nameAr: "لوحة تحكم مونارك ميكروبروسيسور 10 طوابق",
      description: "Standard Monarch microprocessor control panel for elevators up to 10 floors",
      descriptionAr: "لوحة تحكم مونارك ميكروبروسيسور قياسية للمصاعد حتى 10 طوابق",
      categoryId: microprocessorPanels.id,
      brand: "Monarch",
      specifications: { controlType: "MICROPROCESSOR", floors: 10, features: ["Basic Display", "Emergency Stop"], voltage: "220V" },
      images: ["https://images.unsplash.com/photo-1581092162384-8987c1d64718?w=800"],
    },
    {
      name: "Generic Microprocessor Panel 8 Floors",
      nameAr: "لوحة تحكم عامة ميكروبروسيسور 8 طوابق",
      description: "Budget-friendly microprocessor panel for small residential buildings",
      descriptionAr: "لوحة ميكروبروسيسور اقتصادية للمباني السكنية الصغيرة",
      categoryId: microprocessorPanels.id,
      brand: "Generic",
      specifications: { controlType: "MICROPROCESSOR", floors: 8, features: ["LED Display", "Overload Protection"], voltage: "220V" },
      images: ["https://images.unsplash.com/photo-1581092162384-8987c1d64718?w=800"],
    },
    {
      name: "Dewhurst Microprocessor Panel 12 Floors",
      nameAr: "لوحة تحكم ديهيرست ميكروبروسيسور 12 طابق",
      description: "UK-made Dewhurst microprocessor panel with enhanced safety features",
      descriptionAr: "لوحة ديهيرست ميكروبروسيسور بريطانية الصنع مع ميزات سلامة محسّنة",
      categoryId: microprocessorPanels.id,
      brand: "Dewhurst",
      specifications: { controlType: "MICROPROCESSOR", floors: 12, features: ["Safety Circuit", "Emergency Lighting"], voltage: "220V" },
      images: ["https://images.unsplash.com/photo-1581092162384-8987c1d64718?w=800"],
    },

    // ========== CABLES ==========
    {
      name: "Steel Suspension Cable 12mm",
      nameAr: "كابل تعليق فولاذي 12 مم",
      description: "High-tensile steel suspension cable, 12mm diameter, for heavy-duty applications",
      descriptionAr: "كابل تعليق فولاذي عالي الشد، قطر 12 مم، للتطبيقات الشاقة",
      categoryId: cablesCategory.id,
      brand: "Gustav Wolf",
      specifications: { diameter: "12mm", material: "Steel", tensileStrength: "1960 MPa", unit: "meter" },
      images: ["https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=800"],
    },
    {
      name: "Steel Suspension Cable 10mm",
      nameAr: "كابل تعليق فولاذي 10 مم",
      description: "Standard steel suspension cable, 10mm diameter, for medium-duty elevators",
      descriptionAr: "كابل تعليق فولاذي قياسي، قطر 10 مم، للمصاعد متوسطة الحمل",
      categoryId: cablesCategory.id,
      brand: "Generic",
      specifications: { diameter: "10mm", material: "Steel", tensileStrength: "1770 MPa", unit: "meter" },
      images: ["https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=800"],
    },
    {
      name: "Steel Suspension Cable 8mm",
      nameAr: "كابل تعليق فولاذي 8 مم",
      description: "Light-duty steel suspension cable, 8mm diameter, for residential elevators",
      descriptionAr: "كابل تعليق فولاذي خفيف، قطر 8 مم، للمصاعد السكنية",
      categoryId: cablesCategory.id,
      brand: "Generic",
      specifications: { diameter: "8mm", material: "Steel", tensileStrength: "1570 MPa", unit: "meter" },
      images: ["https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=800"],
    },
    {
      name: "Traveling Cable 24 Core",
      nameAr: "كابل متحرك 24 نواة",
      description: "24-core traveling cable for elevator car to controller communication",
      descriptionAr: "كابل متحرك 24 نواة لاتصال عربة المصعد بوحدة التحكم",
      categoryId: cablesCategory.id,
      brand: "Draka",
      specifications: { cores: 24, diameter: "18mm", material: "Copper", unit: "meter" },
      images: ["https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=800"],
    },
    {
      name: "Compensation Chain 5kg/m",
      nameAr: "سلسلة تعويض 5 كجم/متر",
      description: "Compensation chain for high-speed elevators, 5kg per meter",
      descriptionAr: "سلسلة تعويض للمصاعد عالية السرعة، 5 كجم لكل متر",
      categoryId: cablesCategory.id,
      brand: "Generic",
      specifications: { weight: "5kg/m", material: "Steel", maxSpeed: "4m/s", unit: "meter" },
      images: ["https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=800"],
    },

    // ========== RAILS ==========
    {
      name: "Guide Rail T89 Standard",
      nameAr: "قضيب توجيه T89 قياسي",
      description: "Standard T89 guide rail for elevator cars and counterweights, 5-meter length",
      descriptionAr: "قضيب توجيه T89 قياسي لعربات المصاعد والأوزان الموازنة، طول 5 متر",
      categoryId: railsCategory.id,
      brand: "Fermator",
      specifications: { type: "T89", material: "Steel", length: "5000mm", weight: "8.5 kg/m" },
      images: ["https://images.unsplash.com/photo-1581092162384-8987c1d64718?w=800"],
    },
    {
      name: "Guide Rail T70 Light",
      nameAr: "قضيب توجيه T70 خفيف",
      description: "Lightweight T70 guide rail for residential elevators and low-speed applications",
      descriptionAr: "قضيب توجيه T70 خفيف الوزن للمصاعد السكنية والتطبيقات منخفضة السرعة",
      categoryId: railsCategory.id,
      brand: "Generic",
      specifications: { type: "T70", material: "Steel", length: "5000mm", weight: "6.5 kg/m" },
      images: ["https://images.unsplash.com/photo-1581092162384-8987c1d64718?w=800"],
    },
    {
      name: "Guide Rail T127 Heavy-Duty",
      nameAr: "قضيب توجيه T127 للخدمة الشاقة",
      description: "Heavy-duty T127 guide rail for high-speed and freight elevators",
      descriptionAr: "قضيب توجيه T127 للخدمة الشاقة للمصاعد عالية السرعة ومصاعد الشحن",
      categoryId: railsCategory.id,
      brand: "ThyssenKrupp",
      specifications: { type: "T127", material: "Steel", length: "5000mm", weight: "15.6 kg/m" },
      images: ["https://images.unsplash.com/photo-1581092162384-8987c1d64718?w=800"],
    },
    {
      name: "Rail Brackets T89 Set",
      nameAr: "طقم حوامل قضيب T89",
      description: "Complete bracket set for T89 guide rails, includes bolts and fishplates",
      descriptionAr: "طقم حوامل كامل لقضبان التوجيه T89، يشمل البراغي والصفائح",
      categoryId: railsCategory.id,
      brand: "Generic",
      specifications: { compatibleWith: "T89", material: "Steel", quantity: "10 brackets per set" },
      images: ["https://images.unsplash.com/photo-1581092162384-8987c1d64718?w=800"],
    },

    // ========== SAFETY EQUIPMENT ==========
    {
      name: "Progressive Safety Gear",
      nameAr: "جهاز أمان تدريجي",
      description: "Progressive safety gear for gradual stopping, suitable for speeds up to 1m/s",
      descriptionAr: "جهاز أمان تدريجي للتوقف التدريجي، مناسب للسرعات حتى 1 م/ث",
      categoryId: safetyEquipmentCategory.id,
      brand: "Wittur",
      specifications: { type: "Progressive", maxSpeed: "1 m/s", capacity: "1600kg" },
      images: ["https://images.unsplash.com/photo-1581092160562-40aa08e78837?w=800"],
    },
    {
      name: "Instantaneous Safety Gear",
      nameAr: "جهاز أمان فوري",
      description: "Instantaneous safety gear for immediate stopping in emergencies",
      descriptionAr: "جهاز أمان فوري للتوقف الفوري في حالات الطوارئ",
      categoryId: safetyEquipmentCategory.id,
      brand: "Dynatech",
      specifications: { type: "Instantaneous", maxSpeed: "0.63 m/s", capacity: "1000kg" },
      images: ["https://images.unsplash.com/photo-1581092160562-40aa08e78837?w=800"],
    },
    {
      name: "Overspeed Governor",
      nameAr: "منظم السرعة الزائدة",
      description: "Mechanical overspeed governor with adjustable trip speed",
      descriptionAr: "منظم ميكانيكي للسرعة الزائدة مع سرعة تفعيل قابلة للتعديل",
      categoryId: safetyEquipmentCategory.id,
      brand: "Fermator",
      specifications: { type: "Mechanical", tripSpeed: "Adjustable", maxSpeed: "2.5 m/s" },
      images: ["https://images.unsplash.com/photo-1581092160562-40aa08e78837?w=800"],
    },
    {
      name: "Buffer Oil Type 1000kg",
      nameAr: "مخمد زيتي 1000 كجم",
      description: "Hydraulic oil buffer for smooth deceleration, 1000kg capacity",
      descriptionAr: "مخمد زيتي هيدروليكي للتباطؤ السلس، سعة 1000 كجم",
      categoryId: safetyEquipmentCategory.id,
      brand: "Wittur",
      specifications: { type: "Oil", capacity: "1000kg", stroke: "400mm" },
      images: ["https://images.unsplash.com/photo-1581092160562-40aa08e78837?w=800"],
    },
    {
      name: "Buffer Spring Type 630kg",
      nameAr: "مخمد نابضي 630 كجم",
      description: "Spring buffer for low-speed elevators, 630kg capacity",
      descriptionAr: "مخمد نابضي للمصاعد منخفضة السرعة، سعة 630 كجم",
      categoryId: safetyEquipmentCategory.id,
      brand: "Generic",
      specifications: { type: "Spring", capacity: "630kg", maxSpeed: "1 m/s" },
      images: ["https://images.unsplash.com/photo-1581092160562-40aa08e78837?w=800"],
    },

    // ========== ACCESSORIES ==========
    {
      name: "Car Operating Panel Stainless Steel",
      nameAr: "لوحة تشغيل العربة ستانلس ستيل",
      description: "Premium stainless steel car operating panel with LCD display and Braille buttons",
      descriptionAr: "لوحة تشغيل العربة ستانلس ستيل فاخرة مع شاشة LCD وأزرار بطريقة برايل",
      categoryId: accessoriesCategory.id,
      brand: "Schindler",
      specifications: { material: "Stainless Steel", display: "LCD", buttons: "20 floors" },
      images: ["https://images.unsplash.com/photo-1581092162384-8987c1d64718?w=800"],
    },
    {
      name: "Landing Operating Panel",
      nameAr: "لوحة تشغيل الطابق",
      description: "Standard landing operating panel with up/down buttons and floor indicator",
      descriptionAr: "لوحة تشغيل الطابق قياسية مع أزرار صعود/هبوط ومؤشر الطابق",
      categoryId: accessoriesCategory.id,
      brand: "Generic",
      specifications: { material: "Plastic", display: "LED", buttons: "Up/Down" },
      images: ["https://images.unsplash.com/photo-1581092162384-8987c1d64718?w=800"],
    },
    {
      name: "Emergency Alarm Bell",
      nameAr: "جرس إنذار الطوارئ",
      description: "Loud emergency alarm bell for elevator car, 90dB output",
      descriptionAr: "جرس إنذار طوارئ عالي الصوت لعربة المصعد، خرج 90 ديسيبل",
      categoryId: accessoriesCategory.id,
      brand: "Generic",
      specifications: { volume: "90dB", voltage: "24V DC", type: "Bell" },
      images: ["https://images.unsplash.com/photo-1581092162384-8987c1d64718?w=800"],
    },
    {
      name: "Position Encoder",
      nameAr: "مشفر الموضع",
      description: "High-precision position encoder for accurate floor leveling",
      descriptionAr: "مشفر موضع عالي الدقة لتسوية الطابق الدقيقة",
      categoryId: accessoriesCategory.id,
      brand: "Leine & Linde",
      specifications: { resolution: "1024 PPR", voltage: "24V DC", accuracy: "±0.5mm" },
      images: ["https://images.unsplash.com/photo-1581092162384-8987c1d64718?w=800"],
    },
    {
      name: "Door Operator VVVF",
      nameAr: "مشغل الباب VVVF",
      description: "Variable voltage variable frequency door operator for smooth operation",
      descriptionAr: "مشغل باب بجهد وتردد متغيرين لتشغيل سلس",
      categoryId: accessoriesCategory.id,
      brand: "Selcom",
      specifications: { type: "VVVF", power: "370W", speed: "Adjustable" },
      images: ["https://images.unsplash.com/photo-1581092162384-8987c1d64718?w=800"],
    },
    {
      name: "Light Curtain Safety Device",
      nameAr: "جهاز أمان الستارة الضوئية",
      description: "Infrared light curtain for door safety detection",
      descriptionAr: "ستارة ضوئية بالأشعة تحت الحمراء لاكتشاف سلامة الباب",
      categoryId: accessoriesCategory.id,
      brand: "Wittur",
      specifications: { beams: 32, height: "1800mm", range: "3m" },
      images: ["https://images.unsplash.com/photo-1581092162384-8987c1d64718?w=800"],
    },
    {
      name: "ARD (Automatic Rescue Device)",
      nameAr: "جهاز الإنقاذ الأوتوماتيكي",
      description: "Automatic rescue device to bring car to nearest floor during power failure",
      descriptionAr: "جهاز إنقاذ أوتوماتيكي لإحضار العربة إلى أقرب طابق أثناء انقطاع التيار",
      categoryId: accessoriesCategory.id,
      brand: "Ziehl-Abegg",
      specifications: { voltage: "24V DC", batteryCapacity: "100Ah", trips: "Up to 20" },
      images: ["https://images.unsplash.com/photo-1581092162384-8987c1d64718?w=800"],
    },
    {
      name: "Floor Indicator LED Display",
      nameAr: "شاشة LED مؤشر الطابق",
      description: "Large LED floor indicator for car and landing",
      descriptionAr: "مؤشر طابق LED كبير للعربة والطابق",
      categoryId: accessoriesCategory.id,
      brand: "Generic",
      specifications: { size: "3 inch", color: "Red", voltage: "24V DC" },
      images: ["https://images.unsplash.com/photo-1581092162384-8987c1d64718?w=800"],
    },
    {
      name: "Counterweight Guide Shoe",
      nameAr: "حذاء توجيه الوزن الموازن",
      description: "Polyurethane guide shoes for counterweight, low noise and smooth operation",
      descriptionAr: "أحذية توجيه بوليوريثان للوزن الموازن، ضوضاء منخفضة وتشغيل سلس",
      categoryId: accessoriesCategory.id,
      brand: "Generic",
      specifications: { material: "Polyurethane", rail: "T89/T70", quantity: "4 per set" },
      images: ["https://images.unsplash.com/photo-1581092162384-8987c1d64718?w=800"],
    },
    {
      name: "Car Top Inspection Box",
      nameAr: "صندوق فحص سطح العربة",
      description: "Car top inspection station with emergency stop and directional control",
      descriptionAr: "محطة فحص سطح العربة مع إيقاف الطوارئ والتحكم الاتجاهي",
      categoryId: accessoriesCategory.id,
      brand: "Generic",
      specifications: { voltage: "24V DC", controls: "Up/Down/Stop", emergencyStop: "Yes" },
      images: ["https://images.unsplash.com/photo-1581092162384-8987c1d64718?w=800"],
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

    // Add default dimensions for new items
    const itemDataWithDimensions = {
      ...itemData,
      length: 30, // cm (default dimension)
      width: 30,   // cm (default dimension)
      height: 30, // cm (default dimension)
      weight: 1,  // kg (default weight)
    };

    const item = existing || await prisma.item.create({
      data: itemDataWithDimensions,
    });
    
    // Update existing items with dimensions if missing
    if (existing && (existing.length === null || existing.width === null || existing.height === null || existing.weight === null)) {
      await prisma.item.update({
        where: { id: existing.id },
        data: {
          length: existing.length ?? 30,
          width: existing.width ?? 30,
          height: existing.height ?? 30,
          weight: existing.weight ?? 1,
        },
      });
    }
    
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
  const traders = [trader1, trader2, trader3, trader4, trader5];
  for (const trader of traders) {
    if (!trader.traderProfile) {
      throw new Error(`Trader profile not found for ${trader.email}. Cannot create supplier listings.`);
    }
  }

  // Comprehensive supplier listings - distribute items across all 5 traders
  // Each item should have 2-4 suppliers for competition
  const supplierListings = [
    // Motors - Gearless
    { item: createdItems[0], supplier: trader1.traderProfile!, price: 45000, stock: 15 },
    { item: createdItems[0], supplier: trader2.traderProfile!, price: 46500, stock: 12 },
    { item: createdItems[0], supplier: trader5.traderProfile!, price: 44000, stock: 20 },
    
    { item: createdItems[1], supplier: trader1.traderProfile!, price: 55000, stock: 10 },
    { item: createdItems[1], supplier: trader3.traderProfile!, price: 53000, stock: 8 },
    { item: createdItems[1], supplier: trader5.traderProfile!, price: 56000, stock: 15 },
    
    { item: createdItems[2], supplier: trader2.traderProfile!, price: 35000, stock: 20 },
    { item: createdItems[2], supplier: trader3.traderProfile!, price: 34500, stock: 25 },
    { item: createdItems[2], supplier: trader4.traderProfile!, price: 36000, stock: 18 },
    
    { item: createdItems[3], supplier: trader1.traderProfile!, price: 75000, stock: 5 },
    { item: createdItems[3], supplier: trader5.traderProfile!, price: 73000, stock: 8 },
    
    // Motors - Geared
    { item: createdItems[4], supplier: trader2.traderProfile!, price: 28000, stock: 25 },
    { item: createdItems[4], supplier: trader3.traderProfile!, price: 27500, stock: 30 },
    { item: createdItems[4], supplier: trader4.traderProfile!, price: 29000, stock: 20 },
    
    { item: createdItems[5], supplier: trader1.traderProfile!, price: 42000, stock: 12 },
    { item: createdItems[5], supplier: trader3.traderProfile!, price: 41000, stock: 15 },
    { item: createdItems[5], supplier: trader5.traderProfile!, price: 43500, stock: 10 },
    
    { item: createdItems[6], supplier: trader2.traderProfile!, price: 18000, stock: 40 },
    { item: createdItems[6], supplier: trader4.traderProfile!, price: 17500, stock: 45 },
    
    // Doors - Automatic
    { item: createdItems[7], supplier: trader2.traderProfile!, price: 25000, stock: 30 },
    { item: createdItems[7], supplier: trader3.traderProfile!, price: 24500, stock: 35 },
    { item: createdItems[7], supplier: trader5.traderProfile!, price: 26000, stock: 25 },
    
    { item: createdItems[8], supplier: trader1.traderProfile!, price: 28000, stock: 20 },
    { item: createdItems[8], supplier: trader2.traderProfile!, price: 27500, stock: 25 },
    { item: createdItems[8], supplier: trader4.traderProfile!, price: 29000, stock: 18 },
    
    { item: createdItems[9], supplier: trader2.traderProfile!, price: 22000, stock: 28 },
    { item: createdItems[9], supplier: trader3.traderProfile!, price: 21500, stock: 32 },
    { item: createdItems[9], supplier: trader5.traderProfile!, price: 23000, stock: 24 },
    
    { item: createdItems[10], supplier: trader1.traderProfile!, price: 35000, stock: 10 },
    { item: createdItems[10], supplier: trader5.traderProfile!, price: 34000, stock: 12 },
    
    // Doors - Semi-Automatic
    { item: createdItems[11], supplier: trader3.traderProfile!, price: 12000, stock: 50 },
    { item: createdItems[11], supplier: trader4.traderProfile!, price: 11500, stock: 55 },
    { item: createdItems[11], supplier: trader5.traderProfile!, price: 12500, stock: 45 },
    
    { item: createdItems[12], supplier: trader2.traderProfile!, price: 9500, stock: 60 },
    { item: createdItems[12], supplier: trader3.traderProfile!, price: 9000, stock: 70 },
    { item: createdItems[12], supplier: trader4.traderProfile!, price: 10000, stock: 50 },
    
    // Control Panels - PLC
    { item: createdItems[13], supplier: trader1.traderProfile!, price: 18000, stock: 20 },
    { item: createdItems[13], supplier: trader2.traderProfile!, price: 17500, stock: 25 },
    { item: createdItems[13], supplier: trader5.traderProfile!, price: 19000, stock: 15 },
    
    { item: createdItems[14], supplier: trader1.traderProfile!, price: 25000, stock: 10 },
    { item: createdItems[14], supplier: trader5.traderProfile!, price: 24000, stock: 12 },
    
    { item: createdItems[15], supplier: trader2.traderProfile!, price: 20000, stock: 18 },
    { item: createdItems[15], supplier: trader3.traderProfile!, price: 19500, stock: 20 },
    
    // Control Panels - Microprocessor
    { item: createdItems[16], supplier: trader3.traderProfile!, price: 12000, stock: 35 },
    { item: createdItems[16], supplier: trader4.traderProfile!, price: 11500, stock: 40 },
    { item: createdItems[16], supplier: trader5.traderProfile!, price: 12500, stock: 30 },
    
    { item: createdItems[17], supplier: trader2.traderProfile!, price: 8500, stock: 45 },
    { item: createdItems[17], supplier: trader3.traderProfile!, price: 8000, stock: 50 },
    { item: createdItems[17], supplier: trader4.traderProfile!, price: 9000, stock: 40 },
    
    { item: createdItems[18], supplier: trader1.traderProfile!, price: 14000, stock: 25 },
    { item: createdItems[18], supplier: trader4.traderProfile!, price: 13500, stock: 30 },
    
    // Cables
    { item: createdItems[19], supplier: trader1.traderProfile!, price: 150, stock: 500 },
    { item: createdItems[19], supplier: trader3.traderProfile!, price: 145, stock: 600 },
    { item: createdItems[19], supplier: trader4.traderProfile!, price: 155, stock: 450 },
    
    { item: createdItems[20], supplier: trader1.traderProfile!, price: 120, stock: 600 },
    { item: createdItems[20], supplier: trader2.traderProfile!, price: 115, stock: 700 },
    { item: createdItems[20], supplier: trader3.traderProfile!, price: 125, stock: 550 },
    
    { item: createdItems[21], supplier: trader2.traderProfile!, price: 95, stock: 800 },
    { item: createdItems[21], supplier: trader3.traderProfile!, price: 90, stock: 900 },
    { item: createdItems[21], supplier: trader4.traderProfile!, price: 100, stock: 750 },
    
    { item: createdItems[22], supplier: trader1.traderProfile!, price: 85, stock: 400 },
    { item: createdItems[22], supplier: trader4.traderProfile!, price: 80, stock: 450 },
    { item: createdItems[22], supplier: trader5.traderProfile!, price: 88, stock: 380 },
    
    { item: createdItems[23], supplier: trader2.traderProfile!, price: 200, stock: 300 },
    { item: createdItems[23], supplier: trader3.traderProfile!, price: 195, stock: 350 },
    
    // Rails
    { item: createdItems[24], supplier: trader1.traderProfile!, price: 4500, stock: 100 },
    { item: createdItems[24], supplier: trader3.traderProfile!, price: 4300, stock: 120 },
    { item: createdItems[24], supplier: trader4.traderProfile!, price: 4600, stock: 90 },
    
    { item: createdItems[25], supplier: trader2.traderProfile!, price: 3500, stock: 150 },
    { item: createdItems[25], supplier: trader3.traderProfile!, price: 3400, stock: 160 },
    { item: createdItems[25], supplier: trader5.traderProfile!, price: 3600, stock: 140 },
    
    { item: createdItems[26], supplier: trader1.traderProfile!, price: 7500, stock: 60 },
    { item: createdItems[26], supplier: trader5.traderProfile!, price: 7300, stock: 70 },
    
    { item: createdItems[27], supplier: trader3.traderProfile!, price: 450, stock: 200 },
    { item: createdItems[27], supplier: trader4.traderProfile!, price: 430, stock: 220 },
    
    // Safety Equipment
    { item: createdItems[28], supplier: trader1.traderProfile!, price: 8500, stock: 25 },
    { item: createdItems[28], supplier: trader2.traderProfile!, price: 8300, stock: 30 },
    { item: createdItems[28], supplier: trader5.traderProfile!, price: 8700, stock: 22 },
    
    { item: createdItems[29], supplier: trader2.traderProfile!, price: 6500, stock: 35 },
    { item: createdItems[29], supplier: trader3.traderProfile!, price: 6300, stock: 40 },
    
    { item: createdItems[30], supplier: trader1.traderProfile!, price: 5500, stock: 30 },
    { item: createdItems[30], supplier: trader4.traderProfile!, price: 5300, stock: 35 },
    { item: createdItems[30], supplier: trader5.traderProfile!, price: 5700, stock: 28 },
    
    { item: createdItems[31], supplier: trader2.traderProfile!, price: 12000, stock: 18 },
    { item: createdItems[31], supplier: trader3.traderProfile!, price: 11800, stock: 20 },
    
    { item: createdItems[32], supplier: trader3.traderProfile!, price: 4500, stock: 50 },
    { item: createdItems[32], supplier: trader4.traderProfile!, price: 4300, stock: 55 },
    { item: createdItems[32], supplier: trader5.traderProfile!, price: 4600, stock: 45 },
    
    // Accessories
    { item: createdItems[33], supplier: trader1.traderProfile!, price: 3500, stock: 40 },
    { item: createdItems[33], supplier: trader2.traderProfile!, price: 3400, stock: 45 },
    { item: createdItems[33], supplier: trader5.traderProfile!, price: 3600, stock: 38 },
    
    { item: createdItems[34], supplier: trader3.traderProfile!, price: 850, stock: 100 },
    { item: createdItems[34], supplier: trader4.traderProfile!, price: 820, stock: 110 },
    
    { item: createdItems[35], supplier: trader2.traderProfile!, price: 450, stock: 150 },
    { item: createdItems[35], supplier: trader3.traderProfile!, price: 430, stock: 160 },
    { item: createdItems[35], supplier: trader4.traderProfile!, price: 460, stock: 140 },
    
    { item: createdItems[36], supplier: trader1.traderProfile!, price: 2800, stock: 35 },
    { item: createdItems[36], supplier: trader5.traderProfile!, price: 2700, stock: 40 },
    
    { item: createdItems[37], supplier: trader2.traderProfile!, price: 4500, stock: 30 },
    { item: createdItems[37], supplier: trader3.traderProfile!, price: 4400, stock: 32 },
    { item: createdItems[37], supplier: trader5.traderProfile!, price: 4600, stock: 28 },
    
    { item: createdItems[38], supplier: trader1.traderProfile!, price: 3200, stock: 25 },
    { item: createdItems[38], supplier: trader2.traderProfile!, price: 3100, stock: 28 },
    
    { item: createdItems[39], supplier: trader3.traderProfile!, price: 15000, stock: 12 },
    { item: createdItems[39], supplier: trader4.traderProfile!, price: 14500, stock: 15 },
    { item: createdItems[39], supplier: trader5.traderProfile!, price: 15500, stock: 10 },
    
    { item: createdItems[40], supplier: trader4.traderProfile!, price: 750, stock: 80 },
    { item: createdItems[40], supplier: trader5.traderProfile!, price: 730, stock: 85 },
    
    { item: createdItems[41], supplier: trader2.traderProfile!, price: 1200, stock: 60 },
    { item: createdItems[41], supplier: trader3.traderProfile!, price: 1150, stock: 65 },
    { item: createdItems[41], supplier: trader4.traderProfile!, price: 1250, stock: 55 },
    
    { item: createdItems[42], supplier: trader1.traderProfile!, price: 2500, stock: 35 },
    { item: createdItems[42], supplier: trader4.traderProfile!, price: 2400, stock: 40 },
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
        supplierPrice: listing.price,
        stock: listing.stock,
        status: "ACTIVE",
        leadTimeDays: 7,
      },
      create: {
        supplierId: listing.supplier.id,
        itemId: listing.item.id,
        supplierPrice: listing.price,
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
    // ========== PRICING SETTINGS ==========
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
      key: "minimum_margin_rate",
      value: "0.01",
      category: "pricing",
      label: "Minimum Margin Rate (%)",
      description: "Minimum margin rate to ensure selling price is always greater than supplier price (e.g., 0.01 for 1%)",
    },
    {
      key: "platform_commission_rate",
      value: "0.025",
      category: "pricing",
      label: "Platform Commission Rate (Project Offers)",
      description: "Commission percentage added to supplier prices in project offers (e.g., 0.025 = 2.5%). This markup is hidden from traders and shown only to clients.",
    },
    
    // ========== ASSIGNMENT PRIORITY SETTINGS ==========
    {
      key: "assignment_availability_weight",
      value: "50",
      category: "assignment",
      label: "Assignment Availability Weight (%)",
      description: "Weight for availability score in trader assignment (0-100). Higher means availability is more important.",
    },
    {
      key: "assignment_distance_weight",
      value: "30",
      category: "assignment",
      label: "Assignment Distance Weight (%)",
      description: "Weight for distance score in trader assignment (0-100). Higher means proximity is more important.",
    },
    {
      key: "assignment_price_weight",
      value: "20",
      category: "assignment",
      label: "Assignment Price Weight (%)",
      description: "Weight for price score in trader assignment (0-100). Higher means lower price is more important.",
    },
    
    // ========== AVAILABILITY CALCULATION SETTINGS ==========
    {
      key: "availability_acceptance_weight",
      value: "40",
      category: "assignment",
      label: "Availability Acceptance Rate Weight (%)",
      description: "Weight for acceptance rate in availability calculation (0-100). Acceptances / total assignments.",
    },
    {
      key: "availability_stock_weight",
      value: "30",
      category: "assignment",
      label: "Availability Stock Weight (%)",
      description: "Weight for stock availability in availability calculation (0-100). Current stock / max historical stock.",
    },
    {
      key: "availability_completion_weight",
      value: "30",
      category: "assignment",
      label: "Availability Completion Rate Weight (%)",
      description: "Weight for completion rate in availability calculation (0-100). Delivered / accepted orders.",
    },
    
    // ========== SHIPPING SETTINGS ==========
    {
      key: "shipping_base_cost",
      value: "20",
      category: "shipping",
      label: "Base Shipping Cost (EGP)",
      description: "Base shipping cost applied to all orders",
    },
    {
      key: "shipping_per_km_rate",
      value: "0.5",
      category: "shipping",
      label: "Shipping Cost Per Kilometer (EGP/km)",
      description: "Cost per kilometer for distance-based shipping calculation",
    },
    {
      key: "shipping_per_volume_rate",
      value: "0.01",
      category: "shipping",
      label: "Shipping Cost Per Volume (EGP/cm³)",
      description: "Cost per cubic centimeter for volume-based shipping calculation",
    },
    {
      key: "shipping_per_weight_rate",
      value: "5",
      category: "shipping",
      label: "Shipping Cost Per Weight (EGP/kg)",
      description: "Cost per kilogram for weight-based shipping calculation",
    },
    {
      key: "shipping_max_cost",
      value: "500",
      category: "shipping",
      label: "Maximum Shipping Cost (EGP)",
      description: "Maximum shipping cost cap (prevents excessive charges)",
    },
    
    // ========== GENERAL SETTINGS ==========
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
    { key: "site.title", value: "MontraLift - Elevator Parts Marketplace" },
    { key: "site.description", value: "Your trusted marketplace for elevator spare parts and components" },
    { key: "company.name", value: "MontraLift" },
    { key: "company.email", value: "info@montralift.com" },
    { key: "company.phone", value: "+201016180477" },
    { key: "company.address", value: "القاهرة، مصر" },
    { key: "company.logo", value: "/logo.png" },
    { key: "social.whatsapp", value: "201016180477" },
    { key: "social.facebook", value: "https://facebook.com/montralift" },
    { key: "social.linkedin", value: "https://linkedin.com/company/montralift" },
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
      seoTitle: "Elevator Installation Services | MontraLift",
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
      seoTitle: "Elevator Maintenance & Repair | MontraLift",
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
      seoTitle: "Elevator Modernization Services | MontraLift",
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
      seoTitle: "Elevator Spare Parts Supply | MontraLift",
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
      seoTitle: "Passenger Elevators | MontraLift",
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
      seoTitle: "Freight Elevators | MontraLift",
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
      seoTitle: "Home Elevators | MontraLift",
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
      seoTitle: "Hospital Elevators | MontraLift",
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
      author: "MontraLift Team",
      tags: ["Safety", "Standards", "Maintenance"],
      published: true,
      publishedAt: new Date(),
      order: 1,
      seoTitle: "Understanding Elevator Safety Standards | MontraLift Blog",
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
      author: "MontraLift Team",
      tags: ["Technology", "Innovation", "Trends"],
      published: true,
      publishedAt: new Date(),
      order: 2,
      seoTitle: "Modern Elevator Technology Trends | MontraLift Blog",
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
      author: "MontraLift Team",
      tags: ["Guide", "Selection", "Building"],
      published: true,
      publishedAt: new Date(),
      order: 3,
      seoTitle: "Choosing the Right Elevator for Your Building | MontraLift Blog",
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
      seoTitle: "Luxury Residential Complex Elevator Project | MontraLift",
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
      seoTitle: "Commercial Tower Elevator Modernization | MontraLift",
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
      seoTitle: "Hospital Elevator Installation | MontraLift",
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
  // 13. EGYPT GOVERNORATES / SECTIONS
  // ============================================
  console.log("\n📍 Seeding Egypt governorates/sections...");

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
    console.log('   ✓ Created Egypt country');
  } else {
    console.log('   ✓ Egypt country already exists');
  }

  // Create or update sections
  let sectionsCreated = 0;
  let sectionsUpdated = 0;

  for (const gov of egyptGovernorates) {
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
      sectionsUpdated++;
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
      sectionsCreated++;
    }
  }
  console.log(`✅ Created ${sectionsCreated} sections, Updated ${sectionsUpdated} sections (Total: ${egyptGovernorates.length})`);

  // ============================================
  // 14. TRADER PICKUP SECTIONS
  // ============================================
  console.log("\n🏪 Setting trader pickup sections...");

  const sections = await prisma.section.findMany({
    where: { isActive: true, countryId: egypt.id },
    orderBy: { name: 'asc' },
  });

  const defaultSection = sections.find((s) => s.name === 'Cairo') || sections[0];
  
  // Map trader governorates to sections
  const traderSectionMap: Record<string, string> = {
    'Cairo': 'Cairo',
    'Alexandria': 'Alexandria',
    'Giza': 'Giza',
    'Dakahlia': 'Dakahlia',
    'Luxor': 'Luxor',
  };

  const allTraders = [trader1, trader2, trader3, trader4, trader5, trader];
  let pickupSectionsSet = 0;

  for (const trader of allTraders) {
    if (!trader.traderProfile) continue;

    const governorate = trader.traderProfile.governorate;
    if (!governorate) continue;

    // Find section by governorate name
    let pickupSection = sections.find((s) => s.name === governorate);
    if (!pickupSection && traderSectionMap[governorate]) {
      pickupSection = sections.find((s) => s.name === traderSectionMap[governorate]);
    }
    if (!pickupSection) {
      pickupSection = defaultSection;
    }

    // Update trader with pickupSectionId if not set
    if (!trader.traderProfile.pickupSectionId && pickupSection) {
      await prisma.traderProfile.update({
        where: { id: trader.traderProfile.id },
        data: { pickupSectionId: pickupSection.id },
      });
      pickupSectionsSet++;
      
      // Also create TraderSection relationship if not exists
      const existingTraderSection = await prisma.traderSection.findFirst({
        where: {
          traderId: trader.traderProfile.id,
          sectionId: pickupSection.id,
        },
      });
      
      if (!existingTraderSection) {
        await prisma.traderSection.create({
          data: {
            traderId: trader.traderProfile.id,
            sectionId: pickupSection.id,
          },
        });
      }
    }
  }
  console.log(`✅ Set pickup sections for ${pickupSectionsSet} traders`);

  // ============================================
  // REAL IMAGES (categories, products, company logos/covers)
  // ============================================
  await applyImages(prisma);

  // ============================================
  // DEMO ORDERS / INVOICES / RETURNS / COMMISSION LEDGER
  // ============================================
  await seedFinancials(prisma);

  // ============================================
  // SUMMARY
  // ============================================
  console.log("\n" + "=".repeat(50));
  console.log("✅ Database seeding completed successfully!");
  console.log("=".repeat(50));
  console.log("\n📊 Summary:");
  console.log(`   👥 Users: 1 Admin, 5 Traders, 1 Customer`);
  console.log(`   📁 Categories: 7 main + 6 subcategories`);
  console.log(`   📦 Items: ${createdItems.length}`);
  console.log(`   🏪 Supplier Listings: ${supplierListings.length}`);
  console.log(`   ⚙️ System Settings: ${systemSettings.length}`);
  console.log(`   📍 Sections: ${sectionsCreated + sectionsUpdated} governorates`);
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
  console.log("   Admin: admin@montralift.com / Admin@123");
  console.log("   Trader 1 (Cairo): trader1@elevatorparts.com / trader123");
  console.log("   Trader 2 (Alexandria): trader2@elevatorparts.com / trader123");
  console.log("   Trader 3 (Giza): trader3@elevatorparts.com / trader123");
  console.log("   Trader 4 (Mansoura): trader4@elevatorparts.com / trader123");
  console.log("   Trader 5 (Luxor): trader5@elevatorparts.com / trader123");
  console.log("   Customer: customer@elevatorparts.com / customer123");
  
  console.log("\n📦 Sample Item IDs (for testing orders):");
  const sampleIndices = [0, 4, 7, 13, 19, 24, 28, 33]; // Motors, Doors, Control, Cables, Rails, Safety, Accessories
  for (let i = 0; i < Math.min(8, sampleIndices.length); i++) {
    const idx = sampleIndices[i];
    if (idx < createdItems.length) {
      console.log(`   ${i + 1}. ${createdItems[idx].name}: ${createdItems[idx].id}`);
    }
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
