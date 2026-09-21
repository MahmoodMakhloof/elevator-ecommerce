-- AlterTable
-- Regenerating offers can't delete a supplier_offers row a project_quotes
-- row still references (project_quotes_offerId_fkey is ON DELETE RESTRICT).
-- isCurrent lets OffersService keep stale-but-referenced offers in the
-- table (for the quote trail / accept-offer-by-id) while every "current
-- offers" listing filters them out.
ALTER TABLE `supplier_offers` ADD COLUMN `isCurrent` BOOLEAN NOT NULL DEFAULT true;

-- CreateIndex
CREATE INDEX `supplier_offers_projectId_isCurrent_idx` ON `supplier_offers`(`projectId`, `isCurrent`);
