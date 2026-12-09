-- Concierge items 4 + 3. Additive only.

-- Item 4: supplier-search tasks for requests nobody answered.
CREATE TABLE `supplier_tasks` (
    `id` VARCHAR(191) NOT NULL,
    `countryCode` CHAR(2) NOT NULL,
    `categoryId` VARCHAR(191) NULL,
    `regionId` VARCHAR(191) NULL,
    `partKey` VARCHAR(80) NOT NULL DEFAULT '',
    `label` VARCHAR(200) NOT NULL,
    `requestsCount` INTEGER NOT NULL DEFAULT 0,
    `status` ENUM('OPEN', 'IN_PROGRESS', 'TRADER_ADDED', 'NONE') NOT NULL DEFAULT 'OPEN',
    `assigneeId` VARCHAR(191) NULL,
    `traderId` VARCHAR(191) NULL,
    `note` TEXT NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `closedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `supplier_tasks_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `supplier_tasks_countryCode_categoryId_regionId_idx`(`countryCode`, `categoryId`, `regionId`),
    INDEX `supplier_tasks_traderId_idx`(`traderId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Item 3: offers an admin entered on behalf of a trader, with cost / sell / margin (admin-only).
ALTER TABLE `part_offers` ADD COLUMN `source` VARCHAR(10) NOT NULL DEFAULT 'TRADER',
    ADD COLUMN `createdByAdminId` VARCHAR(191) NULL,
    ADD COLUMN `montraBranded` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `costAmount` DECIMAL(15, 3) NULL,
    ADD COLUMN `sellAmount` DECIMAL(15, 3) NULL,
    ADD COLUMN `marginAmount` DECIMAL(15, 3) NULL;
CREATE INDEX `part_offers_source_createdAt_idx` ON `part_offers`(`source`, `createdAt`);

-- Deals Montra fulfils itself: value, margin and the admin-tracked fulfilment status.
ALTER TABLE `market_deals` ADD COLUMN `costAmount` DECIMAL(15, 3) NULL,
    ADD COLUMN `sellAmount` DECIMAL(15, 3) NULL,
    ADD COLUMN `marginAmount` DECIMAL(15, 3) NULL,
    ADD COLUMN `fulfilmentStatus` VARCHAR(16) NULL,
    ADD COLUMN `fulfilmentNote` VARCHAR(500) NULL,
    ADD COLUMN `fulfilmentUpdatedAt` DATETIME(3) NULL,
    ADD COLUMN `fulfilmentById` VARCHAR(191) NULL;
CREATE INDEX `market_deals_fulfilmentStatus_answeredAt_idx` ON `market_deals`(`fulfilmentStatus`, `answeredAt`);
