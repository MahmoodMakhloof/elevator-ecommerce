-- Quote cart (v11/quote-backend). Additive only: new nullable columns and indexes.

-- Requests posted together (POST /market/requests/batch) share a batch id;
-- a request may come from a store catalog item (no FK: items can be deleted);
-- the customer's own note on a catalog-linked request.
ALTER TABLE `part_requests` ADD COLUMN `batchId` VARCHAR(36) NULL,
    ADD COLUMN `storeItemId` VARCHAR(191) NULL,
    ADD COLUMN `customerNote` TEXT NULL;

-- CreateIndex
CREATE INDEX `part_requests_batchId_idx` ON `part_requests`(`batchId`);

-- CreateIndex
CREATE INDEX `part_requests_storeItemId_idx` ON `part_requests`(`storeItemId`);
