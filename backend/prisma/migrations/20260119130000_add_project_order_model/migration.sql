-- Check and drop old foreign keys and columns from previous migration if they exist
SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0;

-- Drop foreign keys if they exist
SET @s = (SELECT IF(
    (SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS 
     WHERE CONSTRAINT_SCHEMA = DATABASE() 
     AND TABLE_NAME = 'projects' 
     AND CONSTRAINT_NAME = 'projects_orderId_fkey') > 0,
    'ALTER TABLE `projects` DROP FOREIGN KEY `projects_orderId_fkey`',
    'SELECT 1'
));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s = (SELECT IF(
    (SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS 
     WHERE CONSTRAINT_SCHEMA = DATABASE() 
     AND TABLE_NAME = 'orders' 
     AND CONSTRAINT_NAME = 'orders_projectId_fkey') > 0,
    'ALTER TABLE `orders` DROP FOREIGN KEY `orders_projectId_fkey`',
    'SELECT 1'
));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Drop indexes if they exist
SET @s = (SELECT IF(
    (SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS 
     WHERE TABLE_SCHEMA = DATABASE() 
     AND TABLE_NAME = 'projects' 
     AND INDEX_NAME = 'projects_orderId_key') > 0,
    'ALTER TABLE `projects` DROP INDEX `projects_orderId_key`',
    'SELECT 1'
));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s = (SELECT IF(
    (SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS 
     WHERE TABLE_SCHEMA = DATABASE() 
     AND TABLE_NAME = 'projects' 
     AND INDEX_NAME = 'projects_orderId_idx') > 0,
    'ALTER TABLE `projects` DROP INDEX `projects_orderId_idx`',
    'SELECT 1'
));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s = (SELECT IF(
    (SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS 
     WHERE TABLE_SCHEMA = DATABASE() 
     AND TABLE_NAME = 'orders' 
     AND INDEX_NAME = 'orders_projectId_key') > 0,
    'ALTER TABLE `orders` DROP INDEX `orders_projectId_key`',
    'SELECT 1'
));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s = (SELECT IF(
    (SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS 
     WHERE TABLE_SCHEMA = DATABASE() 
     AND TABLE_NAME = 'orders' 
     AND INDEX_NAME = 'orders_projectId_idx') > 0,
    'ALTER TABLE `orders` DROP INDEX `orders_projectId_idx`',
    'SELECT 1'
));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Drop columns if they exist
SET @s = (SELECT IF(
    (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS 
     WHERE TABLE_SCHEMA = DATABASE() 
     AND TABLE_NAME = 'projects' 
     AND COLUMN_NAME = 'orderId') > 0,
    'ALTER TABLE `projects` DROP COLUMN `orderId`',
    'SELECT 1'
));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s = (SELECT IF(
    (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS 
     WHERE TABLE_SCHEMA = DATABASE() 
     AND TABLE_NAME = 'orders' 
     AND COLUMN_NAME = 'projectId') > 0,
    'ALTER TABLE `orders` DROP COLUMN `projectId`',
    'SELECT 1'
));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS;

-- Add projectOrderId to projects
ALTER TABLE `projects` ADD COLUMN `projectOrderId` VARCHAR(191) NULL;
ALTER TABLE `projects` ADD CONSTRAINT `projects_projectOrderId_key` UNIQUE (`projectOrderId`);
CREATE INDEX `projects_projectOrderId_idx` ON `projects`(`projectOrderId`);

-- Create project_orders table
CREATE TABLE `project_orders` (
    `id` VARCHAR(191) NOT NULL,
    `orderNumber` VARCHAR(191) NOT NULL,
    `projectId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `traderId` VARCHAR(191) NOT NULL,
    `status` ENUM('PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
    `paymentStatus` ENUM('PENDING', 'PENDING_CONFIRMATION', 'PAID', 'FAILED', 'REFUNDED') NOT NULL DEFAULT 'PENDING',
    `paymentMethod` ENUM('CASH_ON_DELIVERY', 'BANK_TRANSFER', 'MOBILE_WALLET', 'CARD', 'MANUAL') NULL,
    `total` DOUBLE NOT NULL,
    `currency` VARCHAR(191) NOT NULL DEFAULT 'EGP',
    `shippingCost` DOUBLE NOT NULL DEFAULT 0,
    `tax` DOUBLE NOT NULL DEFAULT 0,
    `notes` TEXT NULL,
    `shippingAddress` JSON NULL,
    `billingAddress` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `project_orders_orderNumber_key`(`orderNumber`),
    UNIQUE INDEX `project_orders_projectId_key`(`projectId`),
    INDEX `project_orders_projectId_idx`(`projectId`),
    INDEX `project_orders_userId_idx`(`userId`),
    INDEX `project_orders_traderId_idx`(`traderId`),
    INDEX `project_orders_status_idx`(`status`),
    INDEX `project_orders_orderNumber_idx`(`orderNumber`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Create project_order_items table
CREATE TABLE `project_order_items` (
    `id` VARCHAR(191) NOT NULL,
    `projectOrderId` VARCHAR(191) NOT NULL,
    `itemId` VARCHAR(191) NOT NULL,
    `bomItemId` VARCHAR(191) NULL,
    `quantity` INTEGER NOT NULL,
    `unitPrice` DOUBLE NOT NULL,
    `totalPrice` DOUBLE NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `project_order_items_projectOrderId_idx`(`projectOrderId`),
    INDEX `project_order_items_itemId_idx`(`itemId`),
    INDEX `project_order_items_bomItemId_idx`(`bomItemId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Add foreign keys
ALTER TABLE `project_orders` ADD CONSTRAINT `project_orders_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `projects`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `project_orders` ADD CONSTRAINT `project_orders_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `project_orders` ADD CONSTRAINT `project_orders_traderId_fkey` FOREIGN KEY (`traderId`) REFERENCES `trader_profiles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `project_order_items` ADD CONSTRAINT `project_order_items_projectOrderId_fkey` FOREIGN KEY (`projectOrderId`) REFERENCES `project_orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `project_order_items` ADD CONSTRAINT `project_order_items_itemId_fkey` FOREIGN KEY (`itemId`) REFERENCES `items`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
