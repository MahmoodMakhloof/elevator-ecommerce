-- Add project-order relationship fields
ALTER TABLE `projects` ADD COLUMN `assignedTraderId` VARCHAR(191) NULL;
ALTER TABLE `projects` ADD COLUMN `orderId` VARCHAR(191) NULL;

-- Add unique constraint on orderId
ALTER TABLE `projects` ADD CONSTRAINT `projects_orderId_key` UNIQUE (`orderId`);

-- Add foreign key constraints
ALTER TABLE `projects` ADD CONSTRAINT `projects_assignedTraderId_fkey` FOREIGN KEY (`assignedTraderId`) REFERENCES `trader_profiles`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- Add indexes
CREATE INDEX `projects_assignedTraderId_idx` ON `projects`(`assignedTraderId`);
CREATE INDEX `projects_orderId_idx` ON `projects`(`orderId`);

-- Add projectId to orders table
ALTER TABLE `orders` ADD COLUMN `projectId` VARCHAR(191) NULL;
ALTER TABLE `orders` ADD CONSTRAINT `orders_projectId_key` UNIQUE (`projectId`);
ALTER TABLE `orders` ADD CONSTRAINT `orders_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `projects`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX `orders_projectId_idx` ON `orders`(`projectId`);
