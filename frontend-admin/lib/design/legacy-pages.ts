/**
 * Pages not yet migrated to the admin kit (ADMIN_DESIGN_SYSTEM.md).
 * The hygiene test exempts them, but every entry must still be "dirty" —
 * remove a page from this list in the same commit that migrates it.
 * The heavy workflows at the bottom belong to sub-project 3.
 */
export const LEGACY_PAGES: readonly string[] = [
  // Operations
  "order-deposits/page.tsx",
  "returns/page.tsx",
  "returns/[id]/page.tsx",
  "returns/analytics/page.tsx",
  "service-requests/page.tsx",
  "service-requests/[id]/page.tsx",
  "maintenance/page.tsx",
  "maintenance/[id]/page.tsx",
  "support/page.tsx",
  "support/[id]/page.tsx",
  // Cabins
  "cabin-orders/page.tsx",
  "cabin-orders/deposits/page.tsx",
  "cabin-manufacturers/page.tsx",
  "cabin-manufacturers/new/page.tsx",
  "cabin-manufacturers/[id]/page.tsx",
  // Projects & BOM lists
  "projects/page.tsx",
  "projects/signals/page.tsx",
  "bom-patterns/page.tsx",
  "bom-patterns/coverage/page.tsx",
  // Catalog
  "item-requests/page.tsx",
  "listings/pending-review/page.tsx",
  "stock/page.tsx",
  "categories/page.tsx",
  "categories/new/page.tsx",
  "categories/[id]/edit/page.tsx",
  "brands/page.tsx",
  "brands/new/page.tsx",
  "brands/[id]/edit/page.tsx",
  "items/new/page.tsx",
  "items/[id]/edit/page.tsx",
  // Finance
  "commissions/page.tsx",
  "commissions/ledger/page.tsx",
  "commissions/supplier-payouts/page.tsx",
  "invoices/page.tsx",
  "financial/traders/page.tsx",
  "financial/traders/[id]/page.tsx",
  "wallet/page.tsx",
  "wallet/[userId]/page.tsx",
  // Accounts
  "traders/page.tsx",
  "traders/new/page.tsx",
  "users/page.tsx",
  "users/[id]/page.tsx",
  "admins/page.tsx",
  // Content
  "banners/page.tsx",
  "banners/new/page.tsx",
  "banners/[id]/edit/page.tsx",
  "blogs/page.tsx",
  "blogs/new/page.tsx",
  "blogs/[id]/edit/page.tsx",
  "blog-categories/page.tsx",
  "reviews/page.tsx",
  "completed-projects/page.tsx",
  "sections/page.tsx",
  "sections/new/page.tsx",
  "sections/[id]/edit/page.tsx",
  // System
  "whatsapp/page.tsx",
  "notifications/page.tsx",
  "service-coverage/page.tsx",
  "settings/page.tsx",
  "danger-zone/page.tsx",
  "activity/page.tsx",
  // Sub-project 3 — heavy workflows
  "analytics/page.tsx",
  "orders/[id]/page.tsx",
  "cabin-orders/[id]/page.tsx",
  "cabin-catalog/page.tsx",
  "bom-patterns/new/page.tsx",
  "bom-patterns/[id]/page.tsx",
  "bom-patterns/[id]/edit/page.tsx",
  "projects/[id]/page.tsx",
  "projects/[id]/offers/page.tsx",
  "traders/[id]/page.tsx",
];

/** Redirect-only routes — never scanned. */
export const REDIRECT_STUBS: readonly string[] = [
  "settings/company/page.tsx",
  "settings/system/page.tsx",
  "shipping-rates/page.tsx",
];
