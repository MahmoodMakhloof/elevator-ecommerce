-- AlterTable
ALTER TABLE `orders` ADD COLUMN `traderId` VARCHAR(191) NULL;

-- CreateIndex
CREATE INDEX `orders_traderId_idx` ON `orders`(`traderId`);

-- AddForeignKey
ALTER TABLE `orders` ADD CONSTRAINT `orders_traderId_fkey` FOREIGN KEY (`traderId`) REFERENCES `trader_profiles`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
