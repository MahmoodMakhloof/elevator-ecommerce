import { createInterface } from 'node:readline'
import { resolve } from 'node:path'
import { PrismaClient, UserRole } from '@prisma/client'
import { readWorkbook, validateRows, seedCatalog } from './seed-catalog'

/**
 * PRODUCTION BOOTSTRAP — resets the database to a clean, real-data-only state.
 *
 * Deletes ALL transactional data, ALL suppliers (TraderProfile), ALL supplier
 * listings, ALL non-admin users, and the existing catalog — then reseeds the
 * real scraped catalog (items + categories) via the already-tested
 * `seedCatalog` from `seed-catalog.ts`. Creates ZERO suppliers and ZERO
 * supplier listings: every product is intentionally unpriced until a real
 * supplier lists it.
 *
 * ADMIN users, CompanySetting, SystemSetting, Country, Section and
 * SectionDistance are preserved untouched (present or absent, as found).
 *
 * Usage:
 *   npx ts-node prisma/bootstrap-production.ts --yes-wipe-production
 *   npx ts-node prisma/bootstrap-production.ts --yes-wipe-production --non-interactive   (CI)
 *
 * See /.superpowers/sdd/bootstrap-production-report.md for the exact deletion
 * order this script uses and why it differs from prisma/seed-clean.ts.
 */

export interface BootstrapArgs {
  yesWipeProduction: boolean
  nonInteractive: boolean
  workbook: string
  imageBaseUrl?: string
}

/** Pure — no I/O, no defaults resolved from disk. Testable without a database. */
export const parseArgs = (
  argv: string[],
  env: Record<string, string | undefined> = process.env,
  scriptDir: string = __dirname,
): BootstrapArgs => {
  const yesWipeProduction = argv.includes('--yes-wipe-production')
  const nonInteractive = argv.includes('--non-interactive')

  const workbookFlagRaw = argv.find((a) => a.startsWith('--workbook='))
  const workbook = workbookFlagRaw
    ? workbookFlagRaw.split('=').slice(1).join('=')
    : (env.CATALOG_WORKBOOK ?? resolve(scriptDir, '../../catalog-data/excel/montra-catalog.xlsx'))

  const baseFlagRaw = argv.find((a) => a.startsWith('--image-base-url='))
  const imageBaseUrl = baseFlagRaw
    ? baseFlagRaw.split('=').slice(1).join('=')
    : env.CATALOG_IMAGE_BASE_URL

  return { yesWipeProduction, nonInteractive, workbook, imageBaseUrl }
}

const confirm = async (expected: string): Promise<boolean> => {
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  const answer = await new Promise<string>((r) => rl.question(`Type "${expected}" to continue: `, r))
  rl.close()
  return answer.trim() === expected
}

// ---------------------------------------------------------------------------
// Preflight report — printed before any mutation so there is a record of what
// is about to be deleted, even though the operator has already committed via
// --yes-wipe-production.
// ---------------------------------------------------------------------------

export interface PreflightCounts {
  usersByRole: Record<string, number>
  traderProfiles: number
  supplierListings: number
  orders: number
  subOrders: number
  commissionRecords: number
  commissionLedgerEntries: number
  items: number
  categories: number
}

const gatherPreflightCounts = async (prisma: PrismaClient): Promise<PreflightCounts> => {
  const [roleGroups, traderProfiles, supplierListings, orders, subOrders, commissionRecords, commissionLedgerEntries, items, categories] =
    await Promise.all([
      prisma.user.groupBy({ by: ['role'], _count: { _all: true } }),
      prisma.traderProfile.count(),
      prisma.supplierListing.count(),
      prisma.order.count(),
      prisma.subOrder.count(),
      prisma.commissionRecord.count(),
      prisma.commissionLedgerEntry.count(),
      prisma.item.count(),
      prisma.category.count(),
    ])
  const usersByRole: Record<string, number> = {}
  for (const g of roleGroups) usersByRole[g.role] = g._count._all
  return { usersByRole, traderProfiles, supplierListings, orders, subOrders, commissionRecords, commissionLedgerEntries, items, categories }
}

