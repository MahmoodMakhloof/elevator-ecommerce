-- AlterTable
ALTER TABLE `trader_profiles` ADD COLUMN `pickupSectionId` VARCHAR(191) NULL;

-- AddForeignKey
ALTER TABLE `trader_profiles` ADD CONSTRAINT `trader_profiles_pickupSectionId_fkey` FOREIGN KEY (`pickupSectionId`) REFERENCES `sections`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
