-- AlterTable
ALTER TABLE `commission_records` ADD COLUMN `cabinOrderId` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `trader_profiles` ADD COLUMN `isCabinManufacturer` BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE `users` MODIFY `role` ENUM('ADMIN', 'TRADER', 'CUSTOMER', 'CABIN_MANUFACTURER') NOT NULL DEFAULT 'CUSTOMER';

-- CreateTable
CREATE TABLE `cabin_materials` (
    `id` VARCHAR(191) NOT NULL,
    `manufacturerId` VARCHAR(191) NOT NULL,
    `kind` ENUM('WALL', 'CEILING') NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `nameAr` VARCHAR(191) NULL,
    `swatchImage` VARCHAR(191) NULL,
    `priceModifier` DOUBLE NOT NULL DEFAULT 0,
    `pricePerSqM` DOUBLE NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `cabin_materials_manufacturerId_idx`(`manufacturerId`),
    INDEX `cabin_materials_kind_idx`(`kind`),
    INDEX `cabin_materials_isActive_idx`(`isActive`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `cabin_floor_options` (
    `id` VARCHAR(191) NOT NULL,
    `manufacturerId` VARCHAR(191) NOT NULL,
    `isMarble` BOOLEAN NOT NULL DEFAULT false,
    `name` VARCHAR(191) NOT NULL,
    `nameAr` VARCHAR(191) NULL,
    `swatchImage` VARCHAR(191) NULL,
    `priceModifier` DOUBLE NOT NULL DEFAULT 0,
    `pricePerSqM` DOUBLE NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `cabin_floor_options_manufacturerId_idx`(`manufacturerId`),
    INDEX `cabin_floor_options_isActive_idx`(`isActive`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `cabin_door_styles` (
    `id` VARCHAR(191) NOT NULL,
    `manufacturerId` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `nameAr` VARCHAR(191) NULL,
    `swatchImage` VARCHAR(191) NULL,
    `priceModifier` DOUBLE NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `cabin_door_styles_manufacturerId_idx`(`manufacturerId`),
    INDEX `cabin_door_styles_isActive_idx`(`isActive`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `cabin_pricing_profiles` (
    `id` VARCHAR(191) NOT NULL,
    `manufacturerId` VARCHAR(191) NOT NULL,
    `currency` VARCHAR(191) NOT NULL DEFAULT 'EGP',
    `basePrice` DOUBLE NOT NULL DEFAULT 0,
    `pricePerCubicMeter` DOUBLE NOT NULL DEFAULT 0,
    `pricePerExtraDoor` DOUBLE NOT NULL DEFAULT 0,
    `minWidthMm` INTEGER NOT NULL DEFAULT 800,
    `maxWidthMm` INTEGER NOT NULL DEFAULT 2500,
    `minDepthMm` INTEGER NOT NULL DEFAULT 800,
    `maxDepthMm` INTEGER NOT NULL DEFAULT 3000,
    `minHeightMm` INTEGER NOT NULL DEFAULT 2000,
    `maxHeightMm` INTEGER NOT NULL DEFAULT 3000,
    `leadTimeDays` INTEGER NOT NULL DEFAULT 14,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `cabin_pricing_profiles_manufacturerId_key`(`manufacturerId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `cabin_designs` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `manufacturerId` VARCHAR(191) NOT NULL,
    `widthMm` INTEGER NOT NULL,
    `depthMm` INTEGER NOT NULL,
    `heightMm` INTEGER NOT NULL,
    `wallMaterialId` VARCHAR(191) NULL,
    `ceilingMaterialId` VARCHAR(191) NULL,
    `floorOptionId` VARCHAR(191) NULL,
    `doorStyleId` VARCHAR(191) NULL,
    `doorPlacements` JSON NOT NULL,
    `estimatedPrice` DOUBLE NOT NULL DEFAULT 0,
    `currency` VARCHAR(191) NOT NULL DEFAULT 'EGP',
    `status` ENUM('DRAFT', 'SUBMITTED') NOT NULL DEFAULT 'DRAFT',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `cabin_designs_userId_idx`(`userId`),
    INDEX `cabin_designs_manufacturerId_idx`(`manufacturerId`),
    INDEX `cabin_designs_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `cabin_orders` (
    `id` VARCHAR(191) NOT NULL,
    `orderNumber` VARCHAR(191) NOT NULL,
    `cabinDesignId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `manufacturerId` VARCHAR(191) NOT NULL,
    `status` ENUM('PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
    `paymentStatus` ENUM('PENDING', 'PENDING_CONFIRMATION', 'PAID', 'FAILED', 'REFUNDED') NOT NULL DEFAULT 'PENDING',
    `paymentMethod` ENUM('CASH_ON_DELIVERY', 'BANK_TRANSFER', 'MOBILE_WALLET', 'CARD', 'MANUAL') NULL,
    `manufacturerPrice` DOUBLE NOT NULL,
    `platformMarkup` DOUBLE NOT NULL,
    `total` DOUBLE NOT NULL,
    `currency` VARCHAR(191) NOT NULL DEFAULT 'EGP',
    `shippingCost` DOUBLE NOT NULL DEFAULT 0,
    `tax` DOUBLE NOT NULL DEFAULT 0,
    `configSnapshot` JSON NOT NULL,
    `notes` TEXT NULL,
    `shippingAddress` JSON NULL,
    `billingAddress` JSON NULL,
    `shippedAt` DATETIME(3) NULL,
    `deliveredAt` DATETIME(3) NULL,
    `cancellationReason` TEXT NULL,
    `commissionRate` DOUBLE NULL,
    `commissionAmount` DOUBLE NULL,
    `commissionAccrued` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `cabin_orders_orderNumber_key`(`orderNumber`),
    UNIQUE INDEX `cabin_orders_cabinDesignId_key`(`cabinDesignId`),
    INDEX `cabin_orders_userId_idx`(`userId`),
    INDEX `cabin_orders_manufacturerId_idx`(`manufacturerId`),
    INDEX `cabin_orders_status_idx`(`status`),
    INDEX `cabin_orders_orderNumber_idx`(`orderNumber`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `commission_records_cabinOrderId_idx` ON `commission_records`(`cabinOrderId`);

-- CreateIndex
CREATE INDEX `trader_profiles_isCabinManufacturer_idx` ON `trader_profiles`(`isCabinManufacturer`);

-- AddForeignKey
ALTER TABLE `commission_records` ADD CONSTRAINT `commission_records_cabinOrderId_fkey` FOREIGN KEY (`cabinOrderId`) REFERENCES `cabin_orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cabin_materials` ADD CONSTRAINT `cabin_materials_manufacturerId_fkey` FOREIGN KEY (`manufacturerId`) REFERENCES `trader_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cabin_floor_options` ADD CONSTRAINT `cabin_floor_options_manufacturerId_fkey` FOREIGN KEY (`manufacturerId`) REFERENCES `trader_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cabin_door_styles` ADD CONSTRAINT `cabin_door_styles_manufacturerId_fkey` FOREIGN KEY (`manufacturerId`) REFERENCES `trader_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cabin_pricing_profiles` ADD CONSTRAINT `cabin_pricing_profiles_manufacturerId_fkey` FOREIGN KEY (`manufacturerId`) REFERENCES `trader_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cabin_designs` ADD CONSTRAINT `cabin_designs_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cabin_designs` ADD CONSTRAINT `cabin_designs_manufacturerId_fkey` FOREIGN KEY (`manufacturerId`) REFERENCES `trader_profiles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cabin_orders` ADD CONSTRAINT `cabin_orders_cabinDesignId_fkey` FOREIGN KEY (`cabinDesignId`) REFERENCES `cabin_designs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cabin_orders` ADD CONSTRAINT `cabin_orders_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cabin_orders` ADD CONSTRAINT `cabin_orders_manufacturerId_fkey` FOREIGN KEY (`manufacturerId`) REFERENCES `trader_profiles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

