-- AlterTable
ALTER TABLE `items` ADD COLUMN `mpn` VARCHAR(100) NULL,
    ADD COLUMN `oemPartNumbers` JSON NULL,
    ADD COLUMN `partSearchKey` VARCHAR(1000) NULL;

-- AlterTable
ALTER TABLE `part_requests` MODIFY `status` ENUM('DRAFT', 'OPEN', 'CLOSED', 'EXPIRED', 'CANCELLED') NOT NULL DEFAULT 'OPEN';

-- CreateTable
CREATE TABLE `integration_clients` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `keyPrefix` VARCHAR(16) NOT NULL,
    `keyHash` CHAR(64) NOT NULL,
    `scopes` JSON NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `webhookUrl` VARCHAR(500) NULL,
    `webhookSecretVersion` INTEGER NOT NULL DEFAULT 1,
    `rateLimitPerMin` INTEGER NOT NULL DEFAULT 120,
    `lastUsedAt` DATETIME(3) NULL,
    `createdById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `integration_clients_keyHash_key`(`keyHash`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `external_account_links` (
    `id` VARCHAR(191) NOT NULL,
    `clientId` VARCHAR(191) NOT NULL,
    `externalTenantId` VARCHAR(100) NOT NULL,
    `externalUserId` VARCHAR(100) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `linkedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `revokedAt` DATETIME(3) NULL,
    `revokedBy` VARCHAR(16) NULL,

    INDEX `external_account_links_userId_revokedAt_idx`(`userId`, `revokedAt`),
    UNIQUE INDEX `external_account_links_clientId_externalTenantId_externalUse_key`(`clientId`, `externalTenantId`, `externalUserId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `integration_link_challenges` (
    `id` VARCHAR(191) NOT NULL,
    `clientId` VARCHAR(191) NOT NULL,
    `externalTenantId` VARCHAR(100) NOT NULL,
    `externalUserId` VARCHAR(100) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `phone` VARCHAR(20) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `expiresAt` DATETIME(3) NOT NULL,
    `consumedAt` DATETIME(3) NULL,

    INDEX `integration_link_challenges_clientId_externalTenantId_extern_idx`(`clientId`, `externalTenantId`, `externalUserId`, `phone`),
    INDEX `integration_link_challenges_expiresAt_idx`(`expiresAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `integration_rfq_origins` (
    `id` VARCHAR(191) NOT NULL,
    `partRequestId` VARCHAR(191) NOT NULL,
    `clientId` VARCHAR(191) NOT NULL,
    `linkId` VARCHAR(191) NOT NULL,
    `externalTenantId` VARCHAR(100) NOT NULL,
    `externalRef` VARCHAR(160) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `integration_rfq_origins_partRequestId_key`(`partRequestId`),
    UNIQUE INDEX `integration_rfq_origins_clientId_externalRef_key`(`clientId`, `externalRef`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `integration_outbox` (
    `id` VARCHAR(191) NOT NULL,
    `clientId` VARCHAR(191) NOT NULL,
    `eventId` VARCHAR(36) NOT NULL,
    `eventType` VARCHAR(60) NOT NULL,
    `subjectType` VARCHAR(32) NOT NULL,
    `subjectId` VARCHAR(64) NOT NULL,
    `payload` JSON NOT NULL,
    `status` VARCHAR(12) NOT NULL DEFAULT 'PENDING',
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `nextAttemptAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `lastError` VARCHAR(500) NULL,
    `lastStatusCode` INTEGER NULL,
    `deliveredAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `integration_outbox_eventId_key`(`eventId`),
    INDEX `integration_outbox_status_nextAttemptAt_idx`(`status`, `nextAttemptAt`),
    INDEX `integration_outbox_clientId_createdAt_idx`(`clientId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `integration_audit_logs` (
    `id` VARCHAR(191) NOT NULL,
    `clientId` VARCHAR(191) NULL,
    `keyPrefix` VARCHAR(16) NULL,
    `method` VARCHAR(8) NOT NULL,
    `path` VARCHAR(200) NOT NULL,
    `outcome` INTEGER NOT NULL,
    `reason` VARCHAR(60) NULL,
    `ip` VARCHAR(45) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `integration_audit_logs_clientId_createdAt_idx`(`clientId`, `createdAt`),
    INDEX `integration_audit_logs_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `external_account_links` ADD CONSTRAINT `external_account_links_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `integration_clients`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `external_account_links` ADD CONSTRAINT `external_account_links_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `integration_link_challenges` ADD CONSTRAINT `integration_link_challenges_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `integration_clients`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `integration_rfq_origins` ADD CONSTRAINT `integration_rfq_origins_partRequestId_fkey` FOREIGN KEY (`partRequestId`) REFERENCES `part_requests`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `integration_rfq_origins` ADD CONSTRAINT `integration_rfq_origins_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `integration_clients`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `integration_outbox` ADD CONSTRAINT `integration_outbox_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `integration_clients`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

