-- Tenders (مناقصات): customers call for sealed bids from verified companies
-- (and, for SUPPLY, approved parts traders). Additive only: new tables, no
-- change to existing ones. See docs/TENDERS.md.

-- CreateTable
CREATE TABLE `tenders` (
    `id` VARCHAR(191) NOT NULL,
    `reference` VARCHAR(20) NOT NULL,
    `customerId` VARCHAR(191) NOT NULL,
    `title` VARCHAR(200) NOT NULL,
    `description` TEXT NULL,
    `services` JSON NOT NULL,
    `hasSupply` BOOLEAN NOT NULL DEFAULT false,
    `countryCode` CHAR(2) NOT NULL,
    `regionId` VARCHAR(191) NULL,
    `currency` CHAR(3) NOT NULL,
    `currencyDecimals` INTEGER NOT NULL DEFAULT 2,
    `deadline` DATETIME(3) NOT NULL,
    `siteVisitNote` TEXT NULL,
    `sourceProjectId` VARCHAR(191) NULL,
    `status` ENUM('DRAFT', 'PENDING_PAYMENT', 'OPEN', 'CLOSED', 'AWARDED', 'CANCELLED', 'EXPIRED_NO_BIDS') NOT NULL DEFAULT 'DRAFT',
    `creationFee` DECIMAL(15, 3) NOT NULL DEFAULT 0,
    `entryFee` DECIMAL(15, 3) NOT NULL DEFAULT 0,
    `publishedAt` DATETIME(3) NULL,
    `announcedAt` DATETIME(3) NULL,
    `closedAt` DATETIME(3) NULL,
    `closedEarly` BOOLEAN NOT NULL DEFAULT false,
    `awardedBidId` VARCHAR(191) NULL,
    `awardedAt` DATETIME(3) NULL,
    `winnerRevealId` VARCHAR(191) NULL,
    `rateRequestedAt` DATETIME(3) NULL,
    `expiredAt` DATETIME(3) NULL,
    `cancelledAt` DATETIME(3) NULL,
    `cancelledBy` VARCHAR(10) NULL,
    `cancelReason` TEXT NULL,
    `hiddenAt` DATETIME(3) NULL,
    `hiddenById` VARCHAR(191) NULL,
    `hideReason` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `tenders_reference_key`(`reference`),
    UNIQUE INDEX `tenders_awardedBidId_key`(`awardedBidId`),
    INDEX `tenders_status_deadline_idx`(`status`, `deadline`),
    INDEX `tenders_customerId_createdAt_idx`(`customerId`, `createdAt`),
    INDEX `tenders_countryCode_status_deadline_idx`(`countryCode`, `status`, `deadline`),
    INDEX `tenders_status_announcedAt_idx`(`status`, `announcedAt`),
    INDEX `tenders_status_awardedAt_idx`(`status`, `awardedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `tender_items` (
    `id` VARCHAR(191) NOT NULL,
    `tenderId` VARCHAR(191) NOT NULL,
    `itemId` VARCHAR(191) NULL,
    `name` VARCHAR(300) NOT NULL,
    `specs` TEXT NULL,
    `quantity` DECIMAL(15, 3) NOT NULL,
    `unit` VARCHAR(30) NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,

    INDEX `tender_items_tenderId_sortOrder_idx`(`tenderId`, `sortOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `tender_files` (
    `id` VARCHAR(191) NOT NULL,
    `filename` VARCHAR(100) NOT NULL,
    `originalName` VARCHAR(255) NOT NULL,
    `mimeType` VARCHAR(120) NOT NULL,
    `sizeBytes` INTEGER NOT NULL,
    `uploaderId` VARCHAR(191) NOT NULL,
    `tenderId` VARCHAR(191) NULL,
    `bidId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `tender_files_filename_key`(`filename`),
    INDEX `tender_files_tenderId_idx`(`tenderId`),
    INDEX `tender_files_bidId_idx`(`bidId`),
    INDEX `tender_files_uploaderId_createdAt_idx`(`uploaderId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `tender_participants` (
    `id` VARCHAR(191) NOT NULL,
    `tenderId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `kind` ENUM('COMPANY', 'TRADER') NOT NULL,
    `traderId` VARCHAR(191) NULL,
    `status` ENUM('PENDING_PAYMENT', 'JOINED', 'REFUNDED') NOT NULL DEFAULT 'PENDING_PAYMENT',
    `joinedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `tender_participants_tenderId_userId_key`(`tenderId`, `userId`),
    INDEX `tender_participants_userId_status_idx`(`userId`, `status`),
    INDEX `tender_participants_tenderId_status_idx`(`tenderId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `tender_bids` (
    `id` VARCHAR(191) NOT NULL,
    `tenderId` VARCHAR(191) NOT NULL,
    `participantId` VARCHAR(191) NOT NULL,
    `totalAmount` DECIMAL(15, 3) NOT NULL,
    `breakdown` JSON NULL,
    `lines` JSON NULL,
    `executionDays` INTEGER NULL,
    `warranty` VARCHAR(200) NULL,
    `paymentTerms` TEXT NULL,
    `notes` TEXT NULL,
    `status` ENUM('SUBMITTED', 'WITHDRAWN') NOT NULL DEFAULT 'SUBMITTED',
    `submittedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `withdrawnAt` DATETIME(3) NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `tender_bids_participantId_key`(`participantId`),
    INDEX `tender_bids_tenderId_status_idx`(`tenderId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `tender_payments` (
    `id` VARCHAR(191) NOT NULL,
    `tenderId` VARCHAR(191) NOT NULL,
    `participantId` VARCHAR(191) NULL,
    `payerId` VARCHAR(191) NOT NULL,
    `purpose` ENUM('CREATION', 'ENTRY') NOT NULL,
    `method` ENUM('WALLET', 'BANK_TRANSFER', 'FREE') NOT NULL,
    `amount` DECIMAL(15, 3) NOT NULL,
    `currency` CHAR(3) NOT NULL,
    `status` ENUM('PENDING', 'RECEIPT_SUBMITTED', 'CONFIRMED', 'REJECTED', 'CANCELLED', 'REFUNDED', 'REFUND_DUE') NOT NULL DEFAULT 'PENDING',
    `referenceCode` VARCHAR(30) NOT NULL,
    `proofImageUrl` VARCHAR(191) NULL,
    `proofAssetId` VARCHAR(191) NULL,
    `walletTxId` VARCHAR(191) NULL,
    `refundTxId` VARCHAR(191) NULL,
    `refundedAt` DATETIME(3) NULL,
    `refundReference` VARCHAR(120) NULL,
    `reviewedById` VARCHAR(191) NULL,
    `reviewedAt` DATETIME(3) NULL,
    `rejectionReason` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `tender_payments_referenceCode_key`(`referenceCode`),
    UNIQUE INDEX `tender_payments_proofAssetId_key`(`proofAssetId`),
    INDEX `tender_payments_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `tender_payments_tenderId_purpose_idx`(`tenderId`, `purpose`),
    INDEX `tender_payments_payerId_createdAt_idx`(`payerId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `tender_reviews` (
    `id` VARCHAR(191) NOT NULL,
    `tenderId` VARCHAR(191) NOT NULL,
    `customerId` VARCHAR(191) NOT NULL,
    `bidderUserId` VARCHAR(191) NOT NULL,
    `rating` INTEGER NOT NULL,
    `comment` TEXT NULL,
    `excludedReason` VARCHAR(40) NULL,
    `isPublic` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `tender_reviews_tenderId_key`(`tenderId`),
    INDEX `tender_reviews_bidderUserId_createdAt_idx`(`bidderUserId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `tender_items` ADD CONSTRAINT `tender_items_tenderId_fkey` FOREIGN KEY (`tenderId`) REFERENCES `tenders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `tender_files` ADD CONSTRAINT `tender_files_tenderId_fkey` FOREIGN KEY (`tenderId`) REFERENCES `tenders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `tender_files` ADD CONSTRAINT `tender_files_bidId_fkey` FOREIGN KEY (`bidId`) REFERENCES `tender_bids`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `tender_participants` ADD CONSTRAINT `tender_participants_tenderId_fkey` FOREIGN KEY (`tenderId`) REFERENCES `tenders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `tender_bids` ADD CONSTRAINT `tender_bids_tenderId_fkey` FOREIGN KEY (`tenderId`) REFERENCES `tenders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `tender_bids` ADD CONSTRAINT `tender_bids_participantId_fkey` FOREIGN KEY (`participantId`) REFERENCES `tender_participants`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `tender_payments` ADD CONSTRAINT `tender_payments_tenderId_fkey` FOREIGN KEY (`tenderId`) REFERENCES `tenders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `tender_reviews` ADD CONSTRAINT `tender_reviews_tenderId_fkey` FOREIGN KEY (`tenderId`) REFERENCES `tenders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
