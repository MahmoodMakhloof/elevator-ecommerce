-- Reorg phase 1 / workstream 1D: archive the data of retired systems, then the
-- code is removed (docs/ARCHIVE.md). Nothing is dropped: every table is
-- RENAMEd to archive_<name> with its rows. The archived tables keep their
-- columns, primary keys and indexes (index names unchanged) but lose every
-- foreign key, so they never block deleting a live user / trader / item /
-- order. schema.prisma declares them as @@ignore models (no Prisma Client API).
--
--   Montra-managed project awarding: supplier_offers, supplier_offer_items,
--     project_quotes, project_orders, project_order_items
--   Manual cart pricing (quote requests): quote_requests, quote_request_items
--   Per-item supplier assignment: order_assignments
--   Dead pricing rules: pricing_rules
--   Card gateway (Paymob) remnants: payment_transactions

-- 1. Foreign keys from LIVE tables into archived ones. The columns
--    (delivery_notes.projectOrderId, commission_records.projectOrderId) and
--    their indexes stay: they still identify the archived project order.
ALTER TABLE `delivery_notes` DROP FOREIGN KEY `delivery_notes_projectOrderId_fkey`;
ALTER TABLE `commission_records` DROP FOREIGN KEY `commission_records_projectOrderId_fkey`;

-- 2. Foreign keys OF the archived tables.
ALTER TABLE `project_quotes` DROP FOREIGN KEY `project_quotes_projectId_fkey`;
ALTER TABLE `project_quotes` DROP FOREIGN KEY `project_quotes_offerId_fkey`;
ALTER TABLE `project_quotes` DROP FOREIGN KEY `project_quotes_publishedById_fkey`;
ALTER TABLE `supplier_offer_items` DROP FOREIGN KEY `supplier_offer_items_offerId_fkey`;
ALTER TABLE `supplier_offer_items` DROP FOREIGN KEY `supplier_offer_items_bomItemId_fkey`;
ALTER TABLE `supplier_offer_items` DROP FOREIGN KEY `supplier_offer_items_itemId_fkey`;
ALTER TABLE `supplier_offer_items` DROP FOREIGN KEY `supplier_offer_items_supplierId_fkey`;
ALTER TABLE `supplier_offers` DROP FOREIGN KEY `supplier_offers_projectId_fkey`;
ALTER TABLE `supplier_offers` DROP FOREIGN KEY `supplier_offers_supplierId_fkey`;
ALTER TABLE `project_order_items` DROP FOREIGN KEY `project_order_items_projectOrderId_fkey`;
ALTER TABLE `project_order_items` DROP FOREIGN KEY `project_order_items_itemId_fkey`;
ALTER TABLE `project_orders` DROP FOREIGN KEY `project_orders_projectId_fkey`;
ALTER TABLE `project_orders` DROP FOREIGN KEY `project_orders_userId_fkey`;
ALTER TABLE `project_orders` DROP FOREIGN KEY `project_orders_traderId_fkey`;
ALTER TABLE `quote_request_items` DROP FOREIGN KEY `quote_request_items_quoteRequestId_fkey`;
ALTER TABLE `order_assignments` DROP FOREIGN KEY `order_assignments_orderId_fkey`;
ALTER TABLE `order_assignments` DROP FOREIGN KEY `order_assignments_supplierId_fkey`;
ALTER TABLE `order_assignments` DROP FOREIGN KEY `order_assignments_itemId_fkey`;
-- itemId had no explicit index: MySQL created one named after the constraint
-- for the FK, and it outlives the FK. Drop it so the table matches schema.prisma.
ALTER TABLE `order_assignments` DROP INDEX `order_assignments_itemId_fkey`;
ALTER TABLE `payment_transactions` DROP FOREIGN KEY `payment_transactions_orderId_fkey`;

-- 3. Projects waiting in the retired quoting flow go back to the free tool's
--    DRAFT (their quotes are in archive_project_quotes). ORDERED projects
--    keep their status: their BOM stays read-only as the basis of the
--    archived project orders.
UPDATE `projects` SET `status` = 'DRAFT' WHERE `status` IN ('PENDING_QUOTES', 'QUOTED');

-- 4. Archive (rename keeps every row).
RENAME TABLE
  `supplier_offers` TO `archive_supplier_offers`,
  `supplier_offer_items` TO `archive_supplier_offer_items`,
  `project_quotes` TO `archive_project_quotes`,
  `project_orders` TO `archive_project_orders`,
  `project_order_items` TO `archive_project_order_items`,
  `quote_requests` TO `archive_quote_requests`,
  `quote_request_items` TO `archive_quote_request_items`,
  `order_assignments` TO `archive_order_assignments`,
  `pricing_rules` TO `archive_pricing_rules`,
  `payment_transactions` TO `archive_payment_transactions`;
