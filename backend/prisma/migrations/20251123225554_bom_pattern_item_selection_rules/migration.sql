/*
  Warnings:

  - You are about to drop the column `subcategoryRules` on the `bom_pattern_items` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE `bom_items` ADD COLUMN `itemId` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `bom_pattern_items` DROP COLUMN `subcategoryRules`,
    ADD COLUMN `itemSelectionRules` JSON NULL;

-- CreateIndex
CREATE INDEX `bom_items_itemId_idx` ON `bom_items`(`itemId`);

-- AddForeignKey
ALTER TABLE `bom_items` ADD CONSTRAINT `bom_items_itemId_fkey` FOREIGN KEY (`itemId`) REFERENCES `items`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
