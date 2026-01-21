-- Make subOrderId nullable to support ProjectOrder delivery notes
ALTER TABLE `delivery_notes` MODIFY COLUMN `subOrderId` VARCHAR(191) NULL;
