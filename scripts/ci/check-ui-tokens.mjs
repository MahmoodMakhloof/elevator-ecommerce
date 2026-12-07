#!/usr/bin/env node
/**
 * UI token guard (docs/DESIGN_PREMIUM.md, ui audit 2026-12-07 items 5 and 8).
 *
 *   node scripts/ci/check-ui-tokens.mjs           fail on any violation outside the allowlist
 *   node scripts/ci/check-ui-tokens.mjs --list    print every violation (allowlisted too)
 *
 * Bans in web app code (frontend-client|trader|admin app/ components/ lib/,
 * packages/used-market):
 *   offgrid   p*-1.5 / p*-2.5 / p*-3.5   spacing scale is 4·8·12·16·20·24·32·48
 *   tinytext  text-[10px] / text-[11px]  nothing under 12
 *   radius    rounded-3xl                 radii are 6·8·12·16·20·24 (sheet = rounded-sheet)
 *   gradient  bg-gradient-*               no gradients (rule 4)
 *   palette   raw Tailwind palette colours (gray/amber/emerald/sky/red-…) and
 *             bg-white: they ignore dark mode; use tokens (card, muted,
 *             text-muted-foreground, success/warning/danger/info + -soft,
 *             surface-sunken, action, signal…).
 *
 * ALLOWLIST below is a ratchet, not a licence: it lists the legacy and
 * marketing files that still violate a rule on 2026-12-07 and the rules they
 * break. A listed file may not pick up a NEW rule, an unlisted file may not
 * violate anything, and when a file is cleaned up the script tells you to
 * delete its entry. Zero dependencies, node only.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SCAN = [
  "frontend-client/app", "frontend-client/components", "frontend-client/lib",
  "frontend-trader/app", "frontend-trader/components", "frontend-trader/lib",
  "frontend-admin/app", "frontend-admin/components", "frontend-admin/lib",
  "packages/used-market",
];
// Generated copies of packages/used-market are checked at the source.
const SKIP = [/\/node_modules\//, /\.test\.tsx?$/, /\.spec\.tsx?$/, /\/__tests__\//, /^frontend-(client|trader)\/(components|lib)\/used\//];

const PALETTE = "slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose";
export const RULES = {
  offgrid: /(?<![\w-])-?p[xytrblse]?-(?:1\.5|2\.5|3\.5)(?![\w.])/,
  tinytext: /(?<![\w-])text-\[(?:10|11)px\]/,
  radius: /(?<![\w-])rounded(?:-[setblr]{1,2})?-3xl(?![\w-])/,
  gradient: /(?<![\w-])bg-gradient-/,
  palette: new RegExp(`(?<![\\w-])(?:bg|text|border(?:-[xytrblse])?|from|via|to|ring|ring-offset|fill|stroke|divide|outline|decoration|placeholder|accent|caret|shadow)-(?:${PALETTE})-\\d{2,3}(?![\\w])|(?<![\\w-])bg-white(?![\\w-])`),
};

// TODO(ui-core, audit 2026-12-07): legacy + marketing files still on the old
// palette/spacing. Fix a file, then delete its entry (or the cleaned rule).
// Owners: storefront marketing/landing (home, how-it-works, join, guides,
// legal), studio panels (ui-account), admin P2 pages (ui-account), product /
// cart / checkout (ui-shop), orders / tenders / offer form (ui-flows).
export const ALLOWLIST = {
  "frontend-admin/app/(auth)/login/page.tsx": ["gradient"],
  "frontend-admin/app/dashboard/analytics/page.tsx": ["gradient","palette"],
  "frontend-admin/app/dashboard/bom-patterns/[id]/edit/page.tsx": ["palette","tinytext"],
  "frontend-admin/app/dashboard/bom-patterns/[id]/page.tsx": ["gradient","offgrid","palette","tinytext"],
  "frontend-admin/app/dashboard/bom-patterns/coverage/page.tsx": ["offgrid"],
  "frontend-admin/app/dashboard/bom-patterns/new/page.tsx": ["palette","tinytext"],
  "frontend-admin/app/dashboard/cabin-catalog/page.tsx": ["offgrid","palette"],
  "frontend-admin/app/dashboard/cabin-orders/[id]/page.tsx": ["palette"],
  "frontend-admin/app/dashboard/cabin-orders/page.tsx": ["offgrid"],
  "frontend-admin/app/dashboard/items/ImportDialog.tsx": ["palette"],
  "frontend-admin/app/dashboard/order-deposits/page.tsx": ["offgrid"],
  "frontend-admin/app/dashboard/orders/[id]/page.tsx": ["palette"],
  "frontend-admin/app/dashboard/page.tsx": ["offgrid"],
  "frontend-admin/app/dashboard/part-requests/page.tsx": ["offgrid"],
  "frontend-admin/app/dashboard/projects/[id]/page.tsx": ["gradient","palette"],
  "frontend-admin/app/dashboard/providers/_nav.tsx": ["offgrid"],
  "frontend-admin/app/dashboard/service-coverage/page.tsx": ["offgrid"],
  "frontend-admin/app/dashboard/traders/[id]/page.tsx": ["gradient"],
  "frontend-admin/app/dashboard/whatsapp/Inbox.tsx": ["offgrid","tinytext"],
  "frontend-admin/app/dashboard/whatsapp/page.tsx": ["offgrid"],
  "frontend-admin/components/analytics/OperationsAnalytics.tsx": ["offgrid","palette"],
  "frontend-admin/components/banners/BannerHeroFields.tsx": ["offgrid","tinytext"],
  "frontend-admin/components/brand/MontraLogo.tsx": ["tinytext"],
  "frontend-admin/components/editor/RichTextEditor.tsx": ["offgrid"],
  "frontend-admin/components/market/market-reviews.tsx": ["offgrid","palette"],
  "frontend-admin/components/orders/OrderTimelineCard.tsx": ["offgrid","palette"],
  "frontend-admin/components/orders/SubOrderControls.tsx": ["offgrid","palette","tinytext"],
  "frontend-admin/components/service-coverage/CoverageTable.tsx": ["offgrid"],
  "frontend-admin/components/service-requests/QuoteBuilder.tsx": ["offgrid"],
  "frontend-admin/components/service-requests/RequestSummary.tsx": ["offgrid"],
  "frontend-admin/components/settings/tabs/CalculatorTab.tsx": ["offgrid"],
  "frontend-admin/components/shell/CommandPalette.tsx": ["tinytext"],
  "frontend-admin/components/shell/NotificationBell.tsx": ["tinytext"],
  "frontend-admin/components/shell/SidebarNav.tsx": ["offgrid","tinytext"],
  "frontend-admin/components/shell/Topbar.tsx": ["offgrid","tinytext"],
  "frontend-client/app/account/delete/DeleteAccountInfo.tsx": ["offgrid"],
  "frontend-client/app/blog/page.tsx": ["offgrid"],
  "frontend-client/app/brands/page.tsx": ["palette"],
  "frontend-client/app/cart/page.tsx": ["offgrid","tinytext"],
  "frontend-client/app/how-it-works/page.tsx": ["gradient"],
  "frontend-client/app/join/JoinContent.tsx": ["tinytext"],
  "frontend-client/app/market/r/[id]/page.tsx": ["offgrid"],
  "frontend-client/app/orders/page.tsx": ["offgrid"],
  "frontend-client/app/prices/page.tsx": ["offgrid"],
  "frontend-client/app/privacy/PrivacyContent.tsx": ["offgrid"],
  "frontend-client/app/projects/[id]/page.tsx": ["offgrid"],
  "frontend-client/app/projects/new/page.tsx": ["offgrid"],
  "frontend-client/app/projects/page.tsx": ["offgrid"],
  "frontend-client/app/provider/_nav.tsx": ["offgrid"],
  "frontend-client/app/returns/[id]/page.tsx": ["offgrid"],
  "frontend-client/app/returns/new/[orderId]/page.tsx": ["offgrid"],
  "frontend-client/app/returns/page.tsx": ["offgrid","tinytext"],
  "frontend-client/app/services/ServicesContent.tsx": ["gradient","offgrid"],
  "frontend-client/app/services/book/BookServiceContent.tsx": ["tinytext"],
  "frontend-client/app/services/installation/InstallationContent.tsx": ["gradient","offgrid"],
  "frontend-client/app/services/maintenance/MaintenanceContent.tsx": ["gradient","offgrid"],
  "frontend-client/app/technicians/_ui/bits.tsx": ["palette"],
  "frontend-client/app/terms/TermsContent.tsx": ["offgrid"],
  "frontend-client/app/traders/[slug]/page.tsx": ["palette"],
  "frontend-client/app/warranty/WarrantyContent.tsx": ["offgrid"],
  "frontend-client/components/brand/MontraLogo.tsx": ["tinytext"],
  "frontend-client/components/cabin/Cabin3DView.tsx": ["gradient","offgrid","palette"],
  "frontend-client/components/cabin/CabinDepositCard.tsx": ["tinytext"],
  "frontend-client/components/cabin/CabinDesignSummary.tsx": ["tinytext"],
  "frontend-client/components/catalog/CatalogBrowser.tsx": ["offgrid","tinytext"],
  "frontend-client/components/category/CategoriesClient.tsx": ["gradient"],
  "frontend-client/components/chat/ChatCards.tsx": ["tinytext"],
  "frontend-client/components/guides/GuideChecklist.tsx": ["offgrid"],
  "frontend-client/components/guides/GuideHubGrid.tsx": ["offgrid"],
  "frontend-client/components/guides/GuideHubHero.tsx": ["offgrid","tinytext"],
  "frontend-client/components/home/HomeHero.tsx": ["gradient"],
  "frontend-client/components/home/sections/ClientsSection.tsx": ["gradient"],
  "frontend-client/components/home/sections/MotionShowcaseSection.tsx": ["palette"],
  "frontend-client/components/home/sections/TrustStrip.tsx": ["offgrid"],
  "frontend-client/components/how-it-works/FlowDiagram.tsx": ["offgrid"],
  "frontend-client/components/join/DemoFrame.tsx": ["offgrid","tinytext"],
  "frontend-client/components/join/FactoryDemo.tsx": ["offgrid","tinytext"],
  "frontend-client/components/join/StatusTimeline.tsx": ["tinytext"],
  "frontend-client/components/join/SupplierDemo.tsx": ["offgrid"],
  "frontend-client/components/join/shared.tsx": ["tinytext"],
  "frontend-client/components/loyalty/LoyaltyCard.tsx": ["offgrid"],
  "frontend-client/components/market/ContactHint.tsx": ["palette"],
  "frontend-client/components/market/PartRequestForm.tsx": ["palette"],
  "frontend-client/components/market/QuoteLines.tsx": ["offgrid"],
  "frontend-client/components/market/QuoteLinesEditor.tsx": ["offgrid"],
  "frontend-client/components/market/RateTrader.tsx": ["palette"],
  "frontend-client/components/motion/FeatureScene.tsx": ["palette"],
  "frontend-client/components/payments/InstapayPayBox.tsx": ["palette"],
  "frontend-client/components/product/ItemDetailClient.tsx": ["offgrid","tinytext"],
  "frontend-client/components/product/ProPriceBadge.tsx": ["offgrid","tinytext"],
  "frontend-client/components/product/ProductCard.tsx": ["gradient","offgrid","tinytext"],
  "frontend-client/components/projects-gallery/ProjectCard.tsx": ["gradient"],
  "frontend-client/components/projects/BOMItemSelector.tsx": ["offgrid","tinytext"],
  "frontend-client/components/projects/BOMTable.tsx": ["offgrid","palette"],
  "frontend-client/components/projects/ProjectCard.tsx": ["tinytext"],
  "frontend-client/components/projects/ProjectForm.tsx": ["tinytext"],
  "frontend-client/components/projects/ProjectLifecycle.tsx": ["tinytext"],
  "frontend-client/components/services/booking/PaymentDetailsCard.tsx": ["offgrid"],
  "frontend-client/components/services/booking/StepElevator.tsx": ["tinytext"],
  "frontend-client/components/services/booking/StepReview.tsx": ["offgrid"],
  "frontend-client/components/services/request/QuoteCard.tsx": ["offgrid"],
  "frontend-client/components/services/request/RequestTimeline.tsx": ["tinytext"],
  "frontend-client/components/shared/MontraGuarantee.tsx": ["offgrid","tinytext"],
  "frontend-client/components/shared/ValuePillars.tsx": ["offgrid"],
  "frontend-client/components/store/StoreAvailabilityBanner.tsx": ["palette"],
  "frontend-client/components/studio/Inspector.tsx": ["offgrid"],
  "frontend-client/components/studio/StatusBar.tsx": ["offgrid","tinytext"],
  "frontend-client/components/studio/StudioBrandBadge.tsx": ["tinytext"],
  "frontend-client/components/studio/StudioCanvas.tsx": ["offgrid","tinytext"],
  "frontend-client/components/studio/StudioShell.tsx": ["offgrid"],
  "frontend-client/components/studio/StudioTopBar.tsx": ["offgrid","tinytext"],
  "frontend-client/components/studio/Tip.tsx": ["offgrid"],
  "frontend-client/components/studio/ease/CoachTour.tsx": ["offgrid","tinytext"],
  "frontend-client/components/studio/ease/CommandPalette.tsx": ["offgrid","tinytext"],
  "frontend-client/components/studio/ease/CompareDialog.tsx": ["offgrid","tinytext"],
  "frontend-client/components/studio/ease/CompliancePanel.tsx": ["offgrid","tinytext"],
  "frontend-client/components/studio/ease/EaseLayer.tsx": ["tinytext"],
  "frontend-client/components/studio/ease/Guidance.tsx": ["offgrid","tinytext"],
  "frontend-client/components/studio/ease/RecentFinishes.tsx": ["tinytext"],
  "frontend-client/components/studio/ease/ShortcutsSheet.tsx": ["offgrid","tinytext"],
  "frontend-client/components/studio/ease/StudioPlan.tsx": ["offgrid","palette","tinytext"],
  "frontend-client/components/studio/ease/ThemesSection.tsx": ["offgrid","tinytext"],
  "frontend-client/components/studio/immersive/ArDialog.tsx": ["offgrid","palette"],
  "frontend-client/components/studio/immersive/ImmersiveLayer.tsx": ["offgrid"],
  "frontend-client/components/studio/immersive/WalkInOverlay.tsx": ["offgrid"],
  "frontend-client/components/studio/panels/AccessoriesPanel.tsx": ["tinytext"],
  "frontend-client/components/studio/panels/DoorsPanel.tsx": ["offgrid","tinytext"],
  "frontend-client/components/studio/panels/EngineeringPanel.tsx": ["offgrid","tinytext"],
  "frontend-client/components/studio/panels/FinishPanel.tsx": ["tinytext"],
  "frontend-client/components/studio/panels/LandingPanel.tsx": ["tinytext"],
  "frontend-client/components/studio/panels/LayoutProSections.tsx": ["offgrid","tinytext"],
  "frontend-client/components/studio/panels/LightingSection.tsx": ["tinytext"],
  "frontend-client/components/studio/panels/MaterialBrowser.tsx": ["tinytext"],
  "frontend-client/components/studio/panels/OptionSwatchGrid.tsx": ["offgrid","tinytext"],
  "frontend-client/components/studio/panels/ProGroup.tsx": ["offgrid","tinytext"],
  "frontend-client/components/studio/panels/SizePanel.tsx": ["offgrid","tinytext"],
  "frontend-client/components/studio/panels/SurfaceProSections.tsx": ["tinytext"],
  "frontend-client/components/studio/panels/WallsPanel.tsx": ["offgrid","tinytext"],
  "frontend-client/components/studio/panels/shared.tsx": ["offgrid","tinytext"],
  "frontend-client/components/trust/Stars.tsx": ["palette"],
  "frontend-client/components/wallet/WalletTopUpCard.tsx": ["offgrid"],
  "frontend-client/lib/tenders/trust.tsx": ["palette"],
  "frontend-trader/app/dashboard/balance/page.tsx": ["offgrid"],
  "frontend-trader/app/dashboard/cabin-catalog/page.tsx": ["offgrid","tinytext"],
  "frontend-trader/app/dashboard/item-requests/page.tsx": ["tinytext"],
  "frontend-trader/app/dashboard/layout.tsx": ["offgrid"],
  "frontend-trader/app/dashboard/listings/[id]/edit/page.tsx": ["offgrid"],
  "frontend-trader/app/dashboard/listings/new/page.tsx": ["offgrid"],
  "frontend-trader/app/dashboard/listings/quick-edit/page.tsx": ["offgrid"],
  "frontend-trader/app/dashboard/market/[id]/page.tsx": ["offgrid","palette"],
  "frontend-trader/app/dashboard/market/page.tsx": ["palette"],
  "frontend-trader/app/dashboard/market/plan/page.tsx": ["palette"],
  "frontend-trader/app/dashboard/orders/[id]/page.tsx": ["offgrid","tinytext"],
  "frontend-trader/app/dashboard/settings/page.tsx": ["offgrid","tinytext"],
  "frontend-trader/app/dashboard/support/[id]/page.tsx": ["offgrid"],
  "frontend-trader/components/NotificationAlerts.tsx": ["offgrid"],
  "frontend-trader/components/assistant/AssistantCards.tsx": ["tinytext"],
  "frontend-trader/components/brand/MontraLogo.tsx": ["tinytext"],
  "frontend-trader/components/dashboard/SupplierHome.tsx": ["offgrid"],
  "frontend-trader/components/listings/import-preview-dialog.tsx": ["offgrid"],
  "frontend-trader/components/listings/quick-edit/catalog-picker-dialog.tsx": ["offgrid"],
  "frontend-trader/components/market/RequesterBadge.tsx": ["palette"],
  "frontend-trader/components/market/UsageMeter.tsx": ["palette"],
  "frontend-trader/components/shell/NotificationBell.tsx": ["tinytext"],
  "frontend-trader/components/tenders/trust.tsx": ["palette"],
};

function walk(rel, out) {
  const abs = path.join(ROOT, rel);
  if (!fs.existsSync(abs)) return;
  for (const e of fs.readdirSync(abs, { withFileTypes: true })) {
    const r = `${rel}/${e.name}`;
    if (e.isDirectory()) walk(r, out);
    else if (/\.(tsx?|jsx?)$/.test(e.name) && !SKIP.some((re) => re.test(r))) out.push(r);
  }
}

/** Every violation: { file, line, rule, text }. Comment lines are ignored. */
export function scan() {
  const files = [];
  for (const d of SCAN) walk(d, files);
  const out = [];
  for (const file of files.sort()) {
    const lines = fs.readFileSync(path.join(ROOT, file), "utf8").split("\n");
    lines.forEach((text, i) => {
      const t = text.trim();
      if (t.startsWith("//") || t.startsWith("*") || t.startsWith("/*")) return;
      for (const [rule, re] of Object.entries(RULES)) if (re.test(text)) out.push({ file, line: i + 1, rule, text: t.slice(0, 140) });
    });
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const list = process.argv.includes("--list");
  const v = scan();
  const seen = new Map();
  let bad = 0;
  for (const x of v) {
    if (!seen.has(x.file)) seen.set(x.file, new Set());
    seen.get(x.file).add(x.rule);
    const allowed = (ALLOWLIST[x.file] ?? []).includes(x.rule);
    if (list || !allowed) console.log(`${allowed ? "allow" : "ERROR"} ${x.file}:${x.line} [${x.rule}] ${x.text}`);
    if (!allowed) bad++;
  }
  let stale = 0;
  for (const [file, rules] of Object.entries(ALLOWLIST)) {
    const left = rules.filter((r) => !seen.get(file)?.has(r));
    if (left.length) {
      stale++;
      console.log(`clean ${file}: no longer breaks [${left.join(", ")}] — remove it from ALLOWLIST in scripts/ci/check-ui-tokens.mjs`);
    }
  }
  if (bad) {
    console.error(`\n${bad} UI token violation(s). Use design tokens (see the header of scripts/ci/check-ui-tokens.mjs).`);
    process.exit(1);
  }
  console.log(`ui tokens ok (${v.length} allowlisted legacy hit(s) in ${Object.keys(ALLOWLIST).length} file(s)${stale ? `, ${stale} entr${stale === 1 ? "y" : "ies"} to tidy` : ""}).`);
}
