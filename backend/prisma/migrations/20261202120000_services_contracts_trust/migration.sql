-- Services COMPLETE (agent COMPLETE-SERVICES): maintenance contracts and their
-- visits, service deal confirmation («اتفقت مع مين؟ بكام؟»), provider trust
-- badge columns, tender teaser scale + post-award follow-up, and the company's
-- rating of the customer. Additive only: new tables, new nullable/defaulted columns.

-- AlterTable
ALTER TABLE `service_provider_profiles`
    ADD COLUMN `confirmedDeals` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `dealRatingShare` INTEGER NULL,
    ADD COLUMN `activeContracts` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `badgesUpdatedAt` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `tenders`
    ADD COLUMN `buildingType` VARCHAR(20) NULL,
    ADD COLUMN `floors` INTEGER NULL,
    ADD COLUMN `elevatorsCount` INTEGER NULL,
    ADD COLUMN `valueBand` VARCHAR(12) NULL,
    ADD COLUMN `followUpAt` DATETIME(3) NULL,
    ADD COLUMN `ownerProgress` VARCHAR(12) NULL,
    ADD COLUMN `ownerProgressAt` DATETIME(3) NULL,
    ADD COLUMN `bidderProgress` VARCHAR(12) NULL,
    ADD COLUMN `bidderProgressAt` DATETIME(3) NULL;

-- CreateTable
CREATE TABLE `tender_customer_reviews` (
    `id` VARCHAR(191) NOT NULL,
    `tenderId` VARCHAR(191) NOT NULL,
    `customerId` VARCHAR(191) NOT NULL,
    `bidderUserId` VARCHAR(191) NOT NULL,
    `rating` INTEGER NOT NULL,
    `comment` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `tender_customer_reviews_tenderId_key`(`tenderId`),
    INDEX `tender_customer_reviews_customerId_idx`(`customerId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `service_contracts` (
    `id` VARCHAR(191) NOT NULL,
    `reference` VARCHAR(20) NOT NULL,
    `providerId` VARCHAR(191) NOT NULL,
    `customerId` VARCHAR(191) NOT NULL,
    `jobId` VARCHAR(191) NULL,
    `renewalOfId` VARCHAR(191) NULL,
    `status` ENUM('PROPOSED', 'ACTIVE', 'DECLINED', 'WITHDRAWN', 'EXPIRED', 'CANCELLED', 'COMPLETED') NOT NULL DEFAULT 'PROPOSED',
    `elevatorsCount` INTEGER NOT NULL,
    `buildingAddress` VARCHAR(300) NOT NULL,
    `brand` VARCHAR(100) NULL,
    `countryCode` CHAR(2) NOT NULL,
    `regionId` VARCHAR(191) NULL,
    `city` VARCHAR(100) NULL,
    `monthlyPrice` DECIMAL(15, 3) NOT NULL,
    `currency` VARCHAR(3) NOT NULL,
    `currencyDecimals` INTEGER NOT NULL DEFAULT 2,
    `visitsPerMonth` INTEGER NOT NULL,
    `months` INTEGER NOT NULL,
    `startDate` DATETIME(3) NOT NULL,
    `endDate` DATETIME(3) NOT NULL,
    `terms` TEXT NULL,
    `billing` VARCHAR(20) NOT NULL DEFAULT 'OFF_PLATFORM',
    `acceptedAt` DATETIME(3) NULL,
    `declinedAt` DATETIME(3) NULL,
    `declineReason` TEXT NULL,
    `withdrawnAt` DATETIME(3) NULL,
    `expiredAt` DATETIME(3) NULL,
    `completedAt` DATETIME(3) NULL,
    `cancelledAt` DATETIME(3) NULL,
    `cancelledBy` VARCHAR(10) NULL,
    `cancelReason` TEXT NULL,
    `renewalNoticeAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `service_contracts_reference_key`(`reference`),
    INDEX `service_contracts_customerId_status_idx`(`customerId`, `status`),
    INDEX `service_contracts_providerId_status_idx`(`providerId`, `status`),
    INDEX `service_contracts_status_endDate_idx`(`status`, `endDate`),
    INDEX `service_contracts_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `service_contracts_countryCode_status_idx`(`countryCode`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `service_contract_visits` (
    `id` VARCHAR(191) NOT NULL,
    `contractId` VARCHAR(191) NOT NULL,
    `seq` INTEGER NOT NULL,
    `dueDate` DATETIME(3) NOT NULL,
    `status` ENUM('SCHEDULED', 'LOGGED', 'CONFIRMED', 'DISPUTED', 'MISSED', 'CANCELLED') NOT NULL DEFAULT 'SCHEDULED',
    `visitedAt` DATETIME(3) NULL,
    `notes` TEXT NULL,
    `photos` JSON NULL,
    `issues` JSON NULL,
    `loggedAt` DATETIME(3) NULL,
    `confirmedAt` DATETIME(3) NULL,
    `confirmedBy` VARCHAR(10) NULL,
    `disputeNote` TEXT NULL,
    `reminderAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `service_contract_visits_contractId_seq_key`(`contractId`, `seq`),
    INDEX `service_contract_visits_status_dueDate_idx`(`status`, `dueDate`),
    INDEX `service_contract_visits_status_loggedAt_idx`(`status`, `loggedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `service_deals` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `jobId` VARCHAR(191) NULL,
    `revealId` VARCHAR(191) NULL,
    `providerId` VARCHAR(191) NULL,
    `answer` ENUM('HIRED', 'HIRED_ELSEWHERE', 'NOT_YET', 'NO_DEAL') NULL,
    `price` DECIMAL(15, 3) NULL,
    `currency` VARCHAR(3) NULL,
    `note` VARCHAR(500) NULL,
    `countryCode` CHAR(2) NULL,
    `asks` INTEGER NOT NULL DEFAULT 0,
    `askedAt` DATETIME(3) NULL,
    `nextAskAt` DATETIME(3) NULL,
    `answeredAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `service_deals_jobId_key`(`jobId`),
    UNIQUE INDEX `service_deals_revealId_key`(`revealId`),
    INDEX `service_deals_userId_answeredAt_idx`(`userId`, `answeredAt`),
    INDEX `service_deals_nextAskAt_idx`(`nextAskAt`),
    INDEX `service_deals_providerId_answer_idx`(`providerId`, `answer`),
    INDEX `service_deals_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `tender_customer_reviews` ADD CONSTRAINT `tender_customer_reviews_tenderId_fkey` FOREIGN KEY (`tenderId`) REFERENCES `tenders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `service_contracts` ADD CONSTRAINT `service_contracts_providerId_fkey` FOREIGN KEY (`providerId`) REFERENCES `service_provider_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `service_contract_visits` ADD CONSTRAINT `service_contract_visits_contractId_fkey` FOREIGN KEY (`contractId`) REFERENCES `service_contracts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `service_deals` ADD CONSTRAINT `service_deals_providerId_fkey` FOREIGN KEY (`providerId`) REFERENCES `service_provider_profiles`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
