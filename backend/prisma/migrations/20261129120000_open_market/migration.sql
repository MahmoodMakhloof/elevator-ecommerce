-- Open market: part requests answered by traders' offers, phone (WhatsApp OTP)
-- sign-in, push device tokens.
-- Additive, except users.email becomes NULLable (phone-only accounts). Existing
-- rows are untouched; rolling the application back needs no schema change
-- as long as no phone-only account was created.

-- AlterTable
ALTER TABLE `users` MODIFY `email` VARCHAR(191) NULL,
    ADD COLUMN `loginPhone` VARCHAR(191) NULL,
    ADD COLUMN `loginPhoneVerifiedAt` DATETIME(3) NULL;

-- CreateIndex
CREATE UNIQUE INDEX `users_loginPhone_key` ON `users`(`loginPhone`);

-- AlterTable
ALTER TABLE `notifications` MODIFY `type` ENUM('ORDER_CREATED', 'ORDER_STATUS_CHANGED', 'ORDER_CANCELLED', 'SUPPORT_TICKET_CREATED', 'SUPPORT_TICKET_UPDATED', 'PRODUCT_LOW_STOCK', 'PAYMENT_RECEIVED', 'SYSTEM_ALERT', 'RETURN_REQUESTED', 'RETURN_STATUS_UPDATED', 'ITEM_REQUEST_SUBMITTED', 'ITEM_REQUEST_REVIEWED', 'LISTING_PRICE_FLAGGED', 'SERVICE_REQUEST_CREATED', 'SERVICE_REQUEST_UPDATED', 'PARTNER_APPLICATION_SUBMITTED', 'QUOTE_REQUEST_SUBMITTED', 'QUOTE_REQUEST_ANSWERED', 'PART_REQUEST_NEW', 'PART_OFFER_RECEIVED') NOT NULL;

-- AlterTable
ALTER TABLE `reviews` ADD COLUMN `partOfferId` VARCHAR(191) NULL;

-- CreateIndex
CREATE INDEX `reviews_partOfferId_idx` ON `reviews`(`partOfferId`);
CREATE UNIQUE INDEX `reviews_userId_partOfferId_key` ON `reviews`(`userId`, `partOfferId`);

