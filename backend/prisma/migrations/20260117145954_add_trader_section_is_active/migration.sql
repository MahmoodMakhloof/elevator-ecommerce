-- AlterTable
ALTER TABLE `trader_sections` ADD COLUMN `isActive` BOOLEAN NOT NULL DEFAULT true;

-- CreateIndex
CREATE INDEX `trader_sections_isActive_idx` ON `trader_sections`(`isActive`);