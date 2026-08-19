-- Standard cabin catalog + manufacturer price books + assignment chain.
--
-- Purely additive. Nothing is dropped here: the per-manufacturer catalog tables
-- (cabin_materials, cabin_floor_options, cabin_door_styles) and the four
-- cabin_designs.*Id columns stay in place so the promotion script can migrate
-- their rows into the standard catalog. A follow-up migration drops them once
-- that backfill is verified in production.

-- DropForeignKey
ALTER TABLE `cabin_designs` DROP FOREIGN KEY `cabin_designs_manufacturerId_fkey`;

-- DropForeignKey
ALTER TABLE `cabin_orders` DROP FOREIGN KEY `cabin_orders_manufacturerId_fkey`;

-- AlterTable
ALTER TABLE `cabin_designs` ADD COLUMN `modelId` VARCHAR(191) NULL,
    MODIFY `manufacturerId` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `cabin_orders` ADD COLUMN `assignmentState` ENUM('NOT_STARTED', 'OFFERING', 'ASSIGNED', 'ESCALATED') NOT NULL DEFAULT 'NOT_STARTED',
    ADD COLUMN `chainSnapshot` JSON NULL,
    ADD COLUMN `escalatedAt` DATETIME(3) NULL,
    MODIFY `manufacturerId` VARCHAR(191) NULL,
    MODIFY `manufacturerPrice` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    MODIFY `platformMarkup` DECIMAL(19, 4) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE `cabin_pricing_profiles` ADD COLUMN `maxOpenOrders` INTEGER NOT NULL DEFAULT 10;

