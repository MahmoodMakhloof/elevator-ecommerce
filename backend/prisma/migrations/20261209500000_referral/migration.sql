-- Growth item 4 («هات زميلك»). Additive only.
ALTER TABLE `wallet_transactions` MODIFY `reason` ENUM('CASHBACK', 'COMPENSATION', 'REFUND', 'TOPUP', 'PENALTY_FAILED_DELIVERY', 'DEPOSIT_FORFEIT', 'ADJUSTMENT', 'REFERRAL_REWARD') NOT NULL;

CREATE TABLE `referral_codes` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `code` VARCHAR(12) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `referral_codes_userId_key`(`userId`),
    UNIQUE INDEX `referral_codes_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `referrals` (
    `id` VARCHAR(191) NOT NULL,
    `referrerId` VARCHAR(191) NOT NULL,
    `referredUserId` VARCHAR(191) NOT NULL,
    `code` VARCHAR(12) NOT NULL,
    `countryCode` CHAR(2) NULL,
    `phoneKey` VARCHAR(64) NOT NULL,
    `deviceKey` VARCHAR(64) NULL,
    `status` VARCHAR(16) NOT NULL DEFAULT 'PENDING',
    `flagReason` VARCHAR(40) NULL,
    `qualifiedAt` DATETIME(3) NULL,
    `rewardAmount` DECIMAL(19, 4) NULL,
    `rewardCurrency` CHAR(3) NULL,
    `walletTxId` VARCHAR(191) NULL,
    `rewardedAt` DATETIME(3) NULL,
    `reviewedById` VARCHAR(191) NULL,
    `reviewedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `referrals_referredUserId_key`(`referredUserId`),
    UNIQUE INDEX `referrals_phoneKey_key`(`phoneKey`),
    UNIQUE INDEX `referrals_walletTxId_key`(`walletTxId`),
    INDEX `referrals_referrerId_createdAt_idx`(`referrerId`, `createdAt`),
    INDEX `referrals_referrerId_status_rewardedAt_idx`(`referrerId`, `status`, `rewardedAt`),
    INDEX `referrals_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `referrals_deviceKey_idx`(`deviceKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
