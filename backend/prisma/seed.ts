import { PrismaClient } from "@prisma/client";
import * as bcrypt from "bcrypt";

const prisma = new PrismaClient();

async function main() {
  // Create admin user for production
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

  console.log("✅ Admin user created/updated:", admin.email);

  // Create legacy admin user
  const legacyAdminPassword = await bcrypt.hash("admin123", 10);

  const legacyAdmin = await prisma.user.upsert({
    where: { email: "admin@elevatorparts.com" },
    update: {},
    create: {
      email: "admin@elevatorparts.com",
      password: legacyAdminPassword,
      name: "System Administrator",
      phone: "+201234567890",
      role: "ADMIN",
      isActive: true,
    },
  });

  console.log("✅ Legacy admin user created/updated:", legacyAdmin.email);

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

  // Seed system settings for commission-based pricing
  const commissionRate = await prisma.systemSetting.upsert({
    where: { key: "commission_rate" },
    update: {},
    create: {
      key: "commission_rate",
      value: "0.03",
      category: "pricing",
      label: "Commission Rate (%)",
      description:
        "Platform commission percentage on supplier prices (e.g., 0.03 for 3%)",
    },
  });

  const commissionMaxCap = await prisma.systemSetting.upsert({
    where: { key: "commission_max_cap_egp" },
    update: {},
    create: {
      key: "commission_max_cap_egp",
      value: "1000",
      category: "pricing",
      label: "Max Commission Cap (EGP)",
      description:
        "Maximum commission amount per item unit in EGP (e.g., 1000 means max 1000 EGP per unit)",
    },
  });

  // Additional system settings
  const minOrderAmount = await prisma.systemSetting.upsert({
    where: { key: "min_order_amount" },
    update: {},
    create: {
      key: "min_order_amount",
      value: "100",
      category: "orders",
      label: "Minimum Order Amount (EGP)",
      description: "Minimum total order amount required for checkout",
    },
  });

  const depositPercentage = await prisma.systemSetting.upsert({
    where: { key: "deposit_percentage" },
    update: {},
    create: {
      key: "deposit_percentage",
      value: "0.30",
      category: "payment",
      label: "Deposit Percentage",
      description:
        "Required deposit percentage for orders (e.g., 0.30 for 30%)",
    },
  });

  const taxRate = await prisma.systemSetting.upsert({
    where: { key: "tax_rate" },
    update: {},
    create: {
      key: "tax_rate",
      value: "0.14",
      category: "pricing",
      label: "Tax Rate (VAT %)",
      description: "Value Added Tax rate (e.g., 0.14 for 14% VAT)",
    },
  });

  const shippingFeeDefault = await prisma.systemSetting.upsert({
    where: { key: "shipping_fee_default" },
    update: {},
    create: {
      key: "shipping_fee_default",
      value: "50",
      category: "shipping",
      label: "Default Shipping Fee (EGP)",
      description: "Default shipping fee for orders within Cairo",
    },
  });

  const freeShippingThreshold = await prisma.systemSetting.upsert({
    where: { key: "free_shipping_threshold" },
    update: {},
    create: {
      key: "free_shipping_threshold",
      value: "5000",
      category: "shipping",
      label: "Free Shipping Threshold (EGP)",
      description: "Order total required for free shipping",
    },
  });

  const platformName = await prisma.systemSetting.upsert({
    where: { key: "platform_name" },
    update: {},
    create: {
      key: "platform_name",
      value: "Elevator Marketplace",
      category: "general",
      label: "Platform Name",
      description: "Name of the marketplace platform",
    },
  });

  const supportEmail = await prisma.systemSetting.upsert({
    where: { key: "support_email" },
    update: {},
    create: {
      key: "support_email",
      value: "support@elevator-marketplace.com",
      category: "general",
      label: "Support Email",
      description: "Customer support email address",
    },
  });

  const supportPhone = await prisma.systemSetting.upsert({
    where: { key: "support_phone" },
    update: {},
    create: {
      key: "support_phone",
      value: "+20 123 456 7890",
      category: "general",
      label: "Support Phone",
      description: "Customer support phone number",
    },
  });

  const maxListingsPerTrader = await prisma.systemSetting.upsert({
    where: { key: "max_listings_per_trader" },
    update: {},
    create: {
      key: "max_listings_per_trader",
      value: "1000",
      category: "limits",
      label: "Max Listings Per Trader",
      description: "Maximum number of listings a trader can create",
    },
  });

  const supplierAcceptTimeout = await prisma.systemSetting.upsert({
    where: { key: "supplier_accept_timeout_minutes" },
    update: {},
    create: {
      key: "supplier_accept_timeout_minutes",
      value: "30",
      category: "orders",
      label: "Supplier Accept Timeout (Minutes)",
      description:
        "Time limit for supplier to accept or reject an order assignment before fallback to next supplier",
    },
  });

  console.log("✅ System settings created/updated:", [
    commissionRate.key,
    commissionMaxCap.key,
    minOrderAmount.key,
    depositPercentage.key,
    taxRate.key,
    shippingFeeDefault.key,
    freeShippingThreshold.key,
    platformName.key,
    supportEmail.key,
    supportPhone.key,
    maxListingsPerTrader.key,
    supplierAcceptTimeout.key,
  ]);
}

main()
  .catch((e) => {
    console.error("❌ Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
