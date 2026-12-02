-- ONE SUPPLIER SELECTION (docs/SUPPLIER_SELECTION.md, reorg phase 2B): every
-- assignment records why the supplier got the sub-order (PRICED | FALLBACK |
-- MANUAL) and, for a manual admin assignment, the admin's reason. Additive;
-- rows written before this migration keep NULL.

-- AlterTable
ALTER TABLE `sub_order_assignments` ADD COLUMN `selectionReason` VARCHAR(16) NULL,
    ADD COLUMN `selectionNote` TEXT NULL;
