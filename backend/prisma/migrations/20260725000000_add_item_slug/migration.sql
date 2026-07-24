-- AlterTable: Arabic-preserving URL slug for SEO product pages
ALTER TABLE `items` ADD COLUMN `slug` VARCHAR(191) NULL;

-- CreateIndex
CREATE UNIQUE INDEX `items_slug_key` ON `items`(`slug`);