const printPreflightReport = (c: PreflightCounts): void => {
  console.log('\n' + '='.repeat(60))
  console.log('PREFLIGHT REPORT — the following will be PERMANENTLY DELETED')
  console.log('='.repeat(60))
  console.log('Users by role:')
  for (const role of Object.values(UserRole)) {
    const marker = role === UserRole.ADMIN ? '  (PRESERVED — not deleted)' : '  (DELETED)'
    console.log(`  ${role.padEnd(20)} ${String(c.usersByRole[role] ?? 0).padStart(6)}${marker}`)
  }
  console.log('Suppliers & listings:')
  console.log(`  trader profiles       ${String(c.traderProfiles).padStart(6)}`)
  console.log(`  supplier listings     ${String(c.supplierListings).padStart(6)}`)
  console.log('Transactional data:')
  console.log(`  orders                ${String(c.orders).padStart(6)}`)
  console.log(`  sub-orders            ${String(c.subOrders).padStart(6)}`)
  console.log(`  commission records    ${String(c.commissionRecords).padStart(6)}`)
  console.log(`  commission ledger     ${String(c.commissionLedgerEntries).padStart(6)}`)
  console.log('Existing catalog (will be replaced):')
  console.log(`  items                 ${String(c.items).padStart(6)}`)
  console.log(`  categories            ${String(c.categories).padStart(6)}`)
  console.log('='.repeat(60) + '\n')
}

// ---------------------------------------------------------------------------
// End-state assertions — verified after seeding. Any failure here means the
// database is left in a state that must not be treated as "bootstrapped".
// ---------------------------------------------------------------------------

export interface EndStateCounts {
  supplierListingCount: number
  traderProfileCount: number
  itemCount: number
  expectedItemCount: number
  categoryCount: number
  adminCountBefore: number
  adminCountAfter: number
}

/** Pure — throws with every violation listed, not just the first. Testable without a database. */
export const assertEndState = (c: EndStateCounts): void => {
  const errors: string[] = []
  if (c.supplierListingCount !== 0) {
    errors.push(`expected 0 supplier listings, found ${c.supplierListingCount}`)
  }
  if (c.traderProfileCount !== 0) {
    errors.push(`expected 0 trader profiles, found ${c.traderProfileCount}`)
  }
  if (!(c.itemCount > 0)) {
    errors.push(`expected item count > 0, found ${c.itemCount}`)
  }
  if (c.itemCount !== c.expectedItemCount) {
    errors.push(`expected ${c.expectedItemCount} items (workbook product rows), found ${c.itemCount}`)
  }
  if (!(c.categoryCount > 0)) {
    errors.push(`expected category count > 0, found ${c.categoryCount}`)
  }
  if (c.adminCountAfter !== c.adminCountBefore) {
    errors.push(`admin user count changed: was ${c.adminCountBefore}, now ${c.adminCountAfter}`)
  }
  if (errors.length > 0) {
    throw new Error(`bootstrap end-state assertion failed:\n  - ${errors.join('\n  - ')}`)
  }
}

// ---------------------------------------------------------------------------
// Deletion — FK-safe order. See the report doc for the full derivation; this
// is a superset of prisma/seed-clean.ts's order, extended with tables added
// to the schema since that script was written (cabin orders/designs, project
// orders, customer wallets, item requests, chat, payment/deposit
// transactions, listing price history) that carry ON DELETE RESTRICT
// constraints seed-clean.ts does not account for. CompanySetting,
// SystemSetting, Country, Section and SectionDistance are deliberately never
// touched.
// ---------------------------------------------------------------------------

