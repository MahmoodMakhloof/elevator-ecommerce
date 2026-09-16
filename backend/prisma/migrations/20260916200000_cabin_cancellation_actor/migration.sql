-- Who cancelled a cabin order, and what happens to its held deposit.
ALTER TABLE `cabin_orders` ADD COLUMN `cancelledBy` VARCHAR(20) NULL,
    ADD COLUMN `cancellationOutcome` VARCHAR(20) NULL;
