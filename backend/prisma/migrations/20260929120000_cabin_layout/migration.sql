-- Fixture placement (handrails, mirror, feature panel, skirting); null = Montra's default.
ALTER TABLE `cabin_designs` ADD COLUMN `layout` JSON NULL;
