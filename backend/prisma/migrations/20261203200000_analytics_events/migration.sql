-- Usage analytics (reorg phase 1 / workstream 1B): one table of usage events,
-- validated against backend/src/analytics/event-catalogue.ts. Additive only.

-- CreateTable
CREATE TABLE `analytics_events` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(64) NOT NULL,
    `occurredAt` DATETIME(3) NOT NULL,
    `receivedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `userId` VARCHAR(191) NULL,
    `anonymousId` VARCHAR(64) NULL,
    `surface` ENUM('CUSTOMER_APP', 'BUSINESS_APP', 'WEB_CLIENT', 'WEB_TRADER', 'WEB_ADMIN', 'SERVER') NOT NULL,
    `countryCode` CHAR(2) NULL,
    `props` JSON NULL,

    INDEX `analytics_events_name_occurredAt_idx`(`name`, `occurredAt`),
    INDEX `analytics_events_occurredAt_idx`(`occurredAt`),
    INDEX `analytics_events_surface_occurredAt_idx`(`surface`, `occurredAt`),
    INDEX `analytics_events_userId_occurredAt_idx`(`userId`, `occurredAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
