-- OTP ABUSE HARDENING (security audit 2026-12-07).
-- Additive only: three nullable columns and three indexes on phone_otps.
--  deliveredAt: only codes WhatsApp/SMS accepted count toward the global and
--               per-country daily caps (failed sends no longer pause sign-in);
--  requestIp:   per-IP daily cap;
--  country:     per-destination-country daily cap.
-- Existing rows keep NULL (they age out of the rolling 24 h window).

-- AlterTable
ALTER TABLE `phone_otps` ADD COLUMN `deliveredAt` DATETIME(3) NULL,
    ADD COLUMN `requestIp` VARCHAR(45) NULL,
    ADD COLUMN `country` CHAR(2) NULL;

-- CreateIndex
CREATE INDEX `phone_otps_deliveredAt_idx` ON `phone_otps`(`deliveredAt`);

-- CreateIndex
CREATE INDEX `phone_otps_requestIp_createdAt_idx` ON `phone_otps`(`requestIp`, `createdAt`);

-- CreateIndex
CREATE INDEX `phone_otps_country_deliveredAt_idx` ON `phone_otps`(`country`, `deliveredAt`);
