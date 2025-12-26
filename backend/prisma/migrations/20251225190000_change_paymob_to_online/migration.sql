-- AlterEnum: Change PAYMOB to ONLINE in PaymentMethod enum
-- Step 1: Add ONLINE to enum (MySQL doesn't support direct enum modification)
ALTER TABLE `orders` MODIFY COLUMN `paymentMethod` ENUM('CASH_ON_DELIVERY', 'BANK_TRANSFER', 'MOBILE_WALLET', 'CARD', 'PAYMOB', 'ONLINE') NULL;

-- Step 2: Update existing PAYMOB values to ONLINE
UPDATE `orders` SET `paymentMethod` = 'ONLINE' WHERE `paymentMethod` = 'PAYMOB';

-- Step 3: Remove PAYMOB from enum (keep only the values we want)
ALTER TABLE `orders` MODIFY COLUMN `paymentMethod` ENUM('CASH_ON_DELIVERY', 'BANK_TRANSFER', 'MOBILE_WALLET', 'CARD', 'ONLINE') NULL;

