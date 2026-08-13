-- CreateTable: product manufacturers, used as catalog metadata on items.
-- Unrelated to cabin manufacturers, which are users with a trader profile.
CREATE TABLE `brands` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `nameAr` VARCHAR(191) NULL,
    `slug` VARCHAR(191) NOT NULL,
    `logo` VARCHAR(191) NULL,
    `description` TEXT NULL,
    `descriptionAr` TEXT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `order` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `brands_name_key`(`name`),
    UNIQUE INDEX `brands_slug_key`(`slug`),
    INDEX `brands_slug_idx`(`slug`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AlterTable: nullable link from an item to its brand. The existing `brand`
-- text column is deliberately left in place as a denormalised fallback.
ALTER TABLE `items` ADD COLUMN `brandId` VARCHAR(191) NULL;

-- CreateIndex
CREATE INDEX `items_brandId_idx` ON `items`(`brandId`);

-- AddForeignKey: ON DELETE SET NULL — removing a brand must never cascade
-- into deleting products.
ALTER TABLE `items` ADD CONSTRAINT `items_brandId_fkey`
    FOREIGN KEY (`brandId`) REFERENCES `brands`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
