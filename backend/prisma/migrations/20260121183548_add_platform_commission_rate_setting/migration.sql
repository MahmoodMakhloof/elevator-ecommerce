-- Add platform commission rate system setting
INSERT INTO `system_settings` (`id`, `key`, `value`, `category`, `label`, `description`, `createdAt`, `updatedAt`)
VALUES (
  UUID(),
  'platform_commission_rate',
  '0.025',
  'pricing',
  'Platform Commission Rate (Project Offers)',
  'Commission percentage added to supplier prices in project offers (e.g., 0.025 = 2.5%). This markup is hidden from traders and shown only to clients.',
  NOW(),
  NOW()
)
ON DUPLICATE KEY UPDATE
  `value` = VALUES(`value`),
  `category` = VALUES(`category`),
  `label` = VALUES(`label`),
  `description` = VALUES(`description`),
  `updatedAt` = NOW();
