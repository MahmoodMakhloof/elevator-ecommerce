-- Growth item 7: admin growth dashboard. Additive only: three indexes + one table.

-- CreateIndex
CREATE INDEX `part_requests_createdAt_idx` ON `part_requests`(`createdAt`);

-- CreateIndex
CREATE INDEX `part_offers_requestId_createdAt_idx` ON `part_offers`(`requestId`, `createdAt`);

-- CreateIndex
CREATE INDEX `part_request_dispatches_createdAt_idx` ON `part_request_dispatches`(`createdAt`);

-- CreateTable
CREATE TABLE `growth_campaign_spend` (
    `id` VARCHAR(191) NOT NULL,
    `channel` VARCHAR(16) NOT NULL,
    `campaign` VARCHAR(120) NULL,
    `countryCode` CHAR(2) NOT NULL,
    `currency` CHAR(3) NOT NULL,
    `amount` DECIMAL(19, 4) NOT NULL,
    `periodStart` DATE NOT NULL,
    `periodEnd` DATE NOT NULL,
    `note` VARCHAR(300) NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `growth_campaign_spend_countryCode_channel_periodStart_idx`(`countryCode`, `channel`, `periodStart`),
    INDEX `growth_campaign_spend_periodStart_periodEnd_idx`(`periodStart`, `periodEnd`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
