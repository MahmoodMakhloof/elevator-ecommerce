-- Composite offers: allow multi-supplier project offers and 1:N Project -> ProjectOrder

-- DropForeignKey
ALTER TABLE `supplier_offers` DROP FOREIGN KEY `supplier_offers_supplierId_fkey`;

-- DropIndex
DROP INDEX `project_orders_projectId_key` ON `project_orders`;

-- DropIndex
DROP INDEX `projects_projectOrderId_idx` ON `projects`;

-- DropIndex
DROP INDEX `projects_projectOrderId_key` ON `projects`;

-- AlterTable
ALTER TABLE `projects` DROP COLUMN `projectOrderId`;

-- AlterTable
ALTER TABLE `supplier_offer_items` ADD COLUMN `leadTimeDays` INTEGER NULL,
    ADD COLUMN `supplierId` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `supplier_offers` ADD COLUMN `supplierCount` INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN `type` ENUM('SINGLE', 'COMPOSITE') NOT NULL DEFAULT 'SINGLE',
    MODIFY `supplierId` VARCHAR(191) NULL;

-- CreateIndex
CREATE INDEX `supplier_offer_items_supplierId_idx` ON `supplier_offer_items`(`supplierId`);

-- AddForeignKey
ALTER TABLE `supplier_offers` ADD CONSTRAINT `supplier_offers_supplierId_fkey` FOREIGN KEY (`supplierId`) REFERENCES `trader_profiles`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `supplier_offer_items` ADD CONSTRAINT `supplier_offer_items_supplierId_fkey` FOREIGN KEY (`supplierId`) REFERENCES `trader_profiles`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
