-- Services (PROVIDERS): public profiles of verified technicians/companies,
-- «اطلب فني» jobs with provider offers, contact reveals, ratings,
-- subscriptions (phase 2), bookings (phase 3, data model only) and reports.
-- Additive only: new tables (+ seeded service categories), no change to existing
-- ones (settings live in system_settings rows, category "providers").

-- CreateTable
CREATE TABLE `service_categories` (
    `id` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(60) NOT NULL,
    `nameAr` VARCHAR(100) NOT NULL,
    `nameEn` VARCHAR(100) NOT NULL,
    `translations` JSON NULL,
    `icon` VARCHAR(50) NULL,
    `group` ENUM('ELEVATOR', 'SITE_WORKS', 'ENGINEERING', 'LOGISTICS') NOT NULL DEFAULT 'ELEVATOR',
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `countries` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `service_categories_slug_key`(`slug`),
    INDEX `service_categories_group_sortOrder_idx`(`group`, `sortOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Seed: the initial categories (admins edit them at /dashboard/providers/categories).
INSERT IGNORE INTO `service_categories` (`id`, `slug`, `nameAr`, `nameEn`, `icon`, `group`, `sortOrder`, `updatedAt`) VALUES
    ('94f00439-6253-5b14-96fa-18f8c4b8d652', 'installation', 'تركيب مصاعد', 'Elevator installation', 'construct-outline', 'ELEVATOR', 0, CURRENT_TIMESTAMP(3)),
    ('d88e1437-41b6-51b4-b6aa-5872cfd064e4', 'maintenance', 'صيانة مصاعد', 'Elevator maintenance', 'build-outline', 'ELEVATOR', 1, CURRENT_TIMESTAMP(3)),
    ('0d7b769c-65e1-5955-85af-31f6ac47d529', 'repair', 'إصلاح أعطال', 'Repairs', 'hammer-outline', 'ELEVATOR', 2, CURRENT_TIMESTAMP(3)),
    ('2ddbd2d0-f683-54f9-a405-06dce1e894cd', 'modernization', 'تحديث المصاعد', 'Modernization', 'refresh-outline', 'ELEVATOR', 3, CURRENT_TIMESTAMP(3)),
    ('4ab528f2-9a5d-5bcf-96d9-9db191597d6d', 'inspection', 'فحص وشهادات سلامة', 'Inspection and safety certification', 'shield-checkmark-outline', 'ELEVATOR', 4, CURRENT_TIMESTAMP(3)),
    ('d021c467-8880-583c-8393-977bc614e39c', 'motor-rewinding', 'لف وإصلاح المواتير', 'Motor rewinding and repair', 'cog-outline', 'ELEVATOR', 5, CURRENT_TIMESTAMP(3)),
    ('750e3420-3ffb-5476-b193-2493e647da6d', 'scaffolding', 'سقالات', 'Scaffolding', 'grid-outline', 'SITE_WORKS', 6, CURRENT_TIMESTAMP(3)),
    ('997aef81-24aa-5bf9-bdec-3fd7ea5e9d02', 'civil-works', 'أعمال مدنية (البئر، الصبّ، غرفة الماكينة)', 'Civil works (shaft, concrete, machine room)', 'business-outline', 'SITE_WORKS', 7, CURRENT_TIMESTAMP(3)),
    ('4118f3af-2d1f-5a4f-b079-00238fd53c59', 'steel-structures', 'هياكل معدنية للمصاعد الخارجية', 'Steel structures for external elevators', 'git-network-outline', 'SITE_WORKS', 8, CURRENT_TIMESTAMP(3)),
    ('8c2e6479-daae-57d2-b21d-8f46460d83f8', 'electrical', 'كهرباء ولوحات', 'Electrical works and panels', 'flash-outline', 'SITE_WORKS', 9, CURRENT_TIMESTAMP(3)),
    ('31dc6e5a-beb5-5459-ab26-4b8afb2b6229', 'glass-cladding', 'زجاج وكلادينج', 'Glass and cladding', 'albums-outline', 'SITE_WORKS', 10, CURRENT_TIMESTAMP(3)),
    ('ac6a951b-935b-598c-bc5d-e05c9c9e9e7f', 'painting-finishing', 'دهانات وتشطيبات', 'Painting and finishing', 'color-palette-outline', 'SITE_WORKS', 11, CURRENT_TIMESTAMP(3)),
    ('1639cc77-e746-596e-bacc-221dc3bcc1c9', 'cranes-transport', 'أوناش ونقل معدات', 'Cranes and heavy transport', 'car-outline', 'LOGISTICS', 12, CURRENT_TIMESTAMP(3)),
    ('5164c68f-248b-5a77-b908-0f73e62f393a', 'survey-design', 'رفع مقاسات وتصميم هندسي', 'Shaft survey and engineering design', 'resize-outline', 'ENGINEERING', 13, CURRENT_TIMESTAMP(3));

-- CreateTable
CREATE TABLE `service_provider_profiles` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `kind` ENUM('TECHNICIAN', 'COMPANY') NOT NULL,
    `displayName` VARCHAR(150) NOT NULL,
    `logo` VARCHAR(500) NULL,
    `bio` TEXT NULL,
    `countryCode` CHAR(2) NOT NULL,
    `coversWholeCountry` BOOLEAN NOT NULL DEFAULT false,
    `yearsExperience` INTEGER NULL,
    `portfolio` JSON NULL,
    `rating` DOUBLE NOT NULL DEFAULT 0,
    `ratingCount` INTEGER NOT NULL DEFAULT 0,
    `responseRate` INTEGER NULL,
    `responseMinutes` INTEGER NULL,
    `jobsReceived` INTEGER NOT NULL DEFAULT 0,
    `offersSent` INTEGER NOT NULL DEFAULT 0,
    `statsUpdatedAt` DATETIME(3) NULL,
    `acceptingJobs` BOOLEAN NOT NULL DEFAULT true,
    `tier` ENUM('FREE', 'SUBSCRIBED', 'EXEMPT') NOT NULL DEFAULT 'FREE',
    `subscribedUntil` DATETIME(3) NULL,
    `mutedAt` DATETIME(3) NULL,
    `mutedUntil` DATETIME(3) NULL,
    `muteReason` TEXT NULL,
    `hiddenAt` DATETIME(3) NULL,
    `hiddenReason` TEXT NULL,
    `hiddenById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `service_provider_profiles_userId_key`(`userId`),
    INDEX `service_provider_profiles_countryCode_hiddenAt_idx`(`countryCode`, `hiddenAt`),
    INDEX `service_provider_profiles_rating_idx`(`rating`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `service_provider_services` (
    `id` VARCHAR(191) NOT NULL,
    `providerId` VARCHAR(191) NOT NULL,
    `categoryId` VARCHAR(191) NOT NULL,

    INDEX `service_provider_services_categoryId_idx`(`categoryId`),
    UNIQUE INDEX `service_provider_services_providerId_categoryId_key`(`providerId`, `categoryId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `service_provider_regions` (
    `id` VARCHAR(191) NOT NULL,
    `providerId` VARCHAR(191) NOT NULL,
    `regionId` VARCHAR(191) NOT NULL,

    INDEX `service_provider_regions_regionId_idx`(`regionId`),
    UNIQUE INDEX `service_provider_regions_providerId_regionId_key`(`providerId`, `regionId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `service_provider_brands` (
    `id` VARCHAR(191) NOT NULL,
    `providerId` VARCHAR(191) NOT NULL,
    `brand` VARCHAR(100) NOT NULL,

    INDEX `service_provider_brands_brand_idx`(`brand`),
    UNIQUE INDEX `service_provider_brands_providerId_brand_key`(`providerId`, `brand`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `service_jobs` (
    `id` VARCHAR(191) NOT NULL,
    `reference` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `categoryId` VARCHAR(191) NOT NULL,
    `title` VARCHAR(200) NOT NULL,
    `description` TEXT NULL,
    `elevator` JSON NULL,
    `brand` VARCHAR(100) NULL,
    `images` JSON NULL,
    `voiceNoteUrl` VARCHAR(500) NULL,
    `countryCode` CHAR(2) NOT NULL,
    `regionId` VARCHAR(191) NULL,
    `city` VARCHAR(100) NULL,
    `preferredTime` VARCHAR(200) NULL,
    `preferredDate` DATETIME(3) NULL,
    `urgent` BOOLEAN NOT NULL DEFAULT false,
    `source` ENUM('APP', 'WEB', 'WHATSAPP') NOT NULL DEFAULT 'APP',
    `status` ENUM('OPEN', 'CLOSED', 'EXPIRED', 'CANCELLED') NOT NULL DEFAULT 'OPEN',
    `expiresAt` DATETIME(3) NOT NULL,
    `closedAt` DATETIME(3) NULL,
    `offersCount` INTEGER NOT NULL DEFAULT 0,
    `offersNotified` INTEGER NOT NULL DEFAULT 0,
    `lastCustomerNoticeAt` DATETIME(3) NULL,
    `hiddenAt` DATETIME(3) NULL,
    `hiddenReason` TEXT NULL,
    `hiddenById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `service_jobs_reference_key`(`reference`),
    INDEX `service_jobs_countryCode_status_createdAt_idx`(`countryCode`, `status`, `createdAt`),
    INDEX `service_jobs_userId_createdAt_idx`(`userId`, `createdAt`),
    INDEX `service_jobs_status_expiresAt_idx`(`status`, `expiresAt`),
    INDEX `service_jobs_categoryId_status_idx`(`categoryId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `service_job_dispatches` (
    `id` VARCHAR(191) NOT NULL,
    `jobId` VARCHAR(191) NOT NULL,
    `providerId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `notifyPending` BOOLEAN NOT NULL DEFAULT false,
    `notifiedAt` DATETIME(3) NULL,
    `pushSentAt` DATETIME(3) NULL,
    `whatsappAt` DATETIME(3) NULL,
    `seenAt` DATETIME(3) NULL,
    `declinedAt` DATETIME(3) NULL,

    INDEX `service_job_dispatches_providerId_createdAt_idx`(`providerId`, `createdAt`),
    INDEX `service_job_dispatches_notifyPending_createdAt_idx`(`notifyPending`, `createdAt`),
    UNIQUE INDEX `service_job_dispatches_jobId_providerId_key`(`jobId`, `providerId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `service_job_offers` (
    `id` VARCHAR(191) NOT NULL,
    `jobId` VARCHAR(191) NOT NULL,
    `providerId` VARCHAR(191) NOT NULL,
    `visitFee` DECIMAL(15, 3) NULL,
    `estimateMin` DECIMAL(15, 3) NULL,
    `estimateMax` DECIMAL(15, 3) NULL,
    `currency` VARCHAR(3) NOT NULL,
    `availability` VARCHAR(200) NULL,
    `availableFrom` DATETIME(3) NULL,
    `note` TEXT NULL,
    `status` ENUM('ACTIVE', 'WITHDRAWN', 'EXPIRED') NOT NULL DEFAULT 'ACTIVE',
    `quotaCounted` BOOLEAN NOT NULL DEFAULT false,
    `hiddenAt` DATETIME(3) NULL,
    `hiddenReason` TEXT NULL,
    `hiddenById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `service_job_offers_providerId_createdAt_idx`(`providerId`, `createdAt`),
    INDEX `service_job_offers_jobId_status_idx`(`jobId`, `status`),
    UNIQUE INDEX `service_job_offers_jobId_providerId_key`(`jobId`, `providerId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `service_contact_reveals` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `providerId` VARCHAR(191) NOT NULL,
    `jobId` VARCHAR(191) NULL,
    `offerId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `reviewRequestedAt` DATETIME(3) NULL,

    INDEX `service_contact_reveals_userId_providerId_idx`(`userId`, `providerId`),
    INDEX `service_contact_reveals_providerId_createdAt_idx`(`providerId`, `createdAt`),
    INDEX `service_contact_reveals_reviewRequestedAt_createdAt_idx`(`reviewRequestedAt`, `createdAt`),
    UNIQUE INDEX `service_contact_reveals_userId_offerId_key`(`userId`, `offerId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `service_provider_reviews` (
    `id` VARCHAR(191) NOT NULL,
    `providerId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `revealId` VARCHAR(191) NOT NULL,
    `jobId` VARCHAR(191) NULL,
    `rating` INTEGER NOT NULL,
    `comment` TEXT NULL,
    `isPublic` BOOLEAN NOT NULL DEFAULT true,
    `excludedReason` VARCHAR(40) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `service_provider_reviews_revealId_key`(`revealId`),
    INDEX `service_provider_reviews_providerId_createdAt_idx`(`providerId`, `createdAt`),
    INDEX `service_provider_reviews_userId_idx`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `provider_subscriptions` (
    `id` VARCHAR(191) NOT NULL,
    `providerId` VARCHAR(191) NOT NULL,
    `months` INTEGER NOT NULL,
    `amount` DECIMAL(15, 3) NOT NULL,
    `currency` VARCHAR(3) NOT NULL,
    `countryCode` CHAR(2) NOT NULL,
    `method` VARCHAR(20) NOT NULL,
    `status` ENUM('PENDING', 'RECEIPT_SUBMITTED', 'ACTIVE', 'REJECTED', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
    `referenceCode` VARCHAR(191) NOT NULL,
    `proofImageUrl` VARCHAR(500) NULL,
    `proofAssetId` VARCHAR(191) NULL,
    `walletTransactionId` VARCHAR(191) NULL,
    `startsAt` DATETIME(3) NULL,
    `endsAt` DATETIME(3) NULL,
    `reviewedById` VARCHAR(191) NULL,
    `reviewedAt` DATETIME(3) NULL,
    `rejectionReason` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `provider_subscriptions_referenceCode_key`(`referenceCode`),
    UNIQUE INDEX `provider_subscriptions_proofAssetId_key`(`proofAssetId`),
    UNIQUE INDEX `provider_subscriptions_walletTransactionId_key`(`walletTransactionId`),
    INDEX `provider_subscriptions_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `provider_subscriptions_providerId_createdAt_idx`(`providerId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `service_bookings` (
    `id` VARCHAR(191) NOT NULL,
    `offerId` VARCHAR(191) NOT NULL,
    `jobId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `providerId` VARCHAR(191) NOT NULL,
    `visitFee` DECIMAL(15, 3) NOT NULL,
    `currency` VARCHAR(3) NOT NULL,
    `commissionPercent` DECIMAL(5, 2) NOT NULL,
    `commissionAmount` DECIMAL(15, 3) NOT NULL,
    `status` ENUM('PENDING_PAYMENT', 'PAID', 'CANCELLED', 'REFUNDED', 'SETTLED') NOT NULL DEFAULT 'PENDING_PAYMENT',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `service_bookings_offerId_key`(`offerId`),
    INDEX `service_bookings_userId_createdAt_idx`(`userId`, `createdAt`),
    INDEX `service_bookings_providerId_createdAt_idx`(`providerId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `service_reports` (
    `id` VARCHAR(191) NOT NULL,
    `reporterUserId` VARCHAR(191) NOT NULL,
    `reporterSide` VARCHAR(10) NOT NULL,
    `targetType` ENUM('OFFER', 'PROVIDER', 'JOB', 'CUSTOMER') NOT NULL,
    `jobId` VARCHAR(191) NULL,
    `offerId` VARCHAR(191) NULL,
    `providerId` VARCHAR(191) NULL,
    `targetUserId` VARCHAR(191) NULL,
    `countryCode` CHAR(2) NULL,
    `reason` ENUM('SPAM', 'MISLEADING', 'ABUSIVE', 'FRAUD', 'NO_RESPONSE', 'PROHIBITED', 'OTHER') NOT NULL,
    `note` TEXT NULL,
    `status` ENUM('OPEN', 'RESOLVED', 'DISMISSED') NOT NULL DEFAULT 'OPEN',
    `action` ENUM('NONE', 'HIDE_CONTENT', 'MUTE_PROVIDER', 'HIDE_PROVIDER', 'HIDE_REVIEW') NULL,
    `resolutionNote` TEXT NULL,
    `resolvedById` VARCHAR(191) NULL,
    `resolvedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `service_reports_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `service_reports_countryCode_status_idx`(`countryCode`, `status`),
    INDEX `service_reports_reporterUserId_createdAt_idx`(`reporterUserId`, `createdAt`),
    INDEX `service_reports_providerId_idx`(`providerId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `service_provider_profiles` ADD CONSTRAINT `service_provider_profiles_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `service_provider_profiles` ADD CONSTRAINT `service_provider_profiles_countryCode_fkey` FOREIGN KEY (`countryCode`) REFERENCES `geo_countries`(`code`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `service_provider_services` ADD CONSTRAINT `service_provider_services_providerId_fkey` FOREIGN KEY (`providerId`) REFERENCES `service_provider_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `service_provider_services` ADD CONSTRAINT `service_provider_services_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `service_categories`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `service_provider_regions` ADD CONSTRAINT `service_provider_regions_providerId_fkey` FOREIGN KEY (`providerId`) REFERENCES `service_provider_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `service_provider_regions` ADD CONSTRAINT `service_provider_regions_regionId_fkey` FOREIGN KEY (`regionId`) REFERENCES `regions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `service_provider_brands` ADD CONSTRAINT `service_provider_brands_providerId_fkey` FOREIGN KEY (`providerId`) REFERENCES `service_provider_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `service_jobs` ADD CONSTRAINT `service_jobs_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `service_jobs` ADD CONSTRAINT `service_jobs_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `service_categories`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `service_jobs` ADD CONSTRAINT `service_jobs_countryCode_fkey` FOREIGN KEY (`countryCode`) REFERENCES `geo_countries`(`code`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `service_jobs` ADD CONSTRAINT `service_jobs_regionId_fkey` FOREIGN KEY (`regionId`) REFERENCES `regions`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `service_job_dispatches` ADD CONSTRAINT `service_job_dispatches_jobId_fkey` FOREIGN KEY (`jobId`) REFERENCES `service_jobs`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `service_job_dispatches` ADD CONSTRAINT `service_job_dispatches_providerId_fkey` FOREIGN KEY (`providerId`) REFERENCES `service_provider_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `service_job_offers` ADD CONSTRAINT `service_job_offers_jobId_fkey` FOREIGN KEY (`jobId`) REFERENCES `service_jobs`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `service_job_offers` ADD CONSTRAINT `service_job_offers_providerId_fkey` FOREIGN KEY (`providerId`) REFERENCES `service_provider_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `service_contact_reveals` ADD CONSTRAINT `service_contact_reveals_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `service_contact_reveals` ADD CONSTRAINT `service_contact_reveals_providerId_fkey` FOREIGN KEY (`providerId`) REFERENCES `service_provider_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `service_contact_reveals` ADD CONSTRAINT `service_contact_reveals_offerId_fkey` FOREIGN KEY (`offerId`) REFERENCES `service_job_offers`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `service_provider_reviews` ADD CONSTRAINT `service_provider_reviews_providerId_fkey` FOREIGN KEY (`providerId`) REFERENCES `service_provider_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `service_provider_reviews` ADD CONSTRAINT `service_provider_reviews_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `service_provider_reviews` ADD CONSTRAINT `service_provider_reviews_revealId_fkey` FOREIGN KEY (`revealId`) REFERENCES `service_contact_reveals`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `provider_subscriptions` ADD CONSTRAINT `provider_subscriptions_providerId_fkey` FOREIGN KEY (`providerId`) REFERENCES `service_provider_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `service_bookings` ADD CONSTRAINT `service_bookings_offerId_fkey` FOREIGN KEY (`offerId`) REFERENCES `service_job_offers`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
