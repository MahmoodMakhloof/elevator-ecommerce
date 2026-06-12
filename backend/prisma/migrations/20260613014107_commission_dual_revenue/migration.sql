-- Dual-revenue commission breakdown:
-- margin (total dues) = priceMargin (sellingPrice - supplierPrice)
--                     + supplierCommission (degressive banded commission on supplierPrice)
ALTER TABLE `commission_records` ADD COLUMN `priceMargin` DOUBLE NOT NULL DEFAULT 0,
    ADD COLUMN `supplierCommission` DOUBLE NOT NULL DEFAULT 0;
