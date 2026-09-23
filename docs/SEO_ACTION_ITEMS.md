# SEO Program — Your Action Items

Companion to `docs/superpowers/specs/2026-09-23-seo-dominance-design.md`.

These are the items **only you can do** — they need accounts, a credit card, a
physical address, a phone that receives a verification code, supplier
relationships, or a business decision. Everything else is mine.

Ordered by what unblocks the most work.

---

## BLOCKING — Phase 0 cannot close without these

These gate the entire program. The code for all of them is already written and
env-gated (see "What I've already built" at the bottom) — it activates the
moment you paste the ID into the environment.

- [ ] **Create a GA4 property** for montralift.com
      -> Copy the Measurement ID (`G-XXXXXXXXXX`)
      -> Set `NEXT_PUBLIC_GA4_MEASUREMENT_ID` in production env
      *Blocks: all conversion measurement, every KPI in the spec.*

- [ ] **Create a Google Tag Manager container** (optional but recommended)
      -> Copy the container ID (`GTM-XXXXXXX`)
      -> Set `NEXT_PUBLIC_GTM_ID`
      *Lets you add tracking later without a deploy.*

- [ ] **Create a Microsoft Clarity project** (free, no credit card)
      -> Copy the project ID
      -> Set `NEXT_PUBLIC_CLARITY_PROJECT_ID`
      *Session replay on checkout/RFQ — shows where B2B buyers drop off.*

- [ ] **Export Search Console data** (you said GSC is already set up)
      -> Performance -> last 12 months -> Export -> Queries + Pages as CSV
      -> Drop into `docs/seo-data/` and tell me
      *Blocks: the entire keyword strategy. Right now I'd be guessing at what
      you already rank for. This is the single highest-value thing on this list.*

- [ ] **Confirm the sitemap is submitted** in GSC (`/sitemap.xml`)
      -> Also check Pages -> "Why pages aren't indexed" and send me a screenshot
      *Tells us how many of the 1,291 products Google actually indexed.*

---

## CRITICAL — the content ceiling (Phase 1)

This is the real bottleneck. I can build every system around it, but I
**cannot invent elevator specifications** — fabricated compatibility data would
get someone hurt and would destroy the trust signals we're trying to build.

- [ ] **Get real spec data from your suppliers / manufacturers**
      For each product line: load rating, voltage, dimensions, weight,
      compatibility (which elevator models/brands it fits), country of origin,
      warranty terms.
      Datasheets, PDFs, spreadsheets, even WhatsApp photos of a spec label —
      any format. I will structure it.
      *Blocks: all 1,291 product pages rising above 76 characters. Nothing
      ranks until this exists.*

- [ ] **Decide the priority tier** — which ~100 products matter most
      commercially? I'll sequence content by GSC impressions once I have the
      export, but your margin knowledge should override the data.

- [ ] **Confirm the returns/warranty policy** in a form I can mark up
      (you have a 14-day guarantee and a returns system — I need the exact
      customer-facing terms for `hasMerchantReturnPolicy` schema)

- [ ] **Confirm shipping terms per governorate**
      (you have coverage data for 27 governorates — I need delivery time and
      cost per zone for `shippingDetails` schema)
      *These two unlock Google merchant listings — free product placement in
      Google Shopping. High value, blocked only on your policy text.*

---

## HIGH — free traffic you're currently not getting

- [ ] **Create + verify Google Business Profile**
      Needs: physical address, phone that receives a code, business category
      ("Elevator parts supplier" / "مورد قطع غيار مصاعد"), hours.
      Verification is by postcard and takes 1-3 weeks — **start this week**,
      it's the long pole.
      *Wins Maps, the local pack, and branded search.*

- [ ] **Create a Google Merchant Center account** + verify/claim the domain
      *Free Shopping listings for all 1,291 products.*

- [ ] **Create Bing Webmaster Tools** (import directly from GSC, ~2 minutes)
      *Small traffic, near-zero effort, also feeds ChatGPT/Copilot search.*

- [ ] **Confirm canonical NAP** — the exact business Name, Address, Phone as
      they should appear everywhere. Must match `SiteJsonLd` exactly.
      *Inconsistent NAP actively suppresses local rankings.*

- [ ] **Fill in social profile URLs** in admin settings (Facebook, Instagram,
      LinkedIn, YouTube, TikTok)
      *Already wired to `sameAs` structured data — currently emitting empty.*

---

## MEDIUM — authority building (Phase 2-3)

- [ ] **Turn on customer reviews** and decide the collection policy
      *Enables `aggregateRating` -> star ratings in search results. Must be
      genuine reviews; fake ones are a manual-action risk.*

- [ ] **Warm intros for backlinks** — this needs your relationships, not my
      outreach templates:
      - Egyptian elevator/engineering trade bodies and syndicates
      - Elevator maintenance companies you already supply
      - Manufacturers whose brands you carry (supplier pages often link out)
      - Egyptian construction/industry trade press
      *I'll research targets and draft the Arabic outreach; you send them.*

- [ ] **Decide the supplier-anonymity boundary for content**
      Existing invariant: customers never see suppliers. Confirm brand names
      are safe to publish (they appear to be — `brands.json` is public-facing).

---

## Business decisions I need from you

- [ ] **Budget for tooling?** Ahrefs/Semrush (~$100-200/mo) makes competitor and
      rank tracking far better. Workable without it — GSC + manual SERP checks —
      just slower and blinder.
- [ ] **Who writes Arabic content at volume?** I can draft, but 1,291 products
      is large. In-house, freelancers, or AI-drafted + your technical review?
      *My recommendation: AI-drafted from real supplier datasheets, reviewed by
      someone who knows elevators. Never AI-invented.*
- [ ] **Is the EgyLifts image usage licensed?** 1,282 scraped images are a legal
      exposure independent of SEO. Worth a decision.

---

## What I've already built (no action needed)

- [x] Design spec — `docs/superpowers/specs/2026-09-23-seo-dominance-design.md`
- [x] This action list

Implementation in progress — analytics scaffolding and merchant-listing schema.
All env-gated: nothing renders until you supply the IDs above, so it is safe to
deploy before you've created the accounts.
