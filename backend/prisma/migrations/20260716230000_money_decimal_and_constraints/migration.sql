-- AlterTable
ALTER TABLE `cabin_designs` MODIFY `estimatedPrice` DECIMAL(19, 4) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE `cabin_door_styles` MODIFY `priceModifier` DECIMAL(19, 4) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE `cabin_floor_options` MODIFY `priceModifier` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    MODIFY `pricePerSqM` DECIMAL(19, 4) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE `cabin_materials` MODIFY `priceModifier` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    MODIFY `pricePerSqM` DECIMAL(19, 4) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE `cabin_orders` MODIFY `manufacturerPrice` DECIMAL(19, 4) NOT NULL,
    MODIFY `platformMarkup` DECIMAL(19, 4) NOT NULL,
    MODIFY `total` DECIMAL(19, 4) NOT NULL,
    MODIFY `shippingCost` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    MODIFY `tax` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    MODIFY `commissionAmount` DECIMAL(19, 4) NULL,
    MODIFY `depositAmount` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    MODIFY `depositPercent` DECIMAL(19, 4) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE `cabin_pricing_profiles` MODIFY `basePrice` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    MODIFY `pricePerCubicMeter` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    MODIFY `pricePerExtraDoor` DECIMAL(19, 4) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE `commission_invoices` MODIFY `totalCommission` DECIMAL(19, 4) NOT NULL;

-- AlterTable
ALTER TABLE `commission_ledger_entries` MODIFY `amount` DECIMAL(19, 4) NOT NULL,
    MODIFY `balanceBefore` DECIMAL(19, 4) NOT NULL,
    MODIFY `balanceAfter` DECIMAL(19, 4) NOT NULL;

-- AlterTable
ALTER TABLE `commission_records` MODIFY `supplierPrice` DECIMAL(19, 4) NOT NULL,
    MODIFY `sellingPrice` DECIMAL(19, 4) NOT NULL,
    MODIFY `margin` DECIMAL(19, 4) NOT NULL,
    MODIFY `reversedAmount` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    MODIFY `priceMargin` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    MODIFY `supplierCommission` DECIMAL(19, 4) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE `customer_wallets` MODIFY `balance` DECIMAL(19, 4) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE `deposit_transactions` MODIFY `amount` DECIMAL(19, 4) NOT NULL,
    MODIFY `duesCollected` DECIMAL(19, 4) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE `invoices` MODIFY `subtotal` DECIMAL(19, 4) NOT NULL,
    MODIFY `platformFee` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    MODIFY `vatAmount` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    MODIFY `total` DECIMAL(19, 4) NOT NULL;

-- AlterTable
ALTER TABLE `listing_price_history` MODIFY `oldPrice` DECIMAL(19, 4) NULL,
    MODIFY `newPrice` DECIMAL(19, 4) NOT NULL;

-- AlterTable
ALTER TABLE `order_items` ADD COLUMN `reservedSupplierId` VARCHAR(191) NULL,
    MODIFY `price` DECIMAL(19, 4) NOT NULL,
    MODIFY `subtotal` DECIMAL(19, 4) NOT NULL,
    MODIFY `internalSupplierPrice` DECIMAL(19, 4) NULL,
    MODIFY `adminMargin` DECIMAL(19, 4) NULL;

-- AlterTable
ALTER TABLE `orders` ADD COLUMN `stockReservedAtCheckout` BOOLEAN NOT NULL DEFAULT false,
    MODIFY `total` DECIMAL(19, 4) NOT NULL,
    MODIFY `shippingCost` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    MODIFY `tax` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    MODIFY `internalSupplierPrice` DECIMAL(19, 4) NULL,
    MODIFY `adminMargin` DECIMAL(19, 4) NULL,
    MODIFY `loyaltyDiscount` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    MODIFY `depositAmount` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    MODIFY `depositPercent` DECIMAL(19, 4) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE `project_order_items` MODIFY `unitPrice` DECIMAL(19, 4) NOT NULL,
    MODIFY `totalPrice` DECIMAL(19, 4) NOT NULL;

-- AlterTable
ALTER TABLE `project_orders` MODIFY `total` DECIMAL(19, 4) NOT NULL,
    MODIFY `shippingCost` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    MODIFY `tax` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    MODIFY `commissionAmount` DECIMAL(19, 4) NULL;

-- AlterTable
ALTER TABLE `sub_orders` MODIFY `total` DECIMAL(19, 4) NOT NULL,
    MODIFY `internalPrice` DECIMAL(19, 4) NULL,
    MODIFY `adminMargin` DECIMAL(19, 4) NULL,
    MODIFY `shippingCost` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    MODIFY `commissionAmount` DECIMAL(19, 4) NULL;

-- AlterTable
ALTER TABLE `supplier_listings` MODIFY `supplierPrice` DECIMAL(19, 4) NOT NULL,
    MODIFY `shippingCost` DECIMAL(19, 4) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE `supplier_offer_items` MODIFY `unitPrice` DECIMAL(19, 4) NOT NULL,
    MODIFY `totalPrice` DECIMAL(19, 4) NOT NULL,
    MODIFY `supplierUnitPrice` DECIMAL(19, 4) NULL,
    MODIFY `supplierTotalPrice` DECIMAL(19, 4) NULL;

-- AlterTable
ALTER TABLE `supplier_offers` MODIFY `totalPrice` DECIMAL(19, 4) NOT NULL,
    MODIFY `supplierTotalPrice` DECIMAL(19, 4) NULL;

-- AlterTable
ALTER TABLE `trader_ledgers` MODIFY `openingBalance` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    MODIFY `commissionAccrued` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    MODIFY `commissionPaid` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    MODIFY `closingBalance` DECIMAL(19, 4) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE `trader_profiles` MODIFY `commissionBalance` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    MODIFY `creditLimit` DECIMAL(19, 4) NULL;

-- AlterTable
ALTER TABLE `wallet_topups` MODIFY `amount` DECIMAL(19, 4) NOT NULL;

-- AlterTable
ALTER TABLE `wallet_transactions` ADD COLUMN `idempotencyKey` VARCHAR(191) NULL,
    MODIFY `amount` DECIMAL(19, 4) NOT NULL,
    MODIFY `balanceBefore` DECIMAL(19, 4) NOT NULL,
    MODIFY `balanceAfter` DECIMAL(19, 4) NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX `wallet_transactions_idempotencyKey_key` ON `wallet_transactions`(`idempotencyKey`);

-- CreateIndex
CREATE INDEX `wallet_transactions_idempotencyKey_idx` ON `wallet_transactions`(`idempotencyKey`);

