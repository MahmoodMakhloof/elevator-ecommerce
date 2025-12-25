-- Fix PaymentMethod enum to include PAYMOB
-- Run this on VPS: docker compose exec -T mysql mysql -u root -p<password> elevator_marketplace < fix-paymob-enum.sql

ALTER TABLE `orders` MODIFY `paymentMethod` ENUM('CASH_ON_DELIVERY', 'BANK_TRANSFER', 'MOBILE_WALLET', 'CARD', 'PAYMOB') NULL;

