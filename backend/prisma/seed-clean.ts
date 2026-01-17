import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

/**
 * Clean seed script - Deletes all data from the database
 * 
 * WARNING: This will delete ALL data from the database!
 * Use with caution. This is useful for:
 * - Resetting development environment
 * - Cleaning test data
 * - Starting fresh
 * 
 * Usage:
 *   npx ts-node prisma/seed-clean.ts
 *   or
 *   npm run prisma:seed:clean
 */
async function main() {
  console.log("🧹 Starting database cleanup...");
  console.log("⚠️  WARNING: This will delete ALL data from the database!\n");

  try {
    // Delete in order to respect foreign key constraints
    // Start with dependent tables, then parent tables

    console.log("🗑️  Deleting dependent records...");

    // Financial & Payment related (delete in proper order for foreign keys)
    
    // Financial Audit Logs - Model removed
    console.log("   ✅ Financial audit logs (model removed)");

    // Financial Transfer Invoice Links (junction table) - Model removed
    console.log("   ✅ Financial transfer invoice links (model removed)");

    // Financial Transfers - Model removed
    console.log("   ✅ Financial transfers (model removed)");

    // LedgerEntry - Model removed
    console.log("   ✅ Ledger entries (model removed)");

    await prisma.invoice.deleteMany();
    console.log("   ✅ Deleted invoices");

    // Payment model removed
    console.log("   ✅ Payments (model removed)");

    // Deposits removed from system
    console.log("   ✅ Deposits removed from system");

    // Returns & Exchanges
    await prisma.returnRequestItem.deleteMany();
    console.log("   ✅ Deleted return request items");

    await prisma.returnRequest.deleteMany();
    console.log("   ✅ Deleted return requests");

    // SubOrders (must delete before orders)
    await prisma.subOrderItem.deleteMany();
    console.log("   ✅ Deleted sub-order items");

    await prisma.subOrderAssignment.deleteMany();
    console.log("   ✅ Deleted sub-order assignments");

    await prisma.subOrder.deleteMany();
    console.log("   ✅ Deleted sub-orders");

    // Orders & Assignments
    await prisma.orderAssignment.deleteMany();
    console.log("   ✅ Deleted order assignments");

    await prisma.orderItem.deleteMany();
    console.log("   ✅ Deleted order items");

    await prisma.order.deleteMany();
    console.log("   ✅ Deleted orders");

    // Projects & BOM
    await prisma.supplierOfferItem.deleteMany();
    console.log("   ✅ Deleted supplier offer items");

    await prisma.supplierOffer.deleteMany();
    console.log("   ✅ Deleted supplier offers");

    await prisma.billOfMaterialItem.deleteMany();
    console.log("   ✅ Deleted BOM items");

    await prisma.projectSpecification.deleteMany();
    console.log("   ✅ Deleted project specifications");

    await prisma.project.deleteMany();
    console.log("   ✅ Deleted projects");

    await prisma.bomPatternItem.deleteMany();
    console.log("   ✅ Deleted BOM pattern items");

    await prisma.bomPattern.deleteMany();
    console.log("   ✅ Deleted BOM patterns");

    // Supplier Listings
    await prisma.supplierListing.deleteMany();
    console.log("   ✅ Deleted supplier listings");

    // Items & Products
    await prisma.item.deleteMany();
    console.log("   ✅ Deleted items");

    // Reviews & Favorites
    await prisma.review.deleteMany();
    console.log("   ✅ Deleted reviews");

    await prisma.favorite.deleteMany();
    console.log("   ✅ Deleted favorites");

    // Notifications & Activity Logs
    await prisma.notification.deleteMany();
    console.log("   ✅ Deleted notifications");

    await prisma.activityLog.deleteMany();
    console.log("   ✅ Deleted activity logs");

    // Addresses & Support
    await prisma.address.deleteMany();
    console.log("   ✅ Deleted addresses");

    await prisma.supportTicket.deleteMany();
    console.log("   ✅ Deleted support tickets");

    // WebhookEvent - Model removed
    console.log("   ✅ Webhook events (model removed)");

    // Banners & Pricing Rules
    await prisma.banner.deleteMany();
    console.log("   ✅ Deleted banners");

    await prisma.pricingRule.deleteMany();
    console.log("   ✅ Deleted pricing rules");

    // Services & Lift Types
    await prisma.service.deleteMany();
    console.log("   ✅ Deleted services");

    await prisma.liftType.deleteMany();
    console.log("   ✅ Deleted lift types");

    // CMS Content
    await prisma.fAQ.deleteMany();
    console.log("   ✅ Deleted FAQs");

    await prisma.marketplaceSetting.deleteMany();
    console.log("   ✅ Deleted marketplace settings");

    await prisma.heroSection.deleteMany();
    console.log("   ✅ Deleted hero sections");

    await prisma.client.deleteMany();
    console.log("   ✅ Deleted clients");

    await prisma.blogPost.deleteMany();
    console.log("   ✅ Deleted blog posts");

    await prisma.portfolioProject.deleteMany();
    console.log("   ✅ Deleted portfolio projects");

    await prisma.companySetting.deleteMany();
    console.log("   ✅ Deleted company settings");

    // System Settings
    await prisma.systemSetting.deleteMany();
    console.log("   ✅ Deleted system settings");

    // Categories (delete children first, then parents)
    await prisma.category.deleteMany({
      where: { parentId: { not: null } },
    });
    console.log("   ✅ Deleted subcategories");

    await prisma.category.deleteMany();
    console.log("   ✅ Deleted categories");

    // Shipping & Sections (delete in order for foreign keys)
    // Note: These models may not exist in older Prisma clients
    // Delete in reverse order of dependencies
    try {
      await prisma.sectionDistance.deleteMany();
      console.log("   ✅ Deleted section distances");
    } catch (e) {
      console.log("   ⚠️  Section distances (model may not exist in Prisma client)");
    }

    try {
      await prisma.traderSection.deleteMany();
      console.log("   ✅ Deleted trader sections");
    } catch (e) {
      console.log("   ⚠️  Trader sections (model may not exist in Prisma client)");
    }

    try {
      await prisma.section.deleteMany();
      console.log("   ✅ Deleted sections");
    } catch (e) {
      console.log("   ⚠️  Sections (model may not exist in Prisma client)");
    }

    try {
      await prisma.country.deleteMany();
      console.log("   ✅ Deleted countries");
    } catch (e) {
      console.log("   ⚠️  Countries (model may not exist in Prisma client)");
    }

    // Commission System (must be deleted before trader profiles)
    await prisma.commissionLedgerEntry.deleteMany();
    console.log("   ✅ Deleted commission ledger entries");

    await prisma.traderLedger.deleteMany();
    console.log("   ✅ Deleted trader ledgers");

    await prisma.commissionRecord.deleteMany();
    console.log("   ✅ Deleted commission records");

    await prisma.commissionInvoice.deleteMany();
    console.log("   ✅ Deleted commission invoices");

    // Delivery Notes (references commission records)
    await prisma.deliveryNote.deleteMany();
    console.log("   ✅ Deleted delivery notes");

    // Trader Profiles (must be deleted before users)
    await prisma.traderProfile.deleteMany();
    console.log("   ✅ Deleted trader profiles");

    // Users (delete last as it's referenced by many tables)
    await prisma.user.deleteMany();
    console.log("   ✅ Deleted users");

    console.log("\n" + "=".repeat(50));
    console.log("✅ Database cleanup completed successfully!");
    console.log("=".repeat(50));
    console.log("\n💡 Next steps:");
    console.log("   Run 'npm run prisma:seed' to populate with fresh data");
    console.log("\n");
  } catch (error) {
    console.error("\n❌ Error during cleanup:", error);
    throw error;
  }
}

main()
  .catch((e) => {
    console.error("❌ Cleanup error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

