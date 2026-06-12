# How It Works — accuracy + diagrams redesign

**Date:** 2026-06-12
**Surface:** `frontend-client/app/how-it-works/page.tsx` and `components/how-it-works/*` (+ bilingual copy in `lib/i18n/translations.ts`)
**Goal:** Make the customer-facing "How It Works" page tell the *real* story of how Montra Marketplace works, with honest copy and clear flow diagrams. No backend changes.

## Why
The page had three problems:
1. **Inaccurate claims** — "AI-powered BOM" (it's spec/template-driven, not AI), and unverifiable hard numbers (12,000+ parts, 250+ suppliers, 24/7, 100% guarantee, "save up to 30%").
2. **No real diagrams** — the "visuals" were decorative app-mockup cards, not step-by-step flows.
3. **Missing the journey** — nothing explained payment/deposits, order tracking statuses, delivery confirmation, or returns.

The three buying paths themselves (Buy parts · Project+BOM · Design a cabin) are accurate and verified against the backend.

## Decisions (from the user)
- **Claims:** drop unverifiable hard numbers → honest qualitative wording.
- **Depth:** full customer journey (3 paths **+** payment/deposit + tracking + delivery confirmation + returns). Commission internals stay private.
- **Diagrams:** a "How Montra works" overview map **+** one clean numbered flow diagram per path.

## Page structure (top → bottom)
1. Hero — kept, honest copy.
2. Sticky journey nav — Overview · Buy parts · Project + BOM · Design a cabin · After you order.
3. **Overview map** (new) — `You → Montra (compare · pay · track) → Vetted suppliers compete → Delivered & documented`.
4. Path 1 · Buy parts — flow diagram + parts categories (fake stat tiles → qualitative chips).
5. Path 2 · Project + BOM — flow diagram, "AI" → "automatic / spec-driven", BOM sample + project types kept.
6. Path 3 · Design a cabin — flow diagram + configurator mock + materials; notes deposit for custom work.
7. **After you order** (new) — payment methods (card · wallet · Fawry via secure gateway; deposit for large projects), status timeline (Confirmed → Processing → Shipped → Delivered with delivery notes), returns/exchanges.
8. Why Montra — 4 honest benefits.
9. FAQ — refreshed to match reality (turnaround, deposits, returns, payment methods).
10. Final CTA — qualitative trust chips, not fake counts.

## Flow content
- **Buy parts:** Browse & cart → Pay securely → Routed to best-rated suppliers → Track each shipment → Delivered & confirmed.
- **Project + BOM:** Enter specs → Auto-BOM built → Suppliers send offers → Compare & pick → Confirm & pay → Track to delivery.
- **Design a cabin:** Configure → Live price estimate → Place order → Pay deposit → Built to spec → Delivered.
- **After you order timeline:** Pay (card/wallet/Fawry) → Confirmed → Processing → Shipped → Delivered (with documentation) → Returns/exchange if needed.

## Components
- `FlowDiagram.tsx` (new) — reusable numbered-node rail with connecting line + arrows; RTL-aware; design-token themed; light/dark. Used by all 3 paths + the after-order timeline. Generalizes the bespoke rail currently duplicated in `Method1Flow`.
- `OverviewMap.tsx` (new) — bespoke "how it works" map (actor nodes vs platform node + return loop).
- `AfterYouOrder.tsx` (new) — payment + tracking + returns section.
- `Method1Flow.tsx` — retired; Path 1 uses `FlowDiagram`.

## Copy / i18n
- New content as inline `L(ar, en)` pairs (page's dominant pattern → guaranteed EN/AR parity), Egyptian-Arabic voice to match existing tone.
- Refresh the existing (unused-on-page) `howItWorks.faqN` strings in both locales and render them.
- Fix the inline "AI Powered / ذكاء اصطناعي" badge; remove fabricated stat tiles and trust counts.

## Non-goals
- No backend/API/schema changes. No new dependencies.
- `BUSINESS_OVERVIEW.html` sync is a separate follow-up.

## Verification
- `npx tsc --noEmit` clean in frontend-client.
- Dev server: `/how-it-works` returns 200 and renders in EN + AR, light + dark, mobile width — anchors scroll, diagrams render LTR/RTL.
