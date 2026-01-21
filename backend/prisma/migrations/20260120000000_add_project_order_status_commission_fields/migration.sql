-- Add status tracking fields to project_orders
ALTER TABLE `project_orders` ADD COLUMN `shippedAt` DATETIME(3) NULL;
ALTER TABLE `project_orders` ADD COLUMN `deliveredAt` DATETIME(3) NULL;
ALTER TABLE `project_orders` ADD COLUMN `deliveryFailedAt` DATETIME(3) NULL;
ALTER TABLE `project_orders` ADD COLUMN `deliveryFailureReason` JSON NULL;
ALTER TABLE `project_orders` ADD COLUMN `cancellationReason` TEXT NULL;

-- Add commission fields to project_orders
ALTER TABLE `project_orders` ADD COLUMN `commissionRate` DOUBLE NULL;
ALTER TABLE `project_orders` ADD COLUMN `commissionAmount` DOUBLE NULL;
ALTER TABLE `project_orders` ADD COLUMN `commissionAccrued` BOOLEAN NOT NULL DEFAULT false;

-- Add projectOrderId to commission_records (nullable, for ProjectOrder commissions)
ALTER TABLE `commission_records` ADD COLUMN `projectOrderId` VARCHAR(191) NULL;
ALTER TABLE `commission_records` ADD CONSTRAINT `commission_records_projectOrderId_key` UNIQUE (`projectOrderId`);
CREATE INDEX `commission_records_projectOrderId_idx` ON `commission_records`(`projectOrderId`);

-- Add foreign key constraint for projectOrderId
ALTER TABLE `commission_records` ADD CONSTRAINT `commission_records_projectOrderId_fkey` FOREIGN KEY (`projectOrderId`) REFERENCES `project_orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- Add projectOrderId to delivery_notes (nullable, for ProjectOrder deliveries)
ALTER TABLE `delivery_notes` ADD COLUMN `projectOrderId` VARCHAR(191) NULL;
ALTER TABLE `delivery_notes` ADD CONSTRAINT `delivery_notes_projectOrderId_key` UNIQUE (`projectOrderId`);
CREATE INDEX `delivery_notes_projectOrderId_idx` ON `delivery_notes`(`projectOrderId`);

-- Add foreign key constraint for projectOrderId
ALTER TABLE `delivery_notes` ADD CONSTRAINT `delivery_notes_projectOrderId_fkey` FOREIGN KEY (`projectOrderId`) REFERENCES `project_orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
