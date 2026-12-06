-- Photos on support ticket replies: up to 4 uploaded image URLs per message (JSON string[]).
-- Additive only: nullable column, existing messages keep NULL (no attachments).

-- AlterTable
ALTER TABLE `support_ticket_messages` ADD COLUMN `attachments` JSON NULL;