-- CreateTable
CREATE TABLE `cabin_option_groups` (
    `id` VARCHAR(191) NOT NULL,
    `code` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `nameAr` VARCHAR(191) NULL,
    `description` TEXT NULL,
    `descriptionAr` TEXT NULL,
    `pricingBasis` ENUM('FLAT', 'PER_SQM_WALL', 'PER_SQM_CEILING', 'PER_SQM_FLOOR', 'PER_DOOR', 'PER_CBM') NOT NULL DEFAULT 'FLAT',
    `selectionMode` ENUM('SINGLE', 'MULTI') NOT NULL DEFAULT 'SINGLE',
    `isRequired` BOOLEAN NOT NULL DEFAULT false,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `cabin_option_groups_code_key`(`code`),
    INDEX `cabin_option_groups_isActive_idx`(`isActive`),
    INDEX `cabin_option_groups_sortOrder_idx`(`sortOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `cabin_options` (
    `id` VARCHAR(191) NOT NULL,
    `groupId` VARCHAR(191) NOT NULL,
    `code` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `nameAr` VARCHAR(191) NULL,
    `description` TEXT NULL,
    `descriptionAr` TEXT NULL,
    `image` VARCHAR(191) NULL,
    `specs` JSON NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `cabin_options_groupId_idx`(`groupId`),
    INDEX `cabin_options_isActive_idx`(`isActive`),
    UNIQUE INDEX `cabin_options_groupId_code_key`(`groupId`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `cabin_models` (
    `id` VARCHAR(191) NOT NULL,
    `code` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `nameAr` VARCHAR(191) NULL,
    `description` TEXT NULL,
    `descriptionAr` TEXT NULL,
    `heroImage` VARCHAR(191) NULL,
    `images` JSON NULL,
    `widthMm` INTEGER NOT NULL,
    `depthMm` INTEGER NOT NULL,
    `heightMm` INTEGER NOT NULL,
    `defaultDoorPlacements` JSON NOT NULL,
    `capacityKg` INTEGER NULL,
    `personCount` INTEGER NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `cabin_models_code_key`(`code`),
    INDEX `cabin_models_isActive_idx`(`isActive`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `cabin_model_options` (
    `id` VARCHAR(191) NOT NULL,
    `modelId` VARCHAR(191) NOT NULL,
    `optionId` VARCHAR(191) NOT NULL,

    INDEX `cabin_model_options_modelId_idx`(`modelId`),
    INDEX `cabin_model_options_optionId_idx`(`optionId`),
    UNIQUE INDEX `cabin_model_options_modelId_optionId_key`(`modelId`, `optionId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `cabin_manufacturer_option_prices` (
    `id` VARCHAR(191) NOT NULL,
    `manufacturerId` VARCHAR(191) NOT NULL,
    `optionId` VARCHAR(191) NOT NULL,
    `price` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    `isOffered` BOOLEAN NOT NULL DEFAULT true,
    `leadTimeDaysDelta` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `cabin_manufacturer_option_prices_manufacturerId_idx`(`manufacturerId`),
    INDEX `cabin_manufacturer_option_prices_optionId_idx`(`optionId`),
    INDEX `cabin_manufacturer_option_prices_isOffered_idx`(`isOffered`),
    UNIQUE INDEX `cabin_manufacturer_option_prices_manufacturerId_optionId_key`(`manufacturerId`, `optionId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `cabin_design_selections` (
    `id` VARCHAR(191) NOT NULL,
    `designId` VARCHAR(191) NOT NULL,
    `groupId` VARCHAR(191) NOT NULL,
    `optionId` VARCHAR(191) NOT NULL,

    INDEX `cabin_design_selections_designId_idx`(`designId`),
    INDEX `cabin_design_selections_groupId_idx`(`groupId`),
    INDEX `cabin_design_selections_optionId_idx`(`optionId`),
    UNIQUE INDEX `cabin_design_selections_designId_optionId_key`(`designId`, `optionId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `cabin_order_assignments` (
    `id` VARCHAR(191) NOT NULL,
    `cabinOrderId` VARCHAR(191) NOT NULL,
    `manufacturerId` VARCHAR(191) NOT NULL,
    `score` DOUBLE NOT NULL DEFAULT 0,
    `quotedCost` DECIMAL(19, 4) NOT NULL,
    `attemptOrder` INTEGER NOT NULL DEFAULT 1,
    `status` ENUM('PENDING', 'ACCEPTED', 'REJECTED', 'TIMEOUT', 'SKIPPED') NOT NULL DEFAULT 'PENDING',
    `assignedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `respondedAt` DATETIME(3) NULL,
    `timeoutAt` DATETIME(3) NULL,
    `rejectionReason` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `cabin_order_assignments_cabinOrderId_idx`(`cabinOrderId`),
    INDEX `cabin_order_assignments_manufacturerId_idx`(`manufacturerId`),
    INDEX `cabin_order_assignments_status_idx`(`status`),
    INDEX `cabin_order_assignments_timeoutAt_idx`(`timeoutAt`),
    UNIQUE INDEX `cabin_order_assignments_cabinOrderId_manufacturerId_key`(`cabinOrderId`, `manufacturerId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `cabin_designs_modelId_idx` ON `cabin_designs`(`modelId`);

-- CreateIndex
CREATE INDEX `cabin_orders_assignmentState_idx` ON `cabin_orders`(`assignmentState`);

-- AddForeignKey
ALTER TABLE `cabin_options` ADD CONSTRAINT `cabin_options_groupId_fkey` FOREIGN KEY (`groupId`) REFERENCES `cabin_option_groups`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cabin_model_options` ADD CONSTRAINT `cabin_model_options_modelId_fkey` FOREIGN KEY (`modelId`) REFERENCES `cabin_models`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cabin_model_options` ADD CONSTRAINT `cabin_model_options_optionId_fkey` FOREIGN KEY (`optionId`) REFERENCES `cabin_options`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cabin_manufacturer_option_prices` ADD CONSTRAINT `cabin_manufacturer_option_prices_manufacturerId_fkey` FOREIGN KEY (`manufacturerId`) REFERENCES `trader_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cabin_manufacturer_option_prices` ADD CONSTRAINT `cabin_manufacturer_option_prices_optionId_fkey` FOREIGN KEY (`optionId`) REFERENCES `cabin_options`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cabin_design_selections` ADD CONSTRAINT `cabin_design_selections_designId_fkey` FOREIGN KEY (`designId`) REFERENCES `cabin_designs`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cabin_design_selections` ADD CONSTRAINT `cabin_design_selections_groupId_fkey` FOREIGN KEY (`groupId`) REFERENCES `cabin_option_groups`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cabin_design_selections` ADD CONSTRAINT `cabin_design_selections_optionId_fkey` FOREIGN KEY (`optionId`) REFERENCES `cabin_options`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cabin_designs` ADD CONSTRAINT `cabin_designs_manufacturerId_fkey` FOREIGN KEY (`manufacturerId`) REFERENCES `trader_profiles`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cabin_designs` ADD CONSTRAINT `cabin_designs_modelId_fkey` FOREIGN KEY (`modelId`) REFERENCES `cabin_models`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cabin_orders` ADD CONSTRAINT `cabin_orders_manufacturerId_fkey` FOREIGN KEY (`manufacturerId`) REFERENCES `trader_profiles`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cabin_order_assignments` ADD CONSTRAINT `cabin_order_assignments_cabinOrderId_fkey` FOREIGN KEY (`cabinOrderId`) REFERENCES `cabin_orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cabin_order_assignments` ADD CONSTRAINT `cabin_order_assignments_manufacturerId_fkey` FOREIGN KEY (`manufacturerId`) REFERENCES `trader_profiles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;


-- Backfill: every cabin order that predates the assignment chain already has a
-- manufacturer, so it is ASSIGNED by definition. Without this they would look
-- NOT_STARTED and the chain would try to offer already-built orders.
UPDATE `cabin_orders` SET `assignmentState` = 'ASSIGNED' WHERE `manufacturerId` IS NOT NULL;
