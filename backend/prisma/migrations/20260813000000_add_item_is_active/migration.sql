-- AlterTable
ALTER TABLE `items` ADD COLUMN `isActive` BOOLEAN NOT NULL DEFAULT true;

-- CreateIndex
CREATE INDEX `items_categoryId_isActive_idx` ON `items`(`categoryId`, `isActive`);

