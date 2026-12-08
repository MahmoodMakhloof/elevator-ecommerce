-- v11 roles: «أعمال سابقة» (proof photos per service a technician/company offers),
-- the «other» service with free text, and declaredRole backfilled from the
-- verified pro type. Additive only: two new tables, three nullable columns,
-- one seeded category, and a backfill that only fills NULLs.

-- AlterTable
ALTER TABLE `service_provider_profiles` ADD COLUMN `otherServices` VARCHAR(200) NULL;

-- AlterTable
ALTER TABLE `service_jobs` ADD COLUMN `otherService` VARCHAR(120) NULL;

-- CreateTable
CREATE TABLE `provider_works` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `categoryId` VARCHAR(191) NOT NULL,
    `caption` VARCHAR(300) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `provider_works_categoryId_idx`(`categoryId`),
    UNIQUE INDEX `provider_works_userId_categoryId_key`(`userId`, `categoryId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `provider_work_photos` (
    `id` VARCHAR(191) NOT NULL,
    `workId` VARCHAR(191) NOT NULL,
    `url` VARCHAR(500) NOT NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `hiddenAt` DATETIME(3) NULL,
    `hiddenReason` VARCHAR(300) NULL,
    `hiddenById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `provider_work_photos_workId_sortOrder_idx`(`workId`, `sortOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `provider_works` ADD CONSTRAINT `provider_works_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `provider_works` ADD CONSTRAINT `provider_works_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `service_categories`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `provider_work_photos` ADD CONSTRAINT `provider_work_photos_workId_fkey` FOREIGN KEY (`workId`) REFERENCES `provider_works`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- Seed: «خدمات أخرى» (the job / provider says which in free text). Admins can rename or deactivate it.
INSERT IGNORE INTO `service_categories` (`id`, `slug`, `nameAr`, `nameEn`, `icon`, `group`, `sortOrder`, `updatedAt`) VALUES
    ('6f3d2a91-8c4e-5b7a-9e1d-4c2b8a7f6e30', 'other', 'خدمات أخرى', 'Other services', 'ellipsis-horizontal-outline', 'SITE_WORKS', 99, CURRENT_TIMESTAMP(3));

-- Backfill: a verified technician/company who never answered «ما الذي يصفك؟»
-- gets their verified type, so the role home (driven by declaredRole) is unchanged
-- for them. Only NULLs are filled: an explicit choice (OWNER included) is kept.
UPDATE `users` SET `declaredRole` = CAST(`proType` AS CHAR) WHERE `declaredRole` IS NULL AND `proType` IS NOT NULL;
