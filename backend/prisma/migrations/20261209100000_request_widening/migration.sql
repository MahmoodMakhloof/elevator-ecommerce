-- Growth item 2: auto-widening of requests that stay without enough offers.
-- Additive only: a nullable timestamp and a counter with a default.
ALTER TABLE `part_requests` ADD COLUMN `widenedAt` DATETIME(3) NULL,
    ADD COLUMN `widenSteps` INTEGER NOT NULL DEFAULT 0;
