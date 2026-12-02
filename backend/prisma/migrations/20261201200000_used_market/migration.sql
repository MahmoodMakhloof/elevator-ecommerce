-- Used / surplus market (سوق المستعمل): classifieds for used elevator equipment
-- and traders' new-old-stock. Montra is not a party. Additive only: new tables,
-- no change to existing ones. See docs/USED_MARKET.md.

-- CreateTable
CREATE TABLE `used_categories` (
    `id` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(60) NOT NULL,
    `nameAr` VARCHAR(100) NOT NULL,
    `nameEn` VARCHAR(100) NOT NULL,
    `icon` VARCHAR(60) NULL,
    `safetyCritical` BOOLEAN NOT NULL DEFAULT false,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `used_categories_slug_key`(`slug`),
    INDEX `used_categories_isActive_sortOrder_idx`(`isActive`, `sortOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Seed: the starting categories (admins add, rename, reorder and disable them).
INSERT INTO `used_categories` (`id`, `slug`, `nameAr`, `nameEn`, `icon`, `safetyCritical`, `sortOrder`, `isActive`, `createdAt`, `updatedAt`) VALUES
    ('5b0c9e10-0001-4000-8000-000000000001', 'full-elevator', 'مصعد كامل مفكك', 'Full elevator (dismantled)', 'business-outline', false, 10, true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
    ('5b0c9e10-0002-4000-8000-000000000002', 'machines-motors', 'ماكينات وموتورات', 'Machines & motors', 'cog-outline', false, 20, true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
    ('5b0c9e10-0003-4000-8000-000000000003', 'controllers', 'كنترولات', 'Controllers', 'hardware-chip-outline', false, 30, true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
    ('5b0c9e10-0004-4000-8000-000000000004', 'doors', 'أبواب', 'Doors', 'albums-outline', false, 40, true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
    ('5b0c9e10-0005-4000-8000-000000000005', 'cabins', 'كبائن', 'Cabins', 'cube-outline', false, 50, true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
    ('5b0c9e10-0006-4000-8000-000000000006', 'rails', 'سكك', 'Rails', 'git-commit-outline', false, 60, true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
    ('5b0c9e10-0007-4000-8000-000000000007', 'ropes', 'حبال', 'Ropes', 'link-outline', true, 70, true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
    ('5b0c9e10-0008-4000-8000-000000000008', 'escalator-parts', 'قطع سلالم متحركة', 'Escalator parts', 'trending-up-outline', false, 80, true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
    ('5b0c9e10-0009-4000-8000-000000000009', 'safety-components', 'قطع الأمان', 'Safety components', 'shield-checkmark-outline', true, 90, true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
    ('5b0c9e10-0010-4000-8000-000000000010', 'other', 'أخرى', 'Other', 'ellipsis-horizontal-outline', false, 1000, true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3));

-- CreateTable
CREATE TABLE `used_listings` (
    `id` VARCHAR(191) NOT NULL,
    `reference` VARCHAR(20) NOT NULL,
    `sellerUserId` VARCHAR(191) NOT NULL,
    `title` VARCHAR(150) NOT NULL,
    `description` TEXT NULL,
    `categoryId` VARCHAR(191) NOT NULL,
    `brand` VARCHAR(80) NULL,
    `model` VARCHAR(80) NULL,
    `year` INTEGER NULL,
    `condition` ENUM('WORKING_TESTED', 'NEEDS_SERVICE', 'FOR_PARTS', 'NEW_SURPLUS') NULL,
    `quantity` INTEGER NOT NULL DEFAULT 1,
    `priceMode` ENUM('FIXED', 'NEGOTIABLE') NOT NULL DEFAULT 'FIXED',
    `price` DECIMAL(15, 3) NULL,
    `currency` CHAR(3) NOT NULL,
    `currencyDecimals` INTEGER NOT NULL DEFAULT 2,
    `countryCode` CHAR(2) NOT NULL,
    `regionId` VARCHAR(191) NULL,
    `city` VARCHAR(100) NULL,
    `images` JSON NOT NULL,
    `documents` JSON NULL,
    `status` ENUM('PENDING_REVIEW', 'ACTIVE', 'RESERVED', 'SOLD', 'EXPIRED', 'REJECTED') NOT NULL DEFAULT 'ACTIVE',
    `safetyCritical` BOOLEAN NOT NULL DEFAULT false,
    `safetyFlag` BOOLEAN NOT NULL DEFAULT false,
    `publishedAt` DATETIME(3) NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `renewedAt` DATETIME(3) NULL,
    `expiryWarnedAt` DATETIME(3) NULL,
    `expiredNotifiedAt` DATETIME(3) NULL,
    `reservedAt` DATETIME(3) NULL,
    `soldAt` DATETIME(3) NULL,
    `reviewedById` VARCHAR(191) NULL,
    `reviewedAt` DATETIME(3) NULL,
    `rejectionReason` TEXT NULL,
    `hiddenAt` DATETIME(3) NULL,
    `hiddenReason` TEXT NULL,
    `hiddenById` VARCHAR(191) NULL,
    `fraudAt` DATETIME(3) NULL,
    `featuredUntil` DATETIME(3) NULL,
    `removedAt` DATETIME(3) NULL,
    `viewsCount` INTEGER NOT NULL DEFAULT 0,
    `revealsCount` INTEGER NOT NULL DEFAULT 0,
    `favoritesCount` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `used_listings_reference_key`(`reference`),
    INDEX `used_listings_status_countryCode_categoryId_idx`(`status`, `countryCode`, `categoryId`),
    INDEX `used_listings_sellerUserId_status_idx`(`sellerUserId`, `status`),
    INDEX `used_listings_status_expiresAt_idx`(`status`, `expiresAt`),
    INDEX `used_listings_categoryId_idx`(`categoryId`),
    INDEX `used_listings_sellerUserId_createdAt_idx`(`sellerUserId`, `createdAt`),
    INDEX `used_listings_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `used_favorites` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `listingId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `used_favorites_userId_listingId_key`(`userId`, `listingId`),
    INDEX `used_favorites_listingId_idx`(`listingId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `used_contact_reveals` (
    `id` VARCHAR(191) NOT NULL,
    `buyerUserId` VARCHAR(191) NOT NULL,
    `sellerUserId` VARCHAR(191) NOT NULL,
    `listingId` VARCHAR(191) NULL,
    `wantedReplyId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `reviewRequestedAt` DATETIME(3) NULL,

    UNIQUE INDEX `used_contact_reveals_buyerUserId_listingId_key`(`buyerUserId`, `listingId`),
    UNIQUE INDEX `used_contact_reveals_buyerUserId_wantedReplyId_key`(`buyerUserId`, `wantedReplyId`),
    INDEX `used_contact_reveals_sellerUserId_createdAt_idx`(`sellerUserId`, `createdAt`),
    INDEX `used_contact_reveals_reviewRequestedAt_createdAt_idx`(`reviewRequestedAt`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `used_seller_reviews` (
    `id` VARCHAR(191) NOT NULL,
    `sellerUserId` VARCHAR(191) NOT NULL,
    `buyerUserId` VARCHAR(191) NOT NULL,
    `revealId` VARCHAR(191) NOT NULL,
    `listingId` VARCHAR(191) NULL,
    `rating` INTEGER NOT NULL,
    `comment` TEXT NULL,
    `isPublic` BOOLEAN NOT NULL DEFAULT true,
    `excludedReason` VARCHAR(40) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `used_seller_reviews_revealId_key`(`revealId`),
    INDEX `used_seller_reviews_sellerUserId_createdAt_idx`(`sellerUserId`, `createdAt`),
    INDEX `used_seller_reviews_buyerUserId_idx`(`buyerUserId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `used_sellers` (
    `userId` VARCHAR(191) NOT NULL,
    `rating` DOUBLE NOT NULL DEFAULT 0,
    `ratingCount` INTEGER NOT NULL DEFAULT 0,
    `mutedAt` DATETIME(3) NULL,
    `mutedUntil` DATETIME(3) NULL,
    `muteReason` TEXT NULL,
    `mutedById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`userId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `used_wanted_ads` (
    `id` VARCHAR(191) NOT NULL,
    `reference` VARCHAR(20) NOT NULL,
    `buyerUserId` VARCHAR(191) NOT NULL,
    `title` VARCHAR(150) NOT NULL,
    `description` TEXT NULL,
    `categoryId` VARCHAR(191) NULL,
    `brand` VARCHAR(80) NULL,
    `maxBudget` DECIMAL(15, 3) NULL,
    `currency` CHAR(3) NOT NULL,
    `countryCode` CHAR(2) NOT NULL,
    `regionId` VARCHAR(191) NULL,
    `status` ENUM('OPEN', 'CLOSED', 'EXPIRED') NOT NULL DEFAULT 'OPEN',
    `expiresAt` DATETIME(3) NOT NULL,
    `notifiedCount` INTEGER NOT NULL DEFAULT 0,
    `notifiedAt` DATETIME(3) NULL,
    `closedAt` DATETIME(3) NULL,
    `hiddenAt` DATETIME(3) NULL,
    `hiddenReason` TEXT NULL,
    `hiddenById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `used_wanted_ads_reference_key`(`reference`),
    INDEX `used_wanted_ads_status_countryCode_idx`(`status`, `countryCode`),
    INDEX `used_wanted_ads_buyerUserId_createdAt_idx`(`buyerUserId`, `createdAt`),
    INDEX `used_wanted_ads_status_expiresAt_idx`(`status`, `expiresAt`),
    INDEX `used_wanted_ads_categoryId_idx`(`categoryId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `used_wanted_replies` (
    `id` VARCHAR(191) NOT NULL,
    `wantedId` VARCHAR(191) NOT NULL,
    `sellerUserId` VARCHAR(191) NOT NULL,
    `listingId` VARCHAR(191) NULL,
    `note` TEXT NULL,
    `hiddenAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `used_wanted_replies_wantedId_sellerUserId_key`(`wantedId`, `sellerUserId`),
    INDEX `used_wanted_replies_sellerUserId_idx`(`sellerUserId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `used_reports` (
    `id` VARCHAR(191) NOT NULL,
    `reporterUserId` VARCHAR(191) NOT NULL,
    `targetType` ENUM('LISTING', 'SELLER', 'WANTED') NOT NULL,
    `listingId` VARCHAR(191) NULL,
    `wantedId` VARCHAR(191) NULL,
    `sellerUserId` VARCHAR(191) NULL,
    `countryCode` CHAR(2) NULL,
    `reason` ENUM('SPAM', 'MISLEADING', 'ABUSIVE', 'FRAUD', 'NO_RESPONSE', 'PROHIBITED', 'OTHER') NOT NULL,
    `note` TEXT NULL,
    `status` ENUM('OPEN', 'RESOLVED', 'DISMISSED') NOT NULL DEFAULT 'OPEN',
    `action` ENUM('NONE', 'HIDE_CONTENT', 'MUTE_SELLER', 'MARK_FRAUD', 'HIDE_REVIEW') NULL,
    `resolutionNote` TEXT NULL,
    `resolvedById` VARCHAR(191) NULL,
    `resolvedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `used_reports_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `used_reports_countryCode_status_idx`(`countryCode`, `status`),
    INDEX `used_reports_reporterUserId_createdAt_idx`(`reporterUserId`, `createdAt`),
    INDEX `used_reports_sellerUserId_idx`(`sellerUserId`),
    INDEX `used_reports_listingId_idx`(`listingId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `used_favorites` ADD CONSTRAINT `used_favorites_listingId_fkey` FOREIGN KEY (`listingId`) REFERENCES `used_listings`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `used_wanted_replies` ADD CONSTRAINT `used_wanted_replies_wantedId_fkey` FOREIGN KEY (`wantedId`) REFERENCES `used_wanted_ads`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `used_listings` ADD CONSTRAINT `used_listings_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `used_categories`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `used_wanted_ads` ADD CONSTRAINT `used_wanted_ads_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `used_categories`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
