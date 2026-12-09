-- Concierge item 6: Google Search Console daily pull. Additive only.
CREATE TABLE `search_console_rows` (
    `id` VARCHAR(191) NOT NULL,
    `date` DATE NOT NULL,
    `page` VARCHAR(300) NOT NULL,
    `query` VARCHAR(200) NOT NULL,
    `clicks` INTEGER NOT NULL DEFAULT 0,
    `impressions` INTEGER NOT NULL DEFAULT 0,
    `avgPosition` DOUBLE NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `search_console_rows_date_idx`(`date`),
    INDEX `search_console_rows_query_date_idx`(`query`, `date`),
    INDEX `search_console_rows_page_date_idx`(`page`, `date`),
    UNIQUE INDEX `search_console_rows_date_page_query_key`(`date`, `page`, `query`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `search_console_syncs` (
    `id` VARCHAR(191) NOT NULL,
    `day` DATE NOT NULL,
    `status` VARCHAR(8) NOT NULL,
    `rows` INTEGER NOT NULL DEFAULT 0,
    `message` VARCHAR(300) NULL,
    `syncedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `search_console_syncs_day_key`(`day`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
