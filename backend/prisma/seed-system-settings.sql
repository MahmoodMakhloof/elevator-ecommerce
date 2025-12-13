-- Seed default system settings for the admin dashboard
-- Run this in your MySQL database

-- Pricing Settings
INSERT INTO system_settings (id, `key`, value, category, label, description, createdAt, updatedAt)
VALUES 
  (UUID(), 'default_admin_margin_percent', '15', 'pricing', 'Default Admin Margin (%)', 'Default percentage markup added to supplier prices', NOW(), NOW()),
  (UUID(), 'min_admin_margin_percent', '10', 'pricing', 'Minimum Admin Margin (%)', 'Minimum allowed margin percentage', NOW(), NOW()),
  (UUID(), 'max_admin_margin_percent', '30', 'pricing', 'Maximum Admin Margin (%)', 'Maximum allowed margin percentage', NOW(), NOW()),
  (UUID(), 'tax_rate_percent', '14', 'pricing', 'Tax Rate (%)', 'VAT/Tax percentage applied to orders', NOW(), NOW()),
  (UUID(), 'currency', 'EGP', 'pricing', 'Default Currency', 'Currency used throughout the platform', NOW(), NOW())
ON DUPLICATE KEY UPDATE value=VALUES(value), updatedAt=NOW();

-- Order Settings
INSERT INTO system_settings (id, `key`, value, category, label, description, createdAt, updatedAt)
VALUES 
  (UUID(), 'order_timeout_hours', '48', 'orders', 'Order Timeout (hours)', 'Hours before an order times out if not accepted by supplier', NOW(), NOW()),
  (UUID(), 'auto_cancel_timeout_hours', '72', 'orders', 'Auto-Cancel Timeout (hours)', 'Hours before pending order is automatically cancelled', NOW(), NOW()),
  (UUID(), 'min_order_value', '100', 'orders', 'Minimum Order Value', 'Minimum order amount allowed', NOW(), NOW()),
  (UUID(), 'enable_partial_payment', 'true', 'orders', 'Enable Partial Payment', 'Allow customers to pay deposit (30%) upfront', NOW(), NOW()),
  (UUID(), 'deposit_percentage', '30', 'orders', 'Deposit Percentage', 'Percentage required for partial payment', NOW(), NOW())
ON DUPLICATE KEY UPDATE value=VALUES(value), updatedAt=NOW();

-- Payment Settings
INSERT INTO system_settings (id, `key`, value, category, label, description, createdAt, updatedAt)
VALUES 
  (UUID(), 'payment_gateway', 'paymob', 'payment', 'Payment Gateway', 'Active payment gateway (paymob, fawry)', NOW(), NOW()),
  (UUID(), 'enable_cash_on_delivery', 'true', 'payment', 'Enable Cash on Delivery', 'Allow COD payment method', NOW(), NOW()),
  (UUID(), 'enable_bank_transfer', 'true', 'payment', 'Enable Bank Transfer', 'Allow bank transfer payment method', NOW(), NOW())
ON DUPLICATE KEY UPDATE value=VALUES(value), updatedAt=NOW();

-- Supplier Settings
INSERT INTO system_settings (id, `key`, value, category, label, description, createdAt, updatedAt)
VALUES 
  (UUID(), 'supplier_response_timeout_hours', '24', 'supplier', 'Supplier Response Timeout (hours)', 'Hours before moving to next supplier if no response', NOW(), NOW()),
  (UUID(), 'max_supplier_retries', '3', 'supplier', 'Max Supplier Retries', 'Maximum number of suppliers to try per order', NOW(), NOW()),
  (UUID(), 'enable_supplier_rotation', 'true', 'supplier', 'Enable Supplier Rotation', 'Rotate between suppliers for better distribution', NOW(), NOW())
ON DUPLICATE KEY UPDATE value=VALUES(value), updatedAt=NOW();

-- General Settings
INSERT INTO system_settings (id, `key`, value, category, label, description, createdAt, updatedAt)
VALUES 
  (UUID(), 'platform_name', 'Elevator Marketplace', 'general', 'Platform Name', 'Name displayed throughout the platform', NOW(), NOW()),
  (UUID(), 'support_email', 'support@montralifts.com', 'general', 'Support Email', 'Customer support email address', NOW(), NOW()),
  (UUID(), 'support_phone', '+20 123 456 7890', 'general', 'Support Phone', 'Customer support phone number', NOW(), NOW()),
  (UUID(), 'enable_maintenance_mode', 'false', 'general', 'Maintenance Mode', 'Enable platform-wide maintenance mode', NOW(), NOW())
ON DUPLICATE KEY UPDATE value=VALUES(value), updatedAt=NOW();

-- Shipping Settings
INSERT INTO system_settings (id, `key`, value, category, label, description, createdAt, updatedAt)
VALUES 
  (UUID(), 'default_shipping_cost', '50', 'shipping', 'Default Shipping Cost', 'Default shipping cost per order', NOW(), NOW()),
  (UUID(), 'free_shipping_threshold', '5000', 'shipping', 'Free Shipping Threshold', 'Minimum order value for free shipping', NOW(), NOW()),
  (UUID(), 'estimated_delivery_days', '7-14', 'shipping', 'Estimated Delivery', 'Default delivery time estimate', NOW(), NOW())
ON DUPLICATE KEY UPDATE value=VALUES(value), updatedAt=NOW();
