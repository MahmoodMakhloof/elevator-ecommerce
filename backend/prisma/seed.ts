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
}

main()
  .catch((e) => {
    console.error("❌ Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
