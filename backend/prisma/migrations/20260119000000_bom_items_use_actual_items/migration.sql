-- Migration: BOM Items now use actual Items instead of generic roles
-- This migration updates the BOM system to reference actual items from the catalog

-- Step 1: For any existing BOM items without itemId, we'll keep them as-is
-- (They will need to be manually updated by users)

-- Step 2: Add index on itemId for better query performance (already exists, but ensuring)
-- Already exists: @@index([itemId])

-- Step 3: Update the comment/documentation
-- The itemId field is now the primary way to specify BOM items
-- category and productRole are auto-populated from the item but kept for backward compatibility

-- Note: We're keeping itemId as nullable in the schema for backward compatibility
-- New BOM items MUST have itemId, but old ones can remain without it temporarily
