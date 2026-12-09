-- Growth item 6: trader monthly performance report (additive only).
ALTER TABLE `trader_profiles` ADD COLUMN `monthlyReportOptOut` BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE `trader_monthly_reports` (
    `id` VARCHAR(191) NOT NULL,
    `traderId` VARCHAR(191) NOT NULL,
    `month` CHAR(7) NOT NULL,
    `status` VARCHAR(20) NOT NULL,
    `channels` VARCHAR(40) NOT NULL DEFAULT '',
    `received` INTEGER NOT NULL DEFAULT 0,
    `replied` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `trader_monthly_reports_traderId_month_key`(`traderId`, `month`),
    INDEX `trader_monthly_reports_month_idx`(`month`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `trader_monthly_reports` ADD CONSTRAINT `trader_monthly_reports_traderId_fkey` FOREIGN KEY (`traderId`) REFERENCES `trader_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
