-- AlterTable
ALTER TABLE `items` ADD COLUMN `seoTitle` VARCHAR(255) NULL,
    ADD COLUMN `seoDescription` VARCHAR(500) NULL;

-- AlterTable
ALTER TABLE `brands` ADD COLUMN `seoTitle` VARCHAR(255) NULL,
    ADD COLUMN `seoDescription` VARCHAR(500) NULL,
    ADD COLUMN `aliases` JSON NULL,
    ADD COLUMN `country` VARCHAR(191) NULL,
    ADD COLUMN `faq` JSON NULL;
