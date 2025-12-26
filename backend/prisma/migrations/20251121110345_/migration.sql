-- AlterTable
ALTER TABLE `projects` ADD COLUMN `patternId` VARCHAR(191) NULL;

-- CreateTable
CREATE TABLE `bom_patterns` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `description` VARCHAR(191) NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `priority` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `bom_patterns_isActive_idx`(`isActive`),
    INDEX `bom_patterns_priority_idx`(`priority`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `bom_pattern_items` (
    `id` VARCHAR(191) NOT NULL,
    `patternId` VARCHAR(191) NOT NULL,
    `bomCategory` ENUM('DOOR', 'MACHINE', 'CONTROLLER', 'RAIL', 'CABLE', 'ACCESSORY') NOT NULL,
    `productRole` VARCHAR(191) NOT NULL,
    `quantityFormula` ENUM('ELEVATORS', 'STOPS', 'STOPS_X_2', 'STOPS_X_ELEVATORS', 'CONST_1') NOT NULL,
    `unit` ENUM('PCS', 'SET', 'M', 'KG') NOT NULL,
    `requiredAttributes` JSON NULL,
    `categoryId` VARCHAR(191) NULL,

    INDEX `bom_pattern_items_patternId_idx`(`patternId`),
    INDEX `bom_pattern_items_bomCategory_idx`(`bomCategory`),
    INDEX `bom_pattern_items_categoryId_idx`(`categoryId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `projects_patternId_idx` ON `projects`(`patternId`);

-- AddForeignKey
ALTER TABLE `projects` ADD CONSTRAINT `projects_patternId_fkey` FOREIGN KEY (`patternId`) REFERENCES `bom_patterns`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bom_pattern_items` ADD CONSTRAINT `bom_pattern_items_patternId_fkey` FOREIGN KEY (`patternId`) REFERENCES `bom_patterns`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bom_pattern_items` ADD CONSTRAINT `bom_pattern_items_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `categories`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
