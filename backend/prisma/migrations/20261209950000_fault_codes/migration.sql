-- Growth item 3: fault-code library. Additive only: three new tables, no data.

-- CreateTable
CREATE TABLE `fault_code_brands` (
    `id` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(80) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `nameAr` VARCHAR(120) NULL,
    `kind` VARCHAR(16) NOT NULL DEFAULT 'CONTROL',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `fault_code_brands_slug_key`(`slug`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fault_code_models` (
    `id` VARCHAR(191) NOT NULL,
    `brandId` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(80) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `version` VARCHAR(60) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `fault_code_models_brandId_slug_key`(`brandId`, `slug`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fault_codes` (
    `id` VARCHAR(191) NOT NULL,
    `modelId` VARCHAR(191) NOT NULL,
    `code` VARCHAR(40) NOT NULL,
    `codeSlug` VARCHAR(60) NOT NULL,
    `meaningAr` TEXT NOT NULL,
    `meaningEn` TEXT NULL,
    `causesAr` JSON NULL,
    `causesEn` JSON NULL,
    `checkStepsAr` JSON NULL,
    `checkStepsEn` JSON NULL,
    `relatedItemIds` JSON NULL,
    `relatedCategoryIds` JSON NULL,
    `sourceType` ENUM('MANUFACTURER_MANUAL', 'VERIFIED_TECHNICIAN') NOT NULL,
    `sourceNote` VARCHAR(500) NOT NULL,
    `sourceUrl` VARCHAR(500) NULL,
    `status` ENUM('DRAFT', 'REVIEWED') NOT NULL DEFAULT 'DRAFT',
    `reviewedById` VARCHAR(191) NULL,
    `reviewedAt` DATETIME(3) NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `updatedById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `fault_codes_status_updatedAt_idx`(`status`, `updatedAt`),
    UNIQUE INDEX `fault_codes_modelId_code_key`(`modelId`, `code`),
    UNIQUE INDEX `fault_codes_modelId_codeSlug_key`(`modelId`, `codeSlug`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `fault_code_models` ADD CONSTRAINT `fault_code_models_brandId_fkey` FOREIGN KEY (`brandId`) REFERENCES `fault_code_brands`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fault_codes` ADD CONSTRAINT `fault_codes_modelId_fkey` FOREIGN KEY (`modelId`) REFERENCES `fault_code_models`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