const wipeTransactionalData = async (prisma: PrismaClient): Promise<void> => {
  const wipe = async (label: string, fn: () => Promise<{ count: number }>): Promise<void> => {
    const { count } = await fn()
    console.log(`  - ${label}: ${count} deleted`)
  }

  console.log('Deleting transactional data, suppliers, listings and catalog...')

  // Payments / deposits (leaf tables; cascade from order/cabinOrder anyway, deleted
  // explicitly for a deterministic, auditable order)
  await wipe('payment transactions', () => prisma.paymentTransaction.deleteMany())
  await wipe('deposit transactions', () => prisma.depositTransaction.deleteMany())

  // Financial documents
  await wipe('invoices', () => prisma.invoice.deleteMany())

  // Returns & exchanges
  await wipe('return request items', () => prisma.returnRequestItem.deleteMany())
  await wipe('return requests', () => prisma.returnRequest.deleteMany())

  // SubOrders (must precede orders)
  await wipe('sub-order items', () => prisma.subOrderItem.deleteMany())
  await wipe('sub-order assignments', () => prisma.subOrderAssignment.deleteMany())
  await wipe('sub-orders', () => prisma.subOrder.deleteMany())

  // Orders & assignments
  await wipe('order assignments', () => prisma.orderAssignment.deleteMany())
  await wipe('order items', () => prisma.orderItem.deleteMany())
  await wipe('orders', () => prisma.order.deleteMany())

  // RFQ / projects & BOM
  await wipe('supplier offer items', () => prisma.supplierOfferItem.deleteMany())
  await wipe('supplier offers', () => prisma.supplierOffer.deleteMany())
  await wipe('bill-of-material items', () => prisma.billOfMaterialItem.deleteMany())
  await wipe('project specifications', () => prisma.projectSpecification.deleteMany())
  // project_orders.projectId is ON DELETE RESTRICT (not cascade) — must be gone
  // before `project` is deleted, unlike the older seed-clean.ts ordering.
  await wipe('project order items', () => prisma.projectOrderItem.deleteMany())
  await wipe('project orders', () => prisma.projectOrder.deleteMany())
  // cabin_orders.cabinDesignId / manufacturerId / userId are all RESTRICT —
  // must be gone before cabin designs, trader profiles and users.
  await wipe('cabin orders', () => prisma.cabinOrder.deleteMany())
  await wipe('cabin designs', () => prisma.cabinDesign.deleteMany())
  await wipe('projects', () => prisma.project.deleteMany())
  await wipe('bom pattern items', () => prisma.bomPatternItem.deleteMany())
  await wipe('bom patterns', () => prisma.bomPattern.deleteMany())

  // Supplier listings & catalog
  await wipe('listing price history', () => prisma.listingPriceHistory.deleteMany())
  await wipe('supplier listings', () => prisma.supplierListing.deleteMany())
  // item_requests.categoryId is RESTRICT — must be gone before categories.
  await wipe('item requests', () => prisma.itemRequest.deleteMany())
  await wipe('items', () => prisma.item.deleteMany())

  // Reviews & favorites
  await wipe('reviews', () => prisma.review.deleteMany())
  await wipe('favorites', () => prisma.favorite.deleteMany())

  // Notifications & activity
  await wipe('notifications', () => prisma.notification.deleteMany())
  await wipe('activity logs', () => prisma.activityLog.deleteMany())

  // Addresses & support
  await wipe('addresses', () => prisma.address.deleteMany())
  await wipe('support tickets', () => prisma.supportTicket.deleteMany())

  // AI chatbot history
  await wipe('chat messages', () => prisma.chatMessage.deleteMany())
  await wipe('chat conversations', () => prisma.chatConversation.deleteMany())

  // Banners & pricing rules
  await wipe('banners', () => prisma.banner.deleteMany())
  await wipe('pricing rules', () => prisma.pricingRule.deleteMany())

  // Categories — children first, then parents (self-referencing parentId).
  // Verified live: categories.parentId is ON DELETE SET NULL, so this
  // two-step split is not strictly required for FK safety, but it is kept to
  // match the proven, already-tested ordering in seed-clean.ts.
  await wipe('subcategories', () => prisma.category.deleteMany({ where: { parentId: { not: null } } }))
  await wipe('categories', () => prisma.category.deleteMany())

  // Customer wallet (wallet_transactions/wallet_topups.walletId are RESTRICT
  // to customer_wallets; customer_wallets.userId is RESTRICT to users)
  await wipe('wallet transactions', () => prisma.walletTransaction.deleteMany())
  await wipe('wallet topups', () => prisma.walletTopup.deleteMany())
  await wipe('customer wallets', () => prisma.customerWallet.deleteMany())

  // Commission system (must precede trader profiles — all *.traderId FKs here are RESTRICT)
  await wipe('commission ledger entries', () => prisma.commissionLedgerEntry.deleteMany())
  await wipe('trader ledgers', () => prisma.traderLedger.deleteMany())
  await wipe('commission records', () => prisma.commissionRecord.deleteMany())
  await wipe('commission invoices', () => prisma.commissionInvoice.deleteMany())

  // Delivery notes (references commission records)
  await wipe('delivery notes', () => prisma.deliveryNote.deleteMany())

  // Trader profiles (trader_sections cascade automatically: TraderSection.trader
  // is ON DELETE CASCADE, so no explicit delete is needed here)
  await wipe('trader profiles', () => prisma.traderProfile.deleteMany())

  // Non-admin users last — TraderProfile.user is ON DELETE CASCADE, so any
  // stray trader profile would go with its user, but we delete traderProfile
  // explicitly above anyway so the ordering stays deterministic.
  await wipe('non-admin users', () => prisma.user.deleteMany({ where: { role: { not: UserRole.ADMIN } } }))
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

const main = async (): Promise<void> => {
  const args = parseArgs(process.argv.slice(2))

  if (!args.yesWipeProduction) {
    console.error('Refusing to run: this script wipes production data.')
    console.error('Re-run with --yes-wipe-production to proceed (plus typed confirmation, unless --non-interactive).')
    process.exitCode = 1
    return
  }

  // Validate the workbook BEFORE touching the database — a broken workbook
  // must never leave the database wiped with nothing to reseed.
  if (!args.workbook) throw new Error('no workbook path resolved')
  const { categories, products } = readWorkbook(args.workbook)
  const workbookErrors = validateRows(categories, products)
  if (workbookErrors.length > 0) {
    console.error(`workbook validation failed with ${workbookErrors.length} error(s):`)
    for (const e of workbookErrors.slice(0, 25)) console.error(`  - ${e}`)
    throw new Error('aborting before any database mutation — fix the workbook first')
  }
  console.log(`workbook OK: ${categories.length} categories, ${products.length} products`)

  const prisma = new PrismaClient()
  try {
    const preflight = await gatherPreflightCounts(prisma)
    printPreflightReport(preflight)

    const adminCountBefore = preflight.usersByRole[UserRole.ADMIN] ?? 0
    if (adminCountBefore === 0) {
      throw new Error(
        'refusing to proceed: there are 0 ADMIN users. Resetting now would lock everyone out of the ' +
        'platform. Create at least one ADMIN user before running this script.',
      )
    }
    console.log(`admin users preserved: ${adminCountBefore}`)

    if (!args.nonInteractive) {
      const confirmed = await confirm('RESET PRODUCTION')
      if (!confirmed) throw new Error('reset not confirmed — aborting, no changes made')
    } else {
      console.log('--non-interactive: skipping typed confirmation prompt')
    }

    await wipeTransactionalData(prisma)

    console.log('\nSeeding real catalog...')
    await seedCatalog({ workbook: args.workbook, wipe: false, imageBaseUrl: args.imageBaseUrl })

    console.log('\nVerifying end state...')
    const [supplierListingCount, traderProfileCount, itemCount, categoryCount, adminCountAfter] = await Promise.all([
      prisma.supplierListing.count(),
      prisma.traderProfile.count(),
      prisma.item.count(),
      prisma.category.count(),
      prisma.user.count({ where: { role: UserRole.ADMIN } }),
    ])
    assertEndState({
      supplierListingCount,
      traderProfileCount,
      itemCount,
      expectedItemCount: products.length,
      categoryCount,
      adminCountBefore,
      adminCountAfter,
    })

    console.log('\n' + '='.repeat(60))
    console.log('BOOTSTRAP COMPLETE')
    console.log('='.repeat(60))
    console.log(`  admin users        ${String(adminCountAfter).padStart(6)}`)
    console.log(`  trader profiles    ${String(traderProfileCount).padStart(6)}`)
    console.log(`  supplier listings  ${String(supplierListingCount).padStart(6)}`)
    console.log(`  categories         ${String(categoryCount).padStart(6)}`)
    console.log(`  items              ${String(itemCount).padStart(6)}`)
    console.log('='.repeat(60))
    console.log('\nThe platform is ready to onboard real suppliers.\n')
  } finally {
    await prisma.$disconnect()
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error('\nBOOTSTRAP FAILED:', err instanceof Error ? err.message : err)
    process.exit(1)
  })
}
