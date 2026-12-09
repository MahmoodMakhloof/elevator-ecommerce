-- Growth item 5: QR codes + source tracking. Additive only: three new tables.

-- CreateTable
CREATE TABLE `growth_qr_codes` (
    `id` VARCHAR(191) NOT NULL,
    `kind` ENUM('SHOP', 'CAMPAIGN') NOT NULL,
    `code` VARCHAR(16) NOT NULL,
    `label` VARCHAR(120) NOT NULL,
    `traderId` VARCHAR(191) NULL,
    `campaign` VARCHAR(80) NULL,
    `countryCode` CHAR(2) NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `scans` INTEGER NOT NULL DEFAULT 0,
    `lastScanAt` DATETIME(3) NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `growth_qr_codes_code_key`(`code`),
    INDEX `growth_qr_codes_traderId_idx`(`traderId`),
    INDEX `growth_qr_codes_kind_isActive_idx`(`kind`, `isActive`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `part_request_attributions` (
    `id` VARCHAR(191) NOT NULL,
    `requestId` VARCHAR(191) NOT NULL,
    `channel` VARCHAR(16) NOT NULL,
    `utmSource` VARCHAR(80) NULL,
    `utmMedium` VARCHAR(80) NULL,
    `utmCampaign` VARCHAR(120) NULL,
    `utmContent` VARCHAR(120) NULL,
    `utmTerm` VARCHAR(120) NULL,
    `qrCode` VARCHAR(16) NULL,
    `shopTraderId` VARCHAR(191) NULL,
    `refCode` VARCHAR(32) NULL,
    `landingPath` VARCHAR(300) NULL,
    `fbclid` VARCHAR(200) NULL,
    `gclid` VARCHAR(200) NULL,
    `capturedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `part_request_attributions_requestId_key`(`requestId`),
    INDEX `part_request_attributions_channel_createdAt_idx`(`channel`, `createdAt`),
    INDEX `part_request_attributions_shopTraderId_createdAt_idx`(`shopTraderId`, `createdAt`),
    INDEX `part_request_attributions_qrCode_idx`(`qrCode`),
    INDEX `part_request_attributions_utmCampaign_idx`(`utmCampaign`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `user_attributions` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `channel` VARCHAR(16) NOT NULL,
    `utmSource` VARCHAR(80) NULL,
    `utmMedium` VARCHAR(80) NULL,
    `utmCampaign` VARCHAR(120) NULL,
    `utmContent` VARCHAR(120) NULL,
    `utmTerm` VARCHAR(120) NULL,
    `qrCode` VARCHAR(16) NULL,
    `shopTraderId` VARCHAR(191) NULL,
    `refCode` VARCHAR(32) NULL,
    `landingPath` VARCHAR(300) NULL,
    `fbclid` VARCHAR(200) NULL,
    `gclid` VARCHAR(200) NULL,
    `capturedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `user_attributions_userId_key`(`userId`),
    INDEX `user_attributions_channel_createdAt_idx`(`channel`, `createdAt`),
    INDEX `user_attributions_refCode_idx`(`refCode`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `part_request_attributions` ADD CONSTRAINT `part_request_attributions_requestId_fkey` FOREIGN KEY (`requestId`) REFERENCES `part_requests`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_attributions` ADD CONSTRAINT `user_attributions_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
