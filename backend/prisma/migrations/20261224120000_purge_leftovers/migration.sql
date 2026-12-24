-- Clean-up of what older permanent deletes left behind: its own kind in the audit list. Additive.
ALTER TABLE `purge_audits` MODIFY `targetKind` ENUM('TRADER', 'USER', 'ORDER', 'LEFTOVERS') NOT NULL;