-- CreateTable
CREATE TABLE `phone_otps` (
    `id` VARCHAR(191) NOT NULL,
    `phone` VARCHAR(191) NOT NULL,
    `codeHash` VARCHAR(191) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `consumedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `phone_otps_phone_createdAt_idx`(`phone`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `device_tokens` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `token` VARCHAR(255) NOT NULL,
    `platform` VARCHAR(16) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `lastSeenAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `device_tokens_token_key`(`token`),
    INDEX `device_tokens_userId_idx`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `trader_categories` (
    `id` VARCHAR(191) NOT NULL,
    `traderId` VARCHAR(191) NOT NULL,
    `categoryId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `trader_categories_categoryId_idx`(`categoryId`),
    UNIQUE INDEX `trader_categories_traderId_categoryId_key`(`traderId`, `categoryId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `part_requests` (
    `id` VARCHAR(191) NOT NULL,
    `reference` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `categoryId` VARCHAR(191) NULL,
    `title` VARCHAR(200) NOT NULL,
    `description` TEXT NULL,
    `images` JSON NULL,
    `voiceNoteUrl` VARCHAR(500) NULL,
    `brand` VARCHAR(100) NULL,
    `specs` JSON NULL,
    `quantity` INTEGER NOT NULL DEFAULT 1,
    `governorate` VARCHAR(100) NOT NULL,
    `city` VARCHAR(100) NULL,
    `source` ENUM('APP', 'WEB', 'WHATSAPP') NOT NULL DEFAULT 'APP',
    `status` ENUM('OPEN', 'CLOSED', 'EXPIRED', 'CANCELLED') NOT NULL DEFAULT 'OPEN',
    `expiresAt` DATETIME(3) NOT NULL,
    `closedAt` DATETIME(3) NULL,
    `offersCount` INTEGER NOT NULL DEFAULT 0,
    `offersNotified` INTEGER NOT NULL DEFAULT 0,
    `lastCustomerNoticeAt` DATETIME(3) NULL,
    `staleAlertedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `part_requests_reference_key`(`reference`),
    INDEX `part_requests_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `part_requests_userId_createdAt_idx`(`userId`, `createdAt`),
    INDEX `part_requests_categoryId_status_idx`(`categoryId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `part_request_dispatches` (
    `id` VARCHAR(191) NOT NULL,
    `requestId` VARCHAR(191) NOT NULL,
    `traderId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `pushSentAt` DATETIME(3) NULL,
    `seenAt` DATETIME(3) NULL,
    `whatsappAt` DATETIME(3) NULL,
    `remindedAt` DATETIME(3) NULL,
    `declinedAt` DATETIME(3) NULL,

    UNIQUE INDEX `part_request_dispatches_requestId_traderId_key`(`requestId`, `traderId`),
    INDEX `part_request_dispatches_traderId_createdAt_idx`(`traderId`, `createdAt`),
    INDEX `part_request_dispatches_seenAt_whatsappAt_createdAt_idx`(`seenAt`, `whatsappAt`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `part_offers` (
    `id` VARCHAR(191) NOT NULL,
    `requestId` VARCHAR(191) NOT NULL,
    `traderId` VARCHAR(191) NOT NULL,
    `options` JSON NOT NULL,
    `minPrice` DECIMAL(12, 2) NOT NULL,
    `currency` VARCHAR(3) NOT NULL DEFAULT 'EGP',
    `isAgent` BOOLEAN NULL,
    `origin` VARCHAR(100) NULL,
    `warrantyMonths` INTEGER NULL,
    `deliveryDays` INTEGER NULL,
    `note` TEXT NULL,
    `validUntil` DATETIME(3) NOT NULL,
    `status` ENUM('ACTIVE', 'WITHDRAWN', 'EXPIRED') NOT NULL DEFAULT 'ACTIVE',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `part_offers_requestId_traderId_key`(`requestId`, `traderId`),
    INDEX `part_offers_requestId_status_idx`(`requestId`, `status`),
    INDEX `part_offers_traderId_createdAt_idx`(`traderId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `part_offer_contact_reveals` (
    `id` VARCHAR(191) NOT NULL,
    `offerId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `reviewRequestedAt` DATETIME(3) NULL,

    UNIQUE INDEX `part_offer_contact_reveals_offerId_userId_key`(`offerId`, `userId`),
    INDEX `part_offer_contact_reveals_reviewRequestedAt_createdAt_idx`(`reviewRequestedAt`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `reviews` ADD CONSTRAINT `reviews_partOfferId_fkey` FOREIGN KEY (`partOfferId`) REFERENCES `part_offers`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `device_tokens` ADD CONSTRAINT `device_tokens_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `trader_categories` ADD CONSTRAINT `trader_categories_traderId_fkey` FOREIGN KEY (`traderId`) REFERENCES `trader_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `trader_categories` ADD CONSTRAINT `trader_categories_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `categories`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `part_requests` ADD CONSTRAINT `part_requests_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `part_requests` ADD CONSTRAINT `part_requests_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `categories`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `part_request_dispatches` ADD CONSTRAINT `part_request_dispatches_requestId_fkey` FOREIGN KEY (`requestId`) REFERENCES `part_requests`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `part_request_dispatches` ADD CONSTRAINT `part_request_dispatches_traderId_fkey` FOREIGN KEY (`traderId`) REFERENCES `trader_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `part_offers` ADD CONSTRAINT `part_offers_requestId_fkey` FOREIGN KEY (`requestId`) REFERENCES `part_requests`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `part_offers` ADD CONSTRAINT `part_offers_traderId_fkey` FOREIGN KEY (`traderId`) REFERENCES `trader_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `part_offer_contact_reveals` ADD CONSTRAINT `part_offer_contact_reveals_offerId_fkey` FOREIGN KEY (`offerId`) REFERENCES `part_offers`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `part_offer_contact_reveals` ADD CONSTRAINT `part_offer_contact_reveals_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
