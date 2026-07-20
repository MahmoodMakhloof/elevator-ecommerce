-- CreateTable
CREATE TABLE `users` (
    `id` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `password` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `phone` VARCHAR(191) NULL,
    `role` ENUM('ADMIN', 'TRADER', 'CUSTOMER', 'CABIN_MANUFACTURER', 'FINANCE') NOT NULL DEFAULT 'CUSTOMER',
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `tokenVersion` INTEGER NOT NULL DEFAULT 0,
    `passwordResetToken` VARCHAR(191) NULL,
    `passwordResetExpires` DATETIME(3) NULL,
    `failedDeliveries` INTEGER NOT NULL DEFAULT 0,
    `trustStatus` ENUM('NORMAL', 'WARNING', 'BLOCKED') NOT NULL DEFAULT 'NORMAL',
    `blockedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `users_email_key`(`email`),
    UNIQUE INDEX `users_passwordResetToken_key`(`passwordResetToken`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `trader_profiles` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `companyName` VARCHAR(191) NOT NULL,
    `companySlug` VARCHAR(191) NOT NULL,
    `description` VARCHAR(191) NULL,
    `descriptionAr` VARCHAR(191) NULL,
    `commercialRecord` VARCHAR(191) NULL,
    `taxId` VARCHAR(191) NULL,
    `logo` VARCHAR(191) NULL,
    `coverImage` VARCHAR(191) NULL,
    `phone` VARCHAR(191) NULL,
    `address` VARCHAR(191) NULL,
    `city` VARCHAR(191) NULL,
    `governorate` VARCHAR(191) NULL,
    `country` VARCHAR(191) NOT NULL DEFAULT 'Egypt',
    `pickupSectionId` VARCHAR(191) NULL,
    `isVerified` BOOLEAN NOT NULL DEFAULT false,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `rating` DOUBLE NOT NULL DEFAULT 0,
    `totalSales` INTEGER NOT NULL DEFAULT 0,
    `totalOrders` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `isCabinManufacturer` BOOLEAN NOT NULL DEFAULT false,
    `defaultCommissionRate` DOUBLE NOT NULL DEFAULT 2.5,
    `customCommissionRate` DOUBLE NULL,
    `commissionBalance` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    `creditLimit` DECIMAL(19, 4) NULL,
    `creditBlocked` BOOLEAN NOT NULL DEFAULT false,
    `reliabilityScore` DOUBLE NOT NULL DEFAULT 100,
    `totalRejections` INTEGER NOT NULL DEFAULT 0,
    `totalDeliveryFailures` INTEGER NOT NULL DEFAULT 0,
    `agreementAcceptedAt` DATETIME(3) NULL,
    `brandAuthorizations` JSON NULL,

    UNIQUE INDEX `trader_profiles_userId_key`(`userId`),
    UNIQUE INDEX `trader_profiles_companySlug_key`(`companySlug`),
    INDEX `trader_profiles_companySlug_idx`(`companySlug`),
    INDEX `trader_profiles_isActive_idx`(`isActive`),
    INDEX `trader_profiles_isCabinManufacturer_idx`(`isCabinManufacturer`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `categories` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `nameAr` VARCHAR(191) NULL,
    `slug` VARCHAR(191) NOT NULL,
    `description` VARCHAR(191) NULL,
    `descriptionAr` VARCHAR(191) NULL,
    `image` VARCHAR(191) NULL,
    `parentId` VARCHAR(191) NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `order` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `categories_slug_key`(`slug`),
    INDEX `categories_slug_idx`(`slug`),
    INDEX `categories_parentId_idx`(`parentId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `projects` (
    `id` VARCHAR(191) NOT NULL,
    `installerId` VARCHAR(191) NOT NULL,
    `patternId` VARCHAR(191) NULL,
    `name` VARCHAR(191) NOT NULL,
    `description` VARCHAR(191) NULL,
    `buildingsCount` INTEGER NOT NULL,
    `floorsPerBuilding` INTEGER NOT NULL,
    `elevatorsCount` INTEGER NOT NULL,
    `status` ENUM('DRAFT', 'PENDING_QUOTES', 'QUOTED', 'ORDERED', 'CANCELLED') NOT NULL DEFAULT 'DRAFT',
    `bomConfirmedAt` DATETIME(3) NULL,
    `assignedTraderId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `projects_installerId_idx`(`installerId`),
    INDEX `projects_patternId_idx`(`patternId`),
    INDEX `projects_status_idx`(`status`),
    INDEX `projects_assignedTraderId_idx`(`assignedTraderId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `bom_patterns` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `description` VARCHAR(191) NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `priority` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `bom_patterns_isActive_idx`(`isActive`),
    INDEX `bom_patterns_priority_idx`(`priority`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `bom_pattern_items` (
    `id` VARCHAR(191) NOT NULL,
    `patternId` VARCHAR(191) NOT NULL,
    `bomCategory` ENUM('DOOR', 'MACHINE', 'CONTROLLER', 'RAIL', 'CABLE', 'ACCESSORY') NOT NULL,
    `label` VARCHAR(191) NULL,
    `productRole` VARCHAR(191) NOT NULL,
    `quantityFormula` VARCHAR(191) NOT NULL,
    `unit` ENUM('PCS', 'SET', 'M', 'KG') NOT NULL,
    `requiredAttributes` JSON NULL,
    `itemSelectionRules` JSON NULL,
    `attributesFormula` JSON NULL,
    `categoryId` VARCHAR(191) NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,

    INDEX `bom_pattern_items_patternId_idx`(`patternId`),
    INDEX `bom_pattern_items_bomCategory_idx`(`bomCategory`),
    INDEX `bom_pattern_items_categoryId_idx`(`categoryId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `project_specifications` (
    `id` VARCHAR(191) NOT NULL,
    `projectId` VARCHAR(191) NOT NULL,
    `elevatorIndex` INTEGER NOT NULL,
    `capacityKg` INTEGER NOT NULL,
    `speedMps` DOUBLE NOT NULL,
    `stops` INTEGER NOT NULL,
    `doorType` ENUM('SEMI_AUTOMATIC', 'AUTOMATIC') NOT NULL,
    `doorOriginPreference` ENUM('EGYPT', 'TURKEY', 'CHINA', 'EUROPE', 'ITALY', 'OTHER') NULL,
    `machineType` ENUM('GEARED', 'GEARLESS') NOT NULL,
    `machineOriginPreference` ENUM('EGYPT', 'TURKEY', 'CHINA', 'EUROPE', 'ITALY', 'OTHER') NULL,
    `controlType` ENUM('PLC', 'MICROPROCESSOR') NOT NULL,
    `features` JSON NULL,
    `cabinType` ENUM('STAINLESS', 'WOOD', 'CUSTOM') NULL,
    `notes` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `project_specifications_projectId_idx`(`projectId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `bom_items` (
    `id` VARCHAR(191) NOT NULL,
    `projectId` VARCHAR(191) NOT NULL,
    `specId` VARCHAR(191) NOT NULL,
    `category` ENUM('DOOR', 'MACHINE', 'CONTROLLER', 'RAIL', 'CABLE', 'ACCESSORY') NOT NULL,
    `productRole` VARCHAR(191) NOT NULL,
    `quantity` INTEGER NOT NULL,
    `unit` ENUM('PCS', 'SET', 'M', 'KG') NOT NULL,
    `requiredAttributes` JSON NULL,
    `itemId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `bom_items_projectId_idx`(`projectId`),
    INDEX `bom_items_specId_idx`(`specId`),
    INDEX `bom_items_category_idx`(`category`),
    INDEX `bom_items_itemId_idx`(`itemId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `supplier_offers` (
    `id` VARCHAR(191) NOT NULL,
    `projectId` VARCHAR(191) NOT NULL,
    `supplierId` VARCHAR(191) NULL,
    `type` ENUM('SINGLE', 'COMPOSITE') NOT NULL DEFAULT 'SINGLE',
    `supplierCount` INTEGER NOT NULL DEFAULT 1,
    `totalPrice` DECIMAL(19, 4) NOT NULL,
    `supplierTotalPrice` DECIMAL(19, 4) NULL,
    `currency` VARCHAR(191) NOT NULL DEFAULT 'EGP',
    `availabilityScore` DOUBLE NOT NULL,
    `coverageRatio` DOUBLE NOT NULL,
    `deliveryEstimateDays` INTEGER NOT NULL,
    `rank` INTEGER NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `supplier_offers_projectId_idx`(`projectId`),
    INDEX `supplier_offers_supplierId_idx`(`supplierId`),
    INDEX `supplier_offers_rank_idx`(`rank`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `supplier_offer_items` (
    `id` VARCHAR(191) NOT NULL,
    `offerId` VARCHAR(191) NOT NULL,
    `bomItemId` VARCHAR(191) NOT NULL,
    `itemId` VARCHAR(191) NULL,
    `supplierId` VARCHAR(191) NULL,
    `leadTimeDays` INTEGER NULL,
    `matchedScore` DOUBLE NOT NULL,
    `quantity` INTEGER NOT NULL,
    `unitPrice` DECIMAL(19, 4) NOT NULL,
    `totalPrice` DECIMAL(19, 4) NOT NULL,
    `supplierUnitPrice` DECIMAL(19, 4) NULL,
    `supplierTotalPrice` DECIMAL(19, 4) NULL,

    INDEX `supplier_offer_items_offerId_idx`(`offerId`),
    INDEX `supplier_offer_items_bomItemId_idx`(`bomItemId`),
    INDEX `supplier_offer_items_itemId_idx`(`itemId`),
    INDEX `supplier_offer_items_supplierId_idx`(`supplierId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `orders` (
    `id` VARCHAR(191) NOT NULL,
    `orderNumber` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `traderId` VARCHAR(191) NULL,
    `status` ENUM('PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
    `paymentStatus` ENUM('PENDING', 'PENDING_CONFIRMATION', 'PAID', 'FAILED', 'REFUNDED') NOT NULL DEFAULT 'PENDING',
    `paymentMethod` ENUM('CASH_ON_DELIVERY', 'BANK_TRANSFER', 'MOBILE_WALLET', 'CARD', 'MANUAL') NULL,
    `total` DECIMAL(19, 4) NOT NULL,
    `currency` VARCHAR(191) NOT NULL DEFAULT 'EGP',
    `shippingCost` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    `tax` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    `depositPercent` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    `depositAmount` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    `depositStatus` ENUM('NOT_REQUIRED', 'PENDING', 'RECEIPT_SUBMITTED', 'CONFIRMED', 'SETTLED', 'REFUNDED', 'FORFEITED', 'WAIVED') NOT NULL DEFAULT 'NOT_REQUIRED',
    `depositConfirmedAt` DATETIME(3) NULL,
    `depositConfirmedBy` VARCHAR(191) NULL,
    `loyaltyTier` VARCHAR(191) NULL,
    `loyaltyDiscount` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    `notes` VARCHAR(191) NULL,
    `shippingAddress` JSON NULL,
    `billingAddress` JSON NULL,
    `internalSupplierPrice` DECIMAL(19, 4) NULL,
    `adminMargin` DECIMAL(19, 4) NULL,
    `destinationSectionId` VARCHAR(191) NULL,
    `stockReservedAtCheckout` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `orders_orderNumber_key`(`orderNumber`),
    INDEX `orders_userId_idx`(`userId`),
    INDEX `orders_status_idx`(`status`),
    INDEX `orders_orderNumber_idx`(`orderNumber`),
    INDEX `orders_traderId_idx`(`traderId`),
    INDEX `orders_destinationSectionId_idx`(`destinationSectionId`),
    INDEX `orders_userId_status_idx`(`userId`, `status`),
    INDEX `orders_userId_createdAt_idx`(`userId`, `createdAt`),
    INDEX `orders_depositStatus_idx`(`depositStatus`),
    INDEX `orders_paymentStatus_idx`(`paymentStatus`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `project_orders` (
    `id` VARCHAR(191) NOT NULL,
    `orderNumber` VARCHAR(191) NOT NULL,
    `projectId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `traderId` VARCHAR(191) NOT NULL,
    `status` ENUM('PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
    `paymentStatus` ENUM('PENDING', 'PENDING_CONFIRMATION', 'PAID', 'FAILED', 'REFUNDED') NOT NULL DEFAULT 'PENDING',
    `paymentMethod` ENUM('CASH_ON_DELIVERY', 'BANK_TRANSFER', 'MOBILE_WALLET', 'CARD', 'MANUAL') NULL,
    `total` DECIMAL(19, 4) NOT NULL,
    `currency` VARCHAR(191) NOT NULL DEFAULT 'EGP',
    `shippingCost` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    `tax` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    `notes` VARCHAR(191) NULL,
    `shippingAddress` JSON NULL,
    `billingAddress` JSON NULL,
    `shippedAt` DATETIME(3) NULL,
    `deliveredAt` DATETIME(3) NULL,
    `deliveryFailedAt` DATETIME(3) NULL,
    `deliveryFailureReason` JSON NULL,
    `cancellationReason` TEXT NULL,
    `commissionRate` DOUBLE NULL,
    `commissionAmount` DECIMAL(19, 4) NULL,
    `commissionAccrued` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `project_orders_orderNumber_key`(`orderNumber`),
    INDEX `project_orders_projectId_idx`(`projectId`),
    INDEX `project_orders_userId_idx`(`userId`),
    INDEX `project_orders_traderId_idx`(`traderId`),
    INDEX `project_orders_status_idx`(`status`),
    INDEX `project_orders_orderNumber_idx`(`orderNumber`),
    INDEX `project_orders_projectId_status_idx`(`projectId`, `status`),
    INDEX `project_orders_projectId_traderId_idx`(`projectId`, `traderId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `project_order_items` (
    `id` VARCHAR(191) NOT NULL,
    `projectOrderId` VARCHAR(191) NOT NULL,
    `itemId` VARCHAR(191) NOT NULL,
    `bomItemId` VARCHAR(191) NULL,
    `quantity` INTEGER NOT NULL,
    `unitPrice` DECIMAL(19, 4) NOT NULL,
    `totalPrice` DECIMAL(19, 4) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `project_order_items_projectOrderId_idx`(`projectOrderId`),
    INDEX `project_order_items_itemId_idx`(`itemId`),
    INDEX `project_order_items_bomItemId_idx`(`bomItemId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `order_items` (
    `id` VARCHAR(191) NOT NULL,
    `orderId` VARCHAR(191) NOT NULL,
    `itemId` VARCHAR(191) NULL,
    `quantity` INTEGER NOT NULL,
    `price` DECIMAL(19, 4) NOT NULL,
    `subtotal` DECIMAL(19, 4) NOT NULL,
    `internalSupplierPrice` DECIMAL(19, 4) NULL,
    `adminMargin` DECIMAL(19, 4) NULL,
    `reservedSupplierId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `order_items_orderId_idx`(`orderId`),
    INDEX `order_items_itemId_idx`(`itemId`),
    UNIQUE INDEX `order_items_orderId_itemId_key`(`orderId`, `itemId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `reviews` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `orderId` VARCHAR(191) NULL,
    `itemId` VARCHAR(191) NULL,
    `traderId` VARCHAR(191) NULL,
    `rating` INTEGER NOT NULL,
    `comment` TEXT NULL,
    `isVerified` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `reviews_userId_idx`(`userId`),
    INDEX `reviews_orderId_idx`(`orderId`),
    INDEX `reviews_itemId_idx`(`itemId`),
    INDEX `reviews_traderId_idx`(`traderId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `favorites` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `itemId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `favorites_userId_idx`(`userId`),
    INDEX `favorites_itemId_idx`(`itemId`),
    UNIQUE INDEX `favorites_userId_itemId_key`(`userId`, `itemId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `addresses` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `label` VARCHAR(191) NOT NULL,
    `street` VARCHAR(191) NOT NULL,
    `city` VARCHAR(191) NOT NULL,
    `governorate` VARCHAR(191) NOT NULL,
    `zipCode` VARCHAR(191) NULL,
    `country` VARCHAR(191) NOT NULL DEFAULT 'Egypt',
    `phone` VARCHAR(191) NULL,
    `isDefault` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `addresses_userId_idx`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `support_tickets` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `message` TEXT NOT NULL,
    `category` VARCHAR(191) NULL,
    `status` ENUM('OPEN', 'PENDING', 'RESOLVED', 'CLOSED') NOT NULL DEFAULT 'OPEN',
    `attachments` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `support_tickets_userId_idx`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `notifications` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NULL,
    `traderId` VARCHAR(191) NULL,
    `type` ENUM('ORDER_CREATED', 'ORDER_STATUS_CHANGED', 'ORDER_CANCELLED', 'SUPPORT_TICKET_CREATED', 'SUPPORT_TICKET_UPDATED', 'PRODUCT_LOW_STOCK', 'PAYMENT_RECEIVED', 'SYSTEM_ALERT', 'RETURN_REQUESTED', 'RETURN_STATUS_UPDATED', 'ITEM_REQUEST_SUBMITTED', 'ITEM_REQUEST_REVIEWED', 'LISTING_PRICE_FLAGGED') NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `message` TEXT NOT NULL,
    `link` VARCHAR(191) NULL,
    `read` BOOLEAN NOT NULL DEFAULT false,
    `metadata` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `readAt` DATETIME(3) NULL,

    INDEX `notifications_userId_idx`(`userId`),
    INDEX `notifications_traderId_idx`(`traderId`),
    INDEX `notifications_read_idx`(`read`),
    INDEX `notifications_type_idx`(`type`),
    INDEX `notifications_createdAt_idx`(`createdAt`),
    INDEX `notifications_userId_read_createdAt_idx`(`userId`, `read`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `activity_logs` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NULL,
    `traderId` VARCHAR(191) NULL,
    `type` ENUM('ORDER_CREATED', 'ORDER_UPDATED', 'ORDER_STATUS_CHANGED', 'ORDER_DELETED', 'ITEM_CREATED', 'ITEM_UPDATED', 'ITEM_DELETED', 'LISTING_CREATED', 'LISTING_UPDATED', 'LISTING_DELETED', 'USER_CREATED', 'USER_UPDATED', 'USER_DELETED', 'USER_STATUS_CHANGED', 'TRADER_CREATED', 'TRADER_UPDATED', 'TRADER_DELETED', 'TRADER_STATUS_CHANGED', 'CATEGORY_CREATED', 'CATEGORY_UPDATED', 'CATEGORY_DELETED', 'SUPPORT_TICKET_CREATED', 'SUPPORT_TICKET_UPDATED', 'PAYMENT_PROCESSED', 'LOGIN', 'LOGOUT', 'SYSTEM_EVENT') NOT NULL,
    `entityType` VARCHAR(191) NOT NULL,
    `entityId` VARCHAR(191) NULL,
    `action` VARCHAR(191) NOT NULL,
    `description` TEXT NOT NULL,
    `metadata` JSON NULL,
    `ipAddress` VARCHAR(191) NULL,
    `userAgent` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `activity_logs_userId_idx`(`userId`),
    INDEX `activity_logs_traderId_idx`(`traderId`),
    INDEX `activity_logs_type_idx`(`type`),
    INDEX `activity_logs_entityType_idx`(`entityType`),
    INDEX `activity_logs_entityId_idx`(`entityId`),
    INDEX `activity_logs_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `banners` (
    `id` VARCHAR(191) NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `titleAr` VARCHAR(191) NULL,
    `description` TEXT NULL,
    `descriptionAr` TEXT NULL,
    `image` VARCHAR(191) NOT NULL,
    `link` VARCHAR(191) NULL,
    `order` INTEGER NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `banners_isActive_idx`(`isActive`),
    INDEX `banners_order_idx`(`order`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `items` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `nameAr` VARCHAR(191) NULL,
    `description` TEXT NULL,
    `descriptionAr` TEXT NULL,
    `categoryId` VARCHAR(191) NOT NULL,
    `brand` VARCHAR(191) NULL,
    `specifications` JSON NULL,
    `images` JSON NULL,
    `minStock` INTEGER NOT NULL DEFAULT 10,
    `length` DOUBLE NULL,
    `width` DOUBLE NULL,
    `height` DOUBLE NULL,
    `weight` DOUBLE NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `items_categoryId_idx`(`categoryId`),
    INDEX `items_name_idx`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `supplier_listings` (
    `id` VARCHAR(191) NOT NULL,
    `itemId` VARCHAR(191) NOT NULL,
    `supplierId` VARCHAR(191) NOT NULL,
    `supplierPrice` DECIMAL(19, 4) NOT NULL,
    `stock` INTEGER NOT NULL DEFAULT 0,
    `reservedStock` INTEGER NOT NULL DEFAULT 0,
    `shippingCost` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    `leadTimeDays` INTEGER NOT NULL DEFAULT 0,
    `reliabilityScore` INTEGER NOT NULL DEFAULT 80,
    `returnRate` DOUBLE NOT NULL DEFAULT 0,
    `supplierScore` DOUBLE NOT NULL DEFAULT 0,
    `status` ENUM('ACTIVE', 'INACTIVE', 'PENDING_REVIEW') NOT NULL DEFAULT 'ACTIVE',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `supplier_listings_itemId_idx`(`itemId`),
    INDEX `supplier_listings_supplierId_idx`(`supplierId`),
    INDEX `supplier_listings_status_idx`(`status`),
    INDEX `supplier_listings_itemId_supplierId_status_idx`(`itemId`, `supplierId`, `status`),
    UNIQUE INDEX `supplier_listings_itemId_supplierId_key`(`itemId`, `supplierId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `listing_price_history` (
    `id` VARCHAR(191) NOT NULL,
    `listingId` VARCHAR(191) NULL,
    `itemId` VARCHAR(191) NOT NULL,
    `supplierId` VARCHAR(191) NOT NULL,
    `changedById` VARCHAR(191) NOT NULL,
    `source` VARCHAR(191) NOT NULL DEFAULT 'MANUAL',
    `oldPrice` DECIMAL(19, 4) NULL,
    `newPrice` DECIMAL(19, 4) NOT NULL,
    `deviationPct` DOUBLE NULL,
    `verdict` VARCHAR(191) NOT NULL DEFAULT 'OK',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `listing_price_history_listingId_idx`(`listingId`),
    INDEX `listing_price_history_itemId_idx`(`itemId`),
    INDEX `listing_price_history_supplierId_idx`(`supplierId`),
    INDEX `listing_price_history_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pricing_rules` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `description` TEXT NULL,
    `ruleType` VARCHAR(191) NOT NULL,
    `config` JSON NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `priority` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `pricing_rules_isActive_idx`(`isActive`),
    INDEX `pricing_rules_priority_idx`(`priority`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `system_settings` (
    `id` VARCHAR(191) NOT NULL,
    `key` VARCHAR(191) NOT NULL,
    `value` TEXT NOT NULL,
    `category` VARCHAR(191) NOT NULL DEFAULT 'general',
    `label` VARCHAR(191) NULL,
    `description` TEXT NULL,
    `updatedBy` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `system_settings_key_key`(`key`),
    INDEX `system_settings_category_idx`(`category`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `order_assignments` (
    `id` VARCHAR(191) NOT NULL,
    `orderId` VARCHAR(191) NOT NULL,
    `itemId` VARCHAR(191) NULL,
    `supplierId` VARCHAR(191) NOT NULL,
    `supplierScore` DOUBLE NOT NULL DEFAULT 0,
    `attemptOrder` INTEGER NOT NULL DEFAULT 1,
    `status` VARCHAR(191) NOT NULL DEFAULT 'PENDING',
    `assignedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `respondedAt` DATETIME(3) NULL,
    `timeoutAt` DATETIME(3) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `order_assignments_orderId_idx`(`orderId`),
    INDEX `order_assignments_supplierId_idx`(`supplierId`),
    INDEX `order_assignments_status_idx`(`status`),
    INDEX `order_assignments_timeoutAt_idx`(`timeoutAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sub_orders` (
    `id` VARCHAR(191) NOT NULL,
    `orderId` VARCHAR(191) NOT NULL,
    `traderId` VARCHAR(191) NULL,
    `status` ENUM('PENDING', 'CONFIRMED', 'ASSIGNED', 'ACCEPTED', 'SHIPPED', 'DELIVERED', 'DELIVERY_FAILED', 'RE_SCHEDULED', 'CASH_RECEIVED', 'REJECTED', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
    `total` DECIMAL(19, 4) NOT NULL,
    `internalPrice` DECIMAL(19, 4) NULL,
    `adminMargin` DECIMAL(19, 4) NULL,
    `shippingCost` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    `sourceSectionId` VARCHAR(191) NULL,
    `destinationSectionId` VARCHAR(191) NULL,
    `assignedAt` DATETIME(3) NULL,
    `acceptedAt` DATETIME(3) NULL,
    `shippedAt` DATETIME(3) NULL,
    `deliveredAt` DATETIME(3) NULL,
    `deliveryFailedAt` DATETIME(3) NULL,
    `deliveryFailureReason` JSON NULL,
    `reScheduledAt` DATETIME(3) NULL,
    `cashReceivedAt` DATETIME(3) NULL,
    `rejectedAt` DATETIME(3) NULL,
    `rejectionCount` INTEGER NOT NULL DEFAULT 0,
    `rejectionReason` TEXT NULL,
    `cancellationReason` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `commissionRate` DOUBLE NULL,
    `commissionAmount` DECIMAL(19, 4) NULL,
    `commissionAccrued` BOOLEAN NOT NULL DEFAULT false,
    `stockDecremented` BOOLEAN NOT NULL DEFAULT false,

    INDEX `sub_orders_orderId_idx`(`orderId`),
    INDEX `sub_orders_traderId_idx`(`traderId`),
    INDEX `sub_orders_status_idx`(`status`),
    INDEX `sub_orders_orderId_status_idx`(`orderId`, `status`),
    INDEX `sub_orders_sourceSectionId_idx`(`sourceSectionId`),
    INDEX `sub_orders_destinationSectionId_idx`(`destinationSectionId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sub_order_items` (
    `id` VARCHAR(191) NOT NULL,
    `subOrderId` VARCHAR(191) NOT NULL,
    `orderItemId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `sub_order_items_orderItemId_key`(`orderItemId`),
    INDEX `sub_order_items_subOrderId_idx`(`subOrderId`),
    INDEX `sub_order_items_orderItemId_idx`(`orderItemId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sub_order_assignments` (
    `id` VARCHAR(191) NOT NULL,
    `subOrderId` VARCHAR(191) NOT NULL,
    `traderId` VARCHAR(191) NOT NULL,
    `supplierScore` DOUBLE NOT NULL DEFAULT 0,
    `attemptOrder` INTEGER NOT NULL DEFAULT 1,
    `status` VARCHAR(191) NOT NULL DEFAULT 'PENDING',
    `assignedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `respondedAt` DATETIME(3) NULL,
    `timeoutAt` DATETIME(3) NULL,
    `rejectionReason` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `sub_order_assignments_subOrderId_idx`(`subOrderId`),
    INDEX `sub_order_assignments_traderId_idx`(`traderId`),
    INDEX `sub_order_assignments_status_idx`(`status`),
    INDEX `sub_order_assignments_timeoutAt_idx`(`timeoutAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `delivery_notes` (
    `id` VARCHAR(191) NOT NULL,
    `deliveryNoteNumber` VARCHAR(191) NOT NULL,
    `subOrderId` VARCHAR(191) NULL,
    `projectOrderId` VARCHAR(191) NULL,
    `orderId` VARCHAR(191) NULL,
    `deliveredBy` VARCHAR(191) NULL,
    `deliveredAt` DATETIME(3) NULL,
    `status` ENUM('PENDING', 'CONFIRMED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
    `confirmationType` ENUM('AUTO', 'VENDOR_CLICK', 'CLIENT_ACK', 'ADMIN_OVERRIDE') NULL,
    `confirmedAt` DATETIME(3) NULL,
    `confirmedBy` VARCHAR(191) NULL,
    `items` JSON NOT NULL,
    `customerDetails` JSON NOT NULL,
    `commissionRecordId` VARCHAR(191) NULL,
    `notes` TEXT NULL,
    `attachments` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `delivery_notes_deliveryNoteNumber_key`(`deliveryNoteNumber`),
    UNIQUE INDEX `delivery_notes_subOrderId_key`(`subOrderId`),
    UNIQUE INDEX `delivery_notes_projectOrderId_key`(`projectOrderId`),
    UNIQUE INDEX `delivery_notes_commissionRecordId_key`(`commissionRecordId`),
    INDEX `delivery_notes_subOrderId_idx`(`subOrderId`),
    INDEX `delivery_notes_projectOrderId_idx`(`projectOrderId`),
    INDEX `delivery_notes_orderId_idx`(`orderId`),
    INDEX `delivery_notes_deliveredBy_idx`(`deliveredBy`),
    INDEX `delivery_notes_status_idx`(`status`),
    INDEX `delivery_notes_deliveredAt_idx`(`deliveredAt`),
    INDEX `delivery_notes_confirmedAt_idx`(`confirmedAt`),
    INDEX `delivery_notes_commissionRecordId_idx`(`commissionRecordId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `return_requests` (
    `id` VARCHAR(191) NOT NULL,
    `returnNumber` VARCHAR(191) NOT NULL,
    `orderId` VARCHAR(191) NOT NULL,
    `traderId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `returnType` ENUM('EXCHANGE', 'REFUND_ONLY') NOT NULL DEFAULT 'EXCHANGE',
    `status` ENUM('REQUESTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'PROCESSING', 'COMPLETED', 'CANCELLED') NOT NULL DEFAULT 'REQUESTED',
    `reason` TEXT NOT NULL,
    `isShippingError` BOOLEAN NOT NULL DEFAULT false,
    `notes` TEXT NULL,
    `requestedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `reviewedAt` DATETIME(3) NULL,
    `approvedAt` DATETIME(3) NULL,
    `completedAt` DATETIME(3) NULL,
    `exchangeOrderId` VARCHAR(191) NULL,
    `returnGroupId` VARCHAR(191) NULL,
    `commissionReversedAt` DATETIME(3) NULL,

    UNIQUE INDEX `return_requests_returnNumber_key`(`returnNumber`),
    INDEX `return_requests_orderId_idx`(`orderId`),
    INDEX `return_requests_traderId_idx`(`traderId`),
    INDEX `return_requests_userId_idx`(`userId`),
    INDEX `return_requests_status_idx`(`status`),
    INDEX `return_requests_returnNumber_idx`(`returnNumber`),
    INDEX `return_requests_returnGroupId_idx`(`returnGroupId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `return_request_items` (
    `id` VARCHAR(191) NOT NULL,
    `returnRequestId` VARCHAR(191) NOT NULL,
    `orderItemId` VARCHAR(191) NOT NULL,
    `quantity` INTEGER NOT NULL,
    `reason` TEXT NULL,
    `exchangeItemId` VARCHAR(191) NULL,
    `exchangeQuantity` INTEGER NULL,

    INDEX `return_request_items_returnRequestId_idx`(`returnRequestId`),
    INDEX `return_request_items_orderItemId_idx`(`orderItemId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `invoices` (
    `id` VARCHAR(191) NOT NULL,
    `invoiceNumber` VARCHAR(191) NOT NULL,
    `invoiceType` VARCHAR(191) NOT NULL DEFAULT 'CLIENT',
    `orderId` VARCHAR(191) NULL,
    `subOrderId` VARCHAR(191) NULL,
    `userId` VARCHAR(191) NULL,
    `subtotal` DECIMAL(19, 4) NOT NULL,
    `platformFee` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    `vatAmount` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    `vatPercentage` DOUBLE NOT NULL DEFAULT 14,
    `total` DECIMAL(19, 4) NOT NULL,
    `items` JSON NOT NULL,
    `clientName` VARCHAR(191) NULL,
    `clientPhone` VARCHAR(191) NULL,
    `clientAddress` TEXT NULL,
    `pdfUrl` TEXT NULL,
    `pdfGeneratedAt` DATETIME(3) NULL,
    `htmlContent` LONGTEXT NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'DRAFT',
    `issuedAt` DATETIME(3) NULL,
    `paidAt` DATETIME(3) NULL,
    `dueDate` DATETIME(3) NULL,
    `notes` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `invoices_invoiceNumber_key`(`invoiceNumber`),
    INDEX `invoices_orderId_idx`(`orderId`),
    INDEX `invoices_subOrderId_idx`(`subOrderId`),
    INDEX `invoices_userId_idx`(`userId`),
    INDEX `invoices_invoiceType_idx`(`invoiceType`),
    INDEX `invoices_status_idx`(`status`),
    INDEX `invoices_createdAt_idx`(`createdAt`),
    UNIQUE INDEX `invoices_orderId_invoiceType_key`(`orderId`, `invoiceType`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `commission_records` (
    `id` VARCHAR(191) NOT NULL,
    `subOrderId` VARCHAR(191) NULL,
    `projectOrderId` VARCHAR(191) NULL,
    `cabinOrderId` VARCHAR(191) NULL,
    `traderId` VARCHAR(191) NOT NULL,
    `orderId` VARCHAR(191) NULL,
    `supplierPrice` DECIMAL(19, 4) NOT NULL,
    `sellingPrice` DECIMAL(19, 4) NOT NULL,
    `margin` DECIMAL(19, 4) NOT NULL,
    `priceMargin` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    `supplierCommission` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    `status` ENUM('ACCRUED', 'INVOICED', 'PAID', 'WAIVED', 'REVERSED') NOT NULL DEFAULT 'ACCRUED',
    `reversedAmount` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    `reversedAt` DATETIME(3) NULL,
    `invoiceId` VARCHAR(191) NULL,
    `accruedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `invoicedAt` DATETIME(3) NULL,
    `paidAt` DATETIME(3) NULL,
    `notes` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `commission_records_subOrderId_idx`(`subOrderId`),
    INDEX `commission_records_projectOrderId_idx`(`projectOrderId`),
    INDEX `commission_records_cabinOrderId_idx`(`cabinOrderId`),
    INDEX `commission_records_traderId_idx`(`traderId`),
    INDEX `commission_records_orderId_idx`(`orderId`),
    INDEX `commission_records_status_idx`(`status`),
    INDEX `commission_records_accruedAt_idx`(`accruedAt`),
    INDEX `commission_records_traderId_status_accruedAt_idx`(`traderId`, `status`, `accruedAt`),
    UNIQUE INDEX `commission_records_subOrderId_key`(`subOrderId`),
    UNIQUE INDEX `commission_records_projectOrderId_key`(`projectOrderId`),
    UNIQUE INDEX `commission_records_cabinOrderId_key`(`cabinOrderId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `commission_invoices` (
    `id` VARCHAR(191) NOT NULL,
    `invoiceNumber` VARCHAR(191) NOT NULL,
    `traderId` VARCHAR(191) NOT NULL,
    `periodStart` DATETIME(3) NOT NULL,
    `periodEnd` DATETIME(3) NOT NULL,
    `totalCommission` DECIMAL(19, 4) NOT NULL,
    `subOrdersSummary` JSON NULL,
    `status` ENUM('DRAFT', 'ISSUED', 'PAID', 'OVERDUE', 'CANCELLED') NOT NULL DEFAULT 'DRAFT',
    `issuedAt` DATETIME(3) NULL,
    `dueDate` DATETIME(3) NULL,
    `paidAt` DATETIME(3) NULL,
    `pdfUrl` TEXT NULL,
    `notes` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `commission_invoices_invoiceNumber_key`(`invoiceNumber`),
    INDEX `commission_invoices_traderId_idx`(`traderId`),
    INDEX `commission_invoices_status_idx`(`status`),
    INDEX `commission_invoices_periodStart_periodEnd_idx`(`periodStart`, `periodEnd`),
    INDEX `commission_invoices_dueDate_idx`(`dueDate`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `trader_ledgers` (
    `id` VARCHAR(191) NOT NULL,
    `traderId` VARCHAR(191) NOT NULL,
    `periodStart` DATETIME(3) NOT NULL,
    `periodEnd` DATETIME(3) NOT NULL,
    `periodLabel` VARCHAR(191) NOT NULL,
    `openingBalance` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    `commissionAccrued` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    `commissionPaid` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    `closingBalance` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    `details` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `trader_ledgers_traderId_idx`(`traderId`),
    INDEX `trader_ledgers_periodStart_periodEnd_idx`(`periodStart`, `periodEnd`),
    UNIQUE INDEX `trader_ledgers_traderId_periodStart_key`(`traderId`, `periodStart`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `commission_ledger_entries` (
    `id` VARCHAR(191) NOT NULL,
    `traderId` VARCHAR(191) NOT NULL,
    `entryType` VARCHAR(191) NOT NULL,
    `amount` DECIMAL(19, 4) NOT NULL,
    `balanceBefore` DECIMAL(19, 4) NOT NULL,
    `balanceAfter` DECIMAL(19, 4) NOT NULL,
    `commissionRecordId` VARCHAR(191) NULL,
    `invoiceId` VARCHAR(191) NULL,
    `description` VARCHAR(191) NULL,
    `metadata` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `commission_ledger_entries_traderId_idx`(`traderId`),
    INDEX `commission_ledger_entries_traderId_createdAt_idx`(`traderId`, `createdAt`),
    INDEX `commission_ledger_entries_entryType_idx`(`entryType`),
    INDEX `commission_ledger_entries_createdAt_idx`(`createdAt`),
    INDEX `commission_ledger_entries_commissionRecordId_idx`(`commissionRecordId`),
    INDEX `commission_ledger_entries_invoiceId_idx`(`invoiceId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `company_settings` (
    `id` VARCHAR(191) NOT NULL,
    `key` VARCHAR(191) NOT NULL,
    `value` LONGTEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `company_settings_key_key`(`key`),
    INDEX `company_settings_key_idx`(`key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `countries` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `nameAr` VARCHAR(191) NULL,
    `code` VARCHAR(191) NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `countries_code_key`(`code`),
    INDEX `countries_code_idx`(`code`),
    INDEX `countries_isActive_idx`(`isActive`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sections` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `nameAr` VARCHAR(191) NULL,
    `countryId` VARCHAR(191) NOT NULL,
    `latitude` DOUBLE NOT NULL,
    `longitude` DOUBLE NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `sections_countryId_idx`(`countryId`),
    INDEX `sections_isActive_idx`(`isActive`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `trader_sections` (
    `id` VARCHAR(191) NOT NULL,
    `traderId` VARCHAR(191) NOT NULL,
    `sectionId` VARCHAR(191) NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `trader_sections_traderId_idx`(`traderId`),
    INDEX `trader_sections_sectionId_idx`(`sectionId`),
    INDEX `trader_sections_isActive_idx`(`isActive`),
    UNIQUE INDEX `trader_sections_traderId_sectionId_key`(`traderId`, `sectionId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `section_distances` (
    `id` VARCHAR(191) NOT NULL,
    `sourceSectionId` VARCHAR(191) NOT NULL,
    `destinationSectionId` VARCHAR(191) NOT NULL,
    `distanceKm` DOUBLE NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `section_distances_sourceSectionId_idx`(`sourceSectionId`),
    INDEX `section_distances_destinationSectionId_idx`(`destinationSectionId`),
    UNIQUE INDEX `section_distances_sourceSectionId_destinationSectionId_key`(`sourceSectionId`, `destinationSectionId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `cabin_materials` (
    `id` VARCHAR(191) NOT NULL,
    `manufacturerId` VARCHAR(191) NOT NULL,
    `kind` ENUM('WALL', 'CEILING') NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `nameAr` VARCHAR(191) NULL,
    `swatchImage` VARCHAR(191) NULL,
    `priceModifier` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    `pricePerSqM` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `cabin_materials_manufacturerId_idx`(`manufacturerId`),
    INDEX `cabin_materials_kind_idx`(`kind`),
    INDEX `cabin_materials_isActive_idx`(`isActive`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `cabin_floor_options` (
    `id` VARCHAR(191) NOT NULL,
    `manufacturerId` VARCHAR(191) NOT NULL,
    `isMarble` BOOLEAN NOT NULL DEFAULT false,
    `name` VARCHAR(191) NOT NULL,
    `nameAr` VARCHAR(191) NULL,
    `swatchImage` VARCHAR(191) NULL,
    `priceModifier` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    `pricePerSqM` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `cabin_floor_options_manufacturerId_idx`(`manufacturerId`),
    INDEX `cabin_floor_options_isActive_idx`(`isActive`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `cabin_door_styles` (
    `id` VARCHAR(191) NOT NULL,
    `manufacturerId` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `nameAr` VARCHAR(191) NULL,
    `swatchImage` VARCHAR(191) NULL,
    `priceModifier` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `cabin_door_styles_manufacturerId_idx`(`manufacturerId`),
    INDEX `cabin_door_styles_isActive_idx`(`isActive`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `cabin_pricing_profiles` (
    `id` VARCHAR(191) NOT NULL,
    `manufacturerId` VARCHAR(191) NOT NULL,
    `currency` VARCHAR(191) NOT NULL DEFAULT 'EGP',
    `basePrice` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    `pricePerCubicMeter` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    `pricePerExtraDoor` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    `minWidthMm` INTEGER NOT NULL DEFAULT 800,
    `maxWidthMm` INTEGER NOT NULL DEFAULT 2500,
    `minDepthMm` INTEGER NOT NULL DEFAULT 800,
    `maxDepthMm` INTEGER NOT NULL DEFAULT 3000,
    `minHeightMm` INTEGER NOT NULL DEFAULT 2000,
    `maxHeightMm` INTEGER NOT NULL DEFAULT 3000,
    `leadTimeDays` INTEGER NOT NULL DEFAULT 14,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `cabin_pricing_profiles_manufacturerId_key`(`manufacturerId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `cabin_designs` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `manufacturerId` VARCHAR(191) NOT NULL,
    `widthMm` INTEGER NOT NULL,
    `depthMm` INTEGER NOT NULL,
    `heightMm` INTEGER NOT NULL,
    `wallMaterialId` VARCHAR(191) NULL,
    `ceilingMaterialId` VARCHAR(191) NULL,
    `floorOptionId` VARCHAR(191) NULL,
    `doorStyleId` VARCHAR(191) NULL,
    `doorPlacements` JSON NOT NULL,
    `estimatedPrice` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    `currency` VARCHAR(191) NOT NULL DEFAULT 'EGP',
    `status` ENUM('DRAFT', 'SUBMITTED') NOT NULL DEFAULT 'DRAFT',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `cabin_designs_userId_idx`(`userId`),
    INDEX `cabin_designs_manufacturerId_idx`(`manufacturerId`),
    INDEX `cabin_designs_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `cabin_orders` (
    `id` VARCHAR(191) NOT NULL,
    `orderNumber` VARCHAR(191) NOT NULL,
    `cabinDesignId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `manufacturerId` VARCHAR(191) NOT NULL,
    `status` ENUM('PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
    `paymentStatus` ENUM('PENDING', 'PENDING_CONFIRMATION', 'PAID', 'FAILED', 'REFUNDED') NOT NULL DEFAULT 'PENDING',
    `paymentMethod` ENUM('CASH_ON_DELIVERY', 'BANK_TRANSFER', 'MOBILE_WALLET', 'CARD', 'MANUAL') NULL,
    `manufacturerPrice` DECIMAL(19, 4) NOT NULL,
    `platformMarkup` DECIMAL(19, 4) NOT NULL,
    `total` DECIMAL(19, 4) NOT NULL,
    `currency` VARCHAR(191) NOT NULL DEFAULT 'EGP',
    `shippingCost` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    `tax` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    `configSnapshot` JSON NOT NULL,
    `notes` TEXT NULL,
    `shippingAddress` JSON NULL,
    `billingAddress` JSON NULL,
    `shippedAt` DATETIME(3) NULL,
    `deliveredAt` DATETIME(3) NULL,
    `cancellationReason` TEXT NULL,
    `commissionRate` DOUBLE NULL,
    `commissionAmount` DECIMAL(19, 4) NULL,
    `commissionAccrued` BOOLEAN NOT NULL DEFAULT false,
    `depositPercent` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    `depositAmount` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    `depositStatus` ENUM('NOT_REQUIRED', 'PENDING', 'RECEIPT_SUBMITTED', 'CONFIRMED', 'SETTLED', 'REFUNDED', 'FORFEITED', 'WAIVED') NOT NULL DEFAULT 'NOT_REQUIRED',
    `depositConfirmedAt` DATETIME(3) NULL,
    `depositConfirmedBy` VARCHAR(191) NULL,
    `depositReceiptUrl` VARCHAR(191) NULL,
    `depositReference` VARCHAR(191) NULL,
    `depositReceiptAt` DATETIME(3) NULL,
    `depositSettledAt` DATETIME(3) NULL,
    `cancelledFromStatus` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `cabin_orders_orderNumber_key`(`orderNumber`),
    UNIQUE INDEX `cabin_orders_cabinDesignId_key`(`cabinDesignId`),
    INDEX `cabin_orders_userId_idx`(`userId`),
    INDEX `cabin_orders_manufacturerId_idx`(`manufacturerId`),
    INDEX `cabin_orders_status_idx`(`status`),
    INDEX `cabin_orders_orderNumber_idx`(`orderNumber`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `deposit_transactions` (
    `id` VARCHAR(191) NOT NULL,
    `cabinOrderId` VARCHAR(191) NOT NULL,
    `type` ENUM('RECEIVED', 'SETTLED', 'REFUNDED', 'FORFEITED') NOT NULL,
    `amount` DECIMAL(19, 4) NOT NULL,
    `duesCollected` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    `reference` VARCHAR(191) NULL,
    `receiptUrl` VARCHAR(191) NULL,
    `performedById` VARCHAR(191) NOT NULL,
    `notes` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `deposit_transactions_type_idx`(`type`),
    UNIQUE INDEX `deposit_transactions_cabinOrderId_type_key`(`cabinOrderId`, `type`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `item_requests` (
    `id` VARCHAR(191) NOT NULL,
    `supplierId` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `nameAr` VARCHAR(191) NULL,
    `description` TEXT NULL,
    `descriptionAr` TEXT NULL,
    `categoryId` VARCHAR(191) NOT NULL,
    `categoryNote` VARCHAR(191) NULL,
    `brand` VARCHAR(191) NULL,
    `specifications` JSON NULL,
    `images` JSON NULL,
    `status` ENUM('PENDING', 'APPROVED', 'MERGED', 'REJECTED', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
    `reviewedById` VARCHAR(191) NULL,
    `reviewedAt` DATETIME(3) NULL,
    `rejectionReason` TEXT NULL,
    `resultingItemId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `item_requests_supplierId_idx`(`supplierId`),
    INDEX `item_requests_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `chat_conversations` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `chat_conversations_userId_idx`(`userId`),
    INDEX `chat_conversations_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `chat_messages` (
    `id` VARCHAR(191) NOT NULL,
    `conversationId` VARCHAR(191) NOT NULL,
    `role` VARCHAR(191) NOT NULL,
    `content` TEXT NOT NULL,
    `toolCalls` JSON NULL,
    `hadImage` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `chat_messages_conversationId_idx`(`conversationId`),
    INDEX `chat_messages_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `customer_wallets` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `balance` DECIMAL(19, 4) NOT NULL DEFAULT 0,
    `currency` VARCHAR(191) NOT NULL DEFAULT 'EGP',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `customer_wallets_userId_key`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wallet_transactions` (
    `id` VARCHAR(191) NOT NULL,
    `walletId` VARCHAR(191) NOT NULL,
    `type` ENUM('CREDIT', 'DEBIT') NOT NULL,
    `reason` ENUM('CASHBACK', 'COMPENSATION', 'REFUND', 'TOPUP', 'PENALTY_FAILED_DELIVERY', 'DEPOSIT_FORFEIT', 'ADJUSTMENT') NOT NULL,
    `amount` DECIMAL(19, 4) NOT NULL,
    `balanceBefore` DECIMAL(19, 4) NOT NULL,
    `balanceAfter` DECIMAL(19, 4) NOT NULL,
    `reference` VARCHAR(191) NULL,
    `idempotencyKey` VARCHAR(191) NULL,
    `topupId` VARCHAR(191) NULL,
    `description` TEXT NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `wallet_transactions_idempotencyKey_key`(`idempotencyKey`),
    UNIQUE INDEX `wallet_transactions_topupId_key`(`topupId`),
    INDEX `wallet_transactions_walletId_createdAt_idx`(`walletId`, `createdAt`),
    INDEX `wallet_transactions_walletId_reason_createdAt_idx`(`walletId`, `reason`, `createdAt`),
    INDEX `wallet_transactions_reason_idx`(`reason`),
    INDEX `wallet_transactions_reference_idx`(`reference`),
    INDEX `wallet_transactions_idempotencyKey_idx`(`idempotencyKey`),
    INDEX `wallet_transactions_reason_createdAt_idx`(`reason`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wallet_topups` (
    `id` VARCHAR(191) NOT NULL,
    `walletId` VARCHAR(191) NOT NULL,
    `amount` DECIMAL(19, 4) NOT NULL,
    `method` ENUM('BANK_TRANSFER', 'INSTAPAY') NOT NULL DEFAULT 'BANK_TRANSFER',
    `referenceCode` VARCHAR(191) NOT NULL,
    `proofImageUrl` VARCHAR(191) NULL,
    `status` ENUM('PENDING', 'RECEIPT_SUBMITTED', 'CONFIRMED', 'REJECTED', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
    `reviewedById` VARCHAR(191) NULL,
    `reviewedAt` DATETIME(3) NULL,
    `rejectionReason` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `wallet_topups_referenceCode_key`(`referenceCode`),
    INDEX `wallet_topups_status_idx`(`status`),
    INDEX `wallet_topups_walletId_idx`(`walletId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `blog_categories` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `nameAr` VARCHAR(191) NULL,
    `slug` VARCHAR(191) NOT NULL,
    `order` INTEGER NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `blog_categories_slug_key`(`slug`),
    INDEX `blog_categories_slug_idx`(`slug`),
    INDEX `blog_categories_isActive_idx`(`isActive`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `blog_posts` (
    `id` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(191) NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `titleAr` VARCHAR(191) NULL,
    `excerpt` TEXT NULL,
    `excerptAr` TEXT NULL,
    `content` LONGTEXT NOT NULL,
    `contentAr` LONGTEXT NULL,
    `coverImage` VARCHAR(191) NULL,
    `author` VARCHAR(191) NULL,
    `metaTitle` VARCHAR(191) NULL,
    `metaTitleAr` VARCHAR(191) NULL,
    `metaDescription` TEXT NULL,
    `metaDescriptionAr` TEXT NULL,
    `categoryId` VARCHAR(191) NULL,
    `isFeatured` BOOLEAN NOT NULL DEFAULT false,
    `status` ENUM('DRAFT', 'PUBLISHED') NOT NULL DEFAULT 'DRAFT',
    `publishedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `blog_posts_slug_key`(`slug`),
    INDEX `blog_posts_status_idx`(`status`),
    INDEX `blog_posts_slug_idx`(`slug`),
    INDEX `blog_posts_categoryId_idx`(`categoryId`),
    INDEX `blog_posts_isFeatured_idx`(`isFeatured`),
    INDEX `blog_posts_publishedAt_idx`(`publishedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `payment_transactions` (
    `id` VARCHAR(191) NOT NULL,
    `orderId` VARCHAR(191) NOT NULL,
    `paymobOrderId` INTEGER NULL,
    `paymobTransactionId` INTEGER NULL,
    `amountCents` INTEGER NOT NULL,
    `currency` VARCHAR(191) NOT NULL DEFAULT 'EGP',
    `status` ENUM('PENDING', 'PAID', 'FAILED', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
    `paymentMethod` VARCHAR(191) NULL,
    `payload` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `payment_transactions_paymobTransactionId_key`(`paymobTransactionId`),
    INDEX `payment_transactions_orderId_idx`(`orderId`),
    INDEX `payment_transactions_paymobOrderId_idx`(`paymobOrderId`),
    INDEX `payment_transactions_paymobTransactionId_idx`(`paymobTransactionId`),
    INDEX `payment_transactions_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `trader_profiles` ADD CONSTRAINT `trader_profiles_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `trader_profiles` ADD CONSTRAINT `trader_profiles_pickupSectionId_fkey` FOREIGN KEY (`pickupSectionId`) REFERENCES `sections`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `categories` ADD CONSTRAINT `categories_parentId_fkey` FOREIGN KEY (`parentId`) REFERENCES `categories`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `projects` ADD CONSTRAINT `projects_installerId_fkey` FOREIGN KEY (`installerId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `projects` ADD CONSTRAINT `projects_patternId_fkey` FOREIGN KEY (`patternId`) REFERENCES `bom_patterns`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `projects` ADD CONSTRAINT `projects_assignedTraderId_fkey` FOREIGN KEY (`assignedTraderId`) REFERENCES `trader_profiles`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bom_pattern_items` ADD CONSTRAINT `bom_pattern_items_patternId_fkey` FOREIGN KEY (`patternId`) REFERENCES `bom_patterns`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bom_pattern_items` ADD CONSTRAINT `bom_pattern_items_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `categories`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `project_specifications` ADD CONSTRAINT `project_specifications_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `projects`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bom_items` ADD CONSTRAINT `bom_items_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `projects`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bom_items` ADD CONSTRAINT `bom_items_specId_fkey` FOREIGN KEY (`specId`) REFERENCES `project_specifications`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bom_items` ADD CONSTRAINT `bom_items_itemId_fkey` FOREIGN KEY (`itemId`) REFERENCES `items`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `supplier_offers` ADD CONSTRAINT `supplier_offers_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `projects`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `supplier_offers` ADD CONSTRAINT `supplier_offers_supplierId_fkey` FOREIGN KEY (`supplierId`) REFERENCES `trader_profiles`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `supplier_offer_items` ADD CONSTRAINT `supplier_offer_items_offerId_fkey` FOREIGN KEY (`offerId`) REFERENCES `supplier_offers`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `supplier_offer_items` ADD CONSTRAINT `supplier_offer_items_bomItemId_fkey` FOREIGN KEY (`bomItemId`) REFERENCES `bom_items`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `supplier_offer_items` ADD CONSTRAINT `supplier_offer_items_itemId_fkey` FOREIGN KEY (`itemId`) REFERENCES `items`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `supplier_offer_items` ADD CONSTRAINT `supplier_offer_items_supplierId_fkey` FOREIGN KEY (`supplierId`) REFERENCES `trader_profiles`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `orders` ADD CONSTRAINT `orders_traderId_fkey` FOREIGN KEY (`traderId`) REFERENCES `trader_profiles`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `orders` ADD CONSTRAINT `orders_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `orders` ADD CONSTRAINT `orders_destinationSectionId_fkey` FOREIGN KEY (`destinationSectionId`) REFERENCES `sections`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `project_orders` ADD CONSTRAINT `project_orders_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `projects`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `project_orders` ADD CONSTRAINT `project_orders_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `project_orders` ADD CONSTRAINT `project_orders_traderId_fkey` FOREIGN KEY (`traderId`) REFERENCES `trader_profiles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `project_order_items` ADD CONSTRAINT `project_order_items_projectOrderId_fkey` FOREIGN KEY (`projectOrderId`) REFERENCES `project_orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `project_order_items` ADD CONSTRAINT `project_order_items_itemId_fkey` FOREIGN KEY (`itemId`) REFERENCES `items`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `order_items` ADD CONSTRAINT `order_items_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `order_items` ADD CONSTRAINT `order_items_itemId_fkey` FOREIGN KEY (`itemId`) REFERENCES `items`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reviews` ADD CONSTRAINT `reviews_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reviews` ADD CONSTRAINT `reviews_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reviews` ADD CONSTRAINT `reviews_itemId_fkey` FOREIGN KEY (`itemId`) REFERENCES `items`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reviews` ADD CONSTRAINT `reviews_traderId_fkey` FOREIGN KEY (`traderId`) REFERENCES `trader_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `favorites` ADD CONSTRAINT `favorites_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `favorites` ADD CONSTRAINT `favorites_itemId_fkey` FOREIGN KEY (`itemId`) REFERENCES `items`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `addresses` ADD CONSTRAINT `addresses_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `support_tickets` ADD CONSTRAINT `support_tickets_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `notifications` ADD CONSTRAINT `notifications_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `notifications` ADD CONSTRAINT `notifications_traderId_fkey` FOREIGN KEY (`traderId`) REFERENCES `trader_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `activity_logs` ADD CONSTRAINT `activity_logs_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `activity_logs` ADD CONSTRAINT `activity_logs_traderId_fkey` FOREIGN KEY (`traderId`) REFERENCES `trader_profiles`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `items` ADD CONSTRAINT `items_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `categories`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `supplier_listings` ADD CONSTRAINT `supplier_listings_itemId_fkey` FOREIGN KEY (`itemId`) REFERENCES `items`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `supplier_listings` ADD CONSTRAINT `supplier_listings_supplierId_fkey` FOREIGN KEY (`supplierId`) REFERENCES `trader_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `listing_price_history` ADD CONSTRAINT `listing_price_history_listingId_fkey` FOREIGN KEY (`listingId`) REFERENCES `supplier_listings`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `order_assignments` ADD CONSTRAINT `order_assignments_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `order_assignments` ADD CONSTRAINT `order_assignments_supplierId_fkey` FOREIGN KEY (`supplierId`) REFERENCES `trader_profiles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `order_assignments` ADD CONSTRAINT `order_assignments_itemId_fkey` FOREIGN KEY (`itemId`) REFERENCES `items`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sub_orders` ADD CONSTRAINT `sub_orders_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sub_orders` ADD CONSTRAINT `sub_orders_traderId_fkey` FOREIGN KEY (`traderId`) REFERENCES `trader_profiles`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sub_orders` ADD CONSTRAINT `sub_orders_sourceSectionId_fkey` FOREIGN KEY (`sourceSectionId`) REFERENCES `sections`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sub_orders` ADD CONSTRAINT `sub_orders_destinationSectionId_fkey` FOREIGN KEY (`destinationSectionId`) REFERENCES `sections`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sub_order_items` ADD CONSTRAINT `sub_order_items_subOrderId_fkey` FOREIGN KEY (`subOrderId`) REFERENCES `sub_orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sub_order_items` ADD CONSTRAINT `sub_order_items_orderItemId_fkey` FOREIGN KEY (`orderItemId`) REFERENCES `order_items`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sub_order_assignments` ADD CONSTRAINT `sub_order_assignments_subOrderId_fkey` FOREIGN KEY (`subOrderId`) REFERENCES `sub_orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sub_order_assignments` ADD CONSTRAINT `sub_order_assignments_traderId_fkey` FOREIGN KEY (`traderId`) REFERENCES `trader_profiles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `delivery_notes` ADD CONSTRAINT `delivery_notes_subOrderId_fkey` FOREIGN KEY (`subOrderId`) REFERENCES `sub_orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `delivery_notes` ADD CONSTRAINT `delivery_notes_projectOrderId_fkey` FOREIGN KEY (`projectOrderId`) REFERENCES `project_orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `delivery_notes` ADD CONSTRAINT `delivery_notes_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `delivery_notes` ADD CONSTRAINT `delivery_notes_deliveredBy_fkey` FOREIGN KEY (`deliveredBy`) REFERENCES `trader_profiles`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `delivery_notes` ADD CONSTRAINT `delivery_notes_commissionRecordId_fkey` FOREIGN KEY (`commissionRecordId`) REFERENCES `commission_records`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `return_requests` ADD CONSTRAINT `return_requests_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `return_requests` ADD CONSTRAINT `return_requests_traderId_fkey` FOREIGN KEY (`traderId`) REFERENCES `trader_profiles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `return_requests` ADD CONSTRAINT `return_requests_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `return_requests` ADD CONSTRAINT `return_requests_exchangeOrderId_fkey` FOREIGN KEY (`exchangeOrderId`) REFERENCES `orders`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `return_request_items` ADD CONSTRAINT `return_request_items_returnRequestId_fkey` FOREIGN KEY (`returnRequestId`) REFERENCES `return_requests`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `return_request_items` ADD CONSTRAINT `return_request_items_orderItemId_fkey` FOREIGN KEY (`orderItemId`) REFERENCES `order_items`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `return_request_items` ADD CONSTRAINT `return_request_items_exchangeItemId_fkey` FOREIGN KEY (`exchangeItemId`) REFERENCES `items`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `invoices` ADD CONSTRAINT `invoices_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `invoices` ADD CONSTRAINT `invoices_subOrderId_fkey` FOREIGN KEY (`subOrderId`) REFERENCES `sub_orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `invoices` ADD CONSTRAINT `invoices_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `commission_records` ADD CONSTRAINT `commission_records_subOrderId_fkey` FOREIGN KEY (`subOrderId`) REFERENCES `sub_orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `commission_records` ADD CONSTRAINT `commission_records_projectOrderId_fkey` FOREIGN KEY (`projectOrderId`) REFERENCES `project_orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `commission_records` ADD CONSTRAINT `commission_records_cabinOrderId_fkey` FOREIGN KEY (`cabinOrderId`) REFERENCES `cabin_orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `commission_records` ADD CONSTRAINT `commission_records_traderId_fkey` FOREIGN KEY (`traderId`) REFERENCES `trader_profiles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `commission_records` ADD CONSTRAINT `commission_records_invoiceId_fkey` FOREIGN KEY (`invoiceId`) REFERENCES `commission_invoices`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `commission_invoices` ADD CONSTRAINT `commission_invoices_traderId_fkey` FOREIGN KEY (`traderId`) REFERENCES `trader_profiles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `trader_ledgers` ADD CONSTRAINT `trader_ledgers_traderId_fkey` FOREIGN KEY (`traderId`) REFERENCES `trader_profiles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `commission_ledger_entries` ADD CONSTRAINT `commission_ledger_entries_traderId_fkey` FOREIGN KEY (`traderId`) REFERENCES `trader_profiles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `commission_ledger_entries` ADD CONSTRAINT `commission_ledger_entries_commissionRecordId_fkey` FOREIGN KEY (`commissionRecordId`) REFERENCES `commission_records`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `commission_ledger_entries` ADD CONSTRAINT `commission_ledger_entries_invoiceId_fkey` FOREIGN KEY (`invoiceId`) REFERENCES `commission_invoices`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sections` ADD CONSTRAINT `sections_countryId_fkey` FOREIGN KEY (`countryId`) REFERENCES `countries`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `trader_sections` ADD CONSTRAINT `trader_sections_traderId_fkey` FOREIGN KEY (`traderId`) REFERENCES `trader_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `trader_sections` ADD CONSTRAINT `trader_sections_sectionId_fkey` FOREIGN KEY (`sectionId`) REFERENCES `sections`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `section_distances` ADD CONSTRAINT `section_distances_sourceSectionId_fkey` FOREIGN KEY (`sourceSectionId`) REFERENCES `sections`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `section_distances` ADD CONSTRAINT `section_distances_destinationSectionId_fkey` FOREIGN KEY (`destinationSectionId`) REFERENCES `sections`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cabin_materials` ADD CONSTRAINT `cabin_materials_manufacturerId_fkey` FOREIGN KEY (`manufacturerId`) REFERENCES `trader_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cabin_floor_options` ADD CONSTRAINT `cabin_floor_options_manufacturerId_fkey` FOREIGN KEY (`manufacturerId`) REFERENCES `trader_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cabin_door_styles` ADD CONSTRAINT `cabin_door_styles_manufacturerId_fkey` FOREIGN KEY (`manufacturerId`) REFERENCES `trader_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cabin_pricing_profiles` ADD CONSTRAINT `cabin_pricing_profiles_manufacturerId_fkey` FOREIGN KEY (`manufacturerId`) REFERENCES `trader_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cabin_designs` ADD CONSTRAINT `cabin_designs_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cabin_designs` ADD CONSTRAINT `cabin_designs_manufacturerId_fkey` FOREIGN KEY (`manufacturerId`) REFERENCES `trader_profiles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cabin_orders` ADD CONSTRAINT `cabin_orders_cabinDesignId_fkey` FOREIGN KEY (`cabinDesignId`) REFERENCES `cabin_designs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cabin_orders` ADD CONSTRAINT `cabin_orders_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cabin_orders` ADD CONSTRAINT `cabin_orders_manufacturerId_fkey` FOREIGN KEY (`manufacturerId`) REFERENCES `trader_profiles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `deposit_transactions` ADD CONSTRAINT `deposit_transactions_cabinOrderId_fkey` FOREIGN KEY (`cabinOrderId`) REFERENCES `cabin_orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `item_requests` ADD CONSTRAINT `item_requests_supplierId_fkey` FOREIGN KEY (`supplierId`) REFERENCES `trader_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `item_requests` ADD CONSTRAINT `item_requests_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `categories`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `item_requests` ADD CONSTRAINT `item_requests_resultingItemId_fkey` FOREIGN KEY (`resultingItemId`) REFERENCES `items`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `chat_conversations` ADD CONSTRAINT `chat_conversations_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `chat_messages` ADD CONSTRAINT `chat_messages_conversationId_fkey` FOREIGN KEY (`conversationId`) REFERENCES `chat_conversations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `customer_wallets` ADD CONSTRAINT `customer_wallets_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wallet_transactions` ADD CONSTRAINT `wallet_transactions_walletId_fkey` FOREIGN KEY (`walletId`) REFERENCES `customer_wallets`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wallet_topups` ADD CONSTRAINT `wallet_topups_walletId_fkey` FOREIGN KEY (`walletId`) REFERENCES `customer_wallets`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `blog_posts` ADD CONSTRAINT `blog_posts_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `blog_categories`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payment_transactions` ADD CONSTRAINT `payment_transactions_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

