-- AlterTable
ALTER TABLE `return_requests` ADD COLUMN `returnGroupId` VARCHAR(191) NULL;

-- CreateIndex
CREATE INDEX `return_requests_returnGroupId_idx` ON `return_requests`(`returnGroupId`);

