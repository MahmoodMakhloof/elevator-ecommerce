-- AlterTable
ALTER TABLE `products` ADD COLUMN `attributes` JSON NULL,
    ADD COLUMN `leadTimeDays` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `supplierId` VARCHAR(191) NULL;

-- CreateTable
CREATE TABLE `projects` (
    `id` VARCHAR(191) NOT NULL,
    `installerId` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `description` VARCHAR(191) NULL,
    `buildingsCount` INTEGER NOT NULL,
    `floorsPerBuilding` INTEGER NOT NULL,
    `elevatorsCount` INTEGER NOT NULL,
    `status` ENUM('DRAFT', 'PENDING_QUOTES', 'QUOTED', 'ORDERED', 'CANCELLED') NOT NULL DEFAULT 'DRAFT',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `projects_installerId_idx`(`installerId`),
    INDEX `projects_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `project_specifications` (
    `id` VARCHAR(191) NOT NULL,
    `projectId` VARCHAR(191) NOT NULL,
    `elevatorIndex` INTEGER NOT NULL,
    `capacityKg` INTEGER NOT NULL,
    `speedMps` DOUBLE NOT NULL,
    `stops` INTEGER NOT NULL,
    `doorType` ENUM('SEMI_AUTOMATIC', 'AUTOMATIC') NOT NULL,
    `doorOriginPreference` ENUM('EGYPT', 'TURKEY', 'CHINA', 'EUROPE', 'ITALY', 'OTHER') NULL,
    `machineType` ENUM('GEARED', 'GEARLESS') NOT NULL,
    `machineOriginPreference` ENUM('EGYPT', 'TURKEY', 'CHINA', 'EUROPE', 'ITALY', 'OTHER') NULL,
    `controlType` ENUM('PLC', 'MICROPROCESSOR') NOT NULL,
    `features` JSON NULL,
    `cabinType` ENUM('STAINLESS', 'WOOD', 'CUSTOM') NULL,
    `notes` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `project_specifications_projectId_idx`(`projectId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `bom_items` (
    `id` VARCHAR(191) NOT NULL,
    `projectId` VARCHAR(191) NOT NULL,
    `specId` VARCHAR(191) NOT NULL,
    `category` ENUM('DOOR', 'MACHINE', 'CONTROLLER', 'RAIL', 'CABLE', 'ACCESSORY') NOT NULL,
    `productRole` VARCHAR(191) NOT NULL,
    `quantity` INTEGER NOT NULL,
    `unit` ENUM('PCS', 'SET', 'M', 'KG') NOT NULL,
    `requiredAttributes` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `bom_items_projectId_idx`(`projectId`),
    INDEX `bom_items_specId_idx`(`specId`),
    INDEX `bom_items_category_idx`(`category`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `supplier_offers` (
    `id` VARCHAR(191) NOT NULL,
    `projectId` VARCHAR(191) NOT NULL,
    `supplierId` VARCHAR(191) NOT NULL,
    `totalPrice` DOUBLE NOT NULL,
    `currency` VARCHAR(191) NOT NULL DEFAULT 'EGP',
    `availabilityScore` DOUBLE NOT NULL,
    `coverageRatio` DOUBLE NOT NULL,
    `deliveryEstimateDays` INTEGER NOT NULL,
    `rank` INTEGER NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `supplier_offers_projectId_idx`(`projectId`),
    INDEX `supplier_offers_supplierId_idx`(`supplierId`),
    INDEX `supplier_offers_rank_idx`(`rank`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `supplier_offer_items` (
    `id` VARCHAR(191) NOT NULL,
    `offerId` VARCHAR(191) NOT NULL,
    `bomItemId` VARCHAR(191) NOT NULL,
    `productId` VARCHAR(191) NULL,
    `matchedScore` DOUBLE NOT NULL,
    `quantity` INTEGER NOT NULL,
    `unitPrice` DOUBLE NOT NULL,
    `totalPrice` DOUBLE NOT NULL,

    INDEX `supplier_offer_items_offerId_idx`(`offerId`),
    INDEX `supplier_offer_items_bomItemId_idx`(`bomItemId`),
    INDEX `supplier_offer_items_productId_idx`(`productId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `products_supplierId_idx` ON `products`(`supplierId`);

-- AddForeignKey
ALTER TABLE `projects` ADD CONSTRAINT `projects_installerId_fkey` FOREIGN KEY (`installerId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `project_specifications` ADD CONSTRAINT `project_specifications_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `projects`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bom_items` ADD CONSTRAINT `bom_items_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `projects`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bom_items` ADD CONSTRAINT `bom_items_specId_fkey` FOREIGN KEY (`specId`) REFERENCES `project_specifications`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `supplier_offers` ADD CONSTRAINT `supplier_offers_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `projects`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `supplier_offers` ADD CONSTRAINT `supplier_offers_supplierId_fkey` FOREIGN KEY (`supplierId`) REFERENCES `trader_profiles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `supplier_offer_items` ADD CONSTRAINT `supplier_offer_items_offerId_fkey` FOREIGN KEY (`offerId`) REFERENCES `supplier_offers`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `supplier_offer_items` ADD CONSTRAINT `supplier_offer_items_bomItemId_fkey` FOREIGN KEY (`bomItemId`) REFERENCES `bom_items`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `supplier_offer_items` ADD CONSTRAINT `supplier_offer_items_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `products`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
