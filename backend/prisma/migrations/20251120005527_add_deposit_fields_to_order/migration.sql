-- AlterTable
ALTER TABLE `orders` ADD COLUMN `depositAmount` DOUBLE NULL,
    ADD COLUMN `depositPaid` BOOLEAN NOT NULL DEFAULT false;
