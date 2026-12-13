# MONTRA — Market & Competitive Research (Phase 0 audit)

Prepared 2026-12-13. All web sources accessed 2026-12-13 (access date applies to every `S#` in section 11).
Scope: Egypt (live), Saudi Arabia (planned), GCC (later). Companion file: `docs/MONTRA_GO_TO_MARKET.md`.

**Tagging rules used in this file**
- `[SOURCED: S#]` = figure/claim taken from a source in section 11 (URL there). Many come from paid-report vendor landing pages (snippets only) and are low-confidence; this is stated where it matters.
- `[ESTIMATE: method]` = my derivation, method shown, inputs are assumptions.
- `[UNKNOWN]` = looked for, not found. "Not found" is a valid result and is listed in section 10.
- `[REPO]` = fact about Montra itself from the repo (not external).

---

## 0. Read this first: what these numbers are NOT

Every "elevator market size" figure below comes from a market-report vendor (Arizton, Credence, Ken Research, NextMSC, Markntel, Research and Markets). They measure **new elevator and escalator equipment (units or USD) plus, at best, a service line item** for the whole country. They are **not** Montra's TAM:

| Montra revenue pool | What it actually depends on | Covered by vendor "market size"? |
|---|---|---|
| Spare-parts trade (RFQ market + store) | Installed base x annual parts consumption per lift x share bought through a digital channel | No. Vendors give no parts-aftermarket figure for EG or KSA. [UNKNOWN] |
| Maintenance-contract and repair labour (technician/services network) | Installed base under contract x contract price | No. Maintenance is a listed segment, with no value shown. [SOURCED: S1, S4] |
| Tenders / project procurement | Public + private project count and ticket size | No |
| ERP SaaS | Number of maintenance companies and technicians who would pay per seat | No |
| Cabin studio | New-build + modernisation cabin orders | Partly (new installs only) |

A USD 386M-to-1.2B "Saudi elevator market" [SOURCED: S5, S7, S8] is mostly OEM new-equipment revenue (Otis, KONE, Mitsubishi, Schindler, Hitachi hold "around 75%" of KSA market value [SOURCED: S4]). That revenue is not addressable by a parts marketplace. Do not quote these in investor or planning material as Montra's market.

---

## 1. Egypt market structure

### 1.1 Facts found

| Item | Finding | Tag |
|---|---|---|
| New installations per year | 21.60 thousand units (2025) -> 27.83 thousand (2031), CAGR 4.31% (Arizton) | [SOURCED: S1] |
| Conflicting figure | An industry executive quoted by Enterprise says annual installations rose from ~20k a decade ago to ~40k "now" (Oct 2023). Differs ~2x from Arizton 2025; unreconciled | [SOURCED: S3] |
| Installed base | 2031 forecast 498.59 thousand units. No 2025/2026 installed-base figure found anywhere | [SOURCED: S1]; today's value [UNKNOWN] |
| Market value | Credence: USD 797.42M in 2024, 7.20% CAGR (new + service, split not visible). NextMSC page shows "XX" values (unusable) | [SOURCED: S2, S6b] |
| Modernisation | Arizton scope table shows "USD 83 Billion" for 2031: almost certainly a unit error (KSA equivalent is USD 213.95M). Do not use | [SOURCED: S1] |
| Maintenance value/share | Not stated by Arizton | [UNKNOWN] |
| Vendors | Otis, KONE, Schindler, Mitsubishi, Hyundai, Fujitec, TK Elevator | [SOURCED: S1] |
| Local content | "Complete-package" elevators are only 6-8% of installed units; ~70-75% of components of locally assembled lifts are imported; local output mainly sheet metal, some control panels | [SOURCED: S3] |
| Supply shocks | FX shortage + 2022 import restrictions; delivery lead times 2 -> 6 months for one firm; one supplier cites +200% price rise since 2021 | [SOURCED: S3] (single-source quotes, 2023) |
| Largest parts source | China is "the largest supplier of elevator parts" (per sources in S3) | [SOURCED: S3] |
| Skills | Many field technicians lack vocational training, learned "by trial and error" | [SOURCED: S3] |
| Large service contracts exist | TK Elevator serviced 432 elevators for Cairo Metro | [SOURCED: search snippet of S1 results; weak] |
| Counterfeit/price chaos narrative | Repo marketing doc cites Egyptian press on counterfeit parts and +300% price jumps | [REPO] inherits press links; **not re-verified in this pass** (see S48) |

### 1.2 What the structure implies (analysis, not fact)
- High import dependence + FX volatility = price volatility and stock-outs, which is the exact pain Montra's "know the price instantly" pillar targets [REPO: `docs/MARKETING_PILLARS.md`]. The external evidence supports the pain (S3) but is 2023 vintage.
- A large "assembled in Egypt from imported components" base (S3) means a long tail of non-OEM, mixed-brand lifts. That favours a multi-brand, compatibility-agnostic parts channel over OEM portals.
- Technician skill gap supports the technician/services network and the Cabin/BOM tools, but also means low software literacy for ERP adoption (adoption risk, not measured).

### 1.3 Egypt regulation (what was and wasn't found)
| Topic | Finding | Tag |
|---|---|---|
| Design/installation code | An Egyptian Code for the design and installation of electric and hydraulic elevators in buildings exists (referenced in archive.org PDFs; content not opened) | [SOURCED: S40] existence only |
| Operating licence | Giza government service lists "elevator operation certificate approved by the lift company per the Egyptian Code" among required documents for a lift operating licence; services include new-lift licence and renewal | [SOURCED: S39] one local source; may vary by governorate |
| Civil Defence requirements for lifts | Not found | [UNKNOWN] |
| Registration/classification of maintenance companies | Not found | [UNKNOWN] |
| Dedicated "lifts law" in parliament | Searched in Arabic; nothing relevant found | [UNKNOWN] |
| Public procurement | Law 182 of 2018; tenders must be published on the Public Procurement Portal; implementing regs by MoF Decree 692/2019 | [SOURCED: S35] portal URL and registration steps not confirmed |
| E-invoicing | ETA mandatory for VAT-registered businesses; B2B/B2G clearance model; phased from 2020, all VAT-registered by Apr 2023; 5-year retention | [SOURCED: S27, S28] (vendor guides; ETA primary not fetched) |
| VAT | Standard rate 14%; registration mandatory above EGP 500,000 turnover per PwC (another guide mentions EGP 250,000 in the e-invoicing context: conflict, verify) | [SOURCED: S29, S30, S28] |

**Implication for Montra:** supplier onboarding must collect tax registration + ETA e-invoice capability, because Montra's own invoice rules are VAT-inclusive with branded invoices [REPO: memory/invoice rules]. Whether a marketplace intermediary must itself clear invoices through ETA for supplier sales is [UNKNOWN]; ask an Egyptian tax adviser (also listed in `docs/LEGAL_REVIEW.md` scope).

---

## 2. Saudi Arabia market structure

| Item | Finding | Tag |
|---|---|---|
| New installations | 11.99 thousand units (2025) -> 14.93 thousand (2031), CAGR 3.73% (Arizton). Others: 15,795 units 2024 -> 19,985 by 2030 (R&M); 16,427 new installs 2025 (Ken Research); NextMSC "3 thousand units". Spread 3k-16k = vendors disagree on scope | [SOURCED: S4, S5, S6, S7] |
| Installed base | 2031: 254.46k (Arizton); 2030: 194.9k (R&M). Today: [UNKNOWN] | [SOURCED: S4, S6] |
| Value | USD 386M (NextMSC) / 1.208B (Ken) / ~1.23B (Markntel) for 2025: 3x spread | [SOURCED: S5, S7, S8] |
| Concentration | Top five (Otis, KONE, Mitsubishi, Schindler, Hitachi) ~75% of market value | [SOURCED: S4] |
| Local/regional vendors | Toshiba, Orona, Kleemann, Gulf Elevators & Escalators, Alfa Lifts, SEC Elevator | [SOURCED: S4] |
| Modernisation | USD 213.95M by 2031 (Arizton); KONE King Fahd Intl Airport order (30 elevators replaced etc.) | [SOURCED: S4] |
| Maintenance | Listed segment, no value | [UNKNOWN] |
| Technical regulation | SASO has a "Technical Regulation for Elevators Used in Buildings and Installations" (7 Dec 2018) incl. conformity-assessment for lift parts/components; "Electrical Lifts Used in Buildings and Facilities" (v1, amd 1) has Articles 13-14 on periodic maintenance and periodic inspection. **Article text not read**: frequency, inspector and part-certification obligations are [UNKNOWN] | [SOURCED: S37] |
| Civil Defense lift certification | A 2018 Saudi Gazette article said buildings would need Civil-Defense-certified lifts from March 2018; effect unconfirmed | [SOURCED: S38] low confidence |
| Building code | Royal Decree M/43 (2017) law on implementing the Saudi Building Code; (SBC 701 is plumbing, not lifts) | [SOURCED: S37 results] |
| Saudization/Nitaqat | Quotas by sector/size/role; sales roles ~60% where 3+ sales staff, min wage SAR 5,500 (one source); foreign owners counted as Saudi for quota since Apr 2024; non-compliance = fines, visa blocks, **ineligibility for government tenders**. Sources disagree on bands | [SOURCED: S36] |
| VAT | 15% since 1 Jul 2020 | [SOURCED: S31, S32] |
| E-invoicing | ZATCA Phase 2 (FATOORA): B2B clearance before issue, B2C reporting within 24h, UBL 2.1; waves by revenue threshold; Wave 25 deadline 1 Feb 2027 for taxpayers with VAT-able revenue > SAR 187,500 in 2022-2025 | [SOURCED: S25, S26] |
| E-commerce law | 2019 e-commerce law: site must disclose provider name, address, CR number, tax number; MoC says e-stores register via Business Platform (2023 notice); consultancies describe CR + Maroof; foreign sellers targeting KSA consumers are in scope; MISA licence step for foreign-owned firms unconfirmed | [SOURCED: S45] conflicting |
| Public procurement | Etimad launched 2018 (HRSD); annual subscription ~SAR 1,500 (consultancy claim); foreign-supplier route without Saudi CR exists on the portal | [SOURCED: S33, S34] |

**KSA read-across:** a Saudi-installed base of roughly 200-255k units by 2030-31 (S4, S6) is a forecast of a similar order to Egypt's 2031 forecast of ~499k (S1); on those numbers Egypt has ~2x the lifts, KSA has higher ticket sizes. [ESTIMATE: ratio of two vendor forecasts, not a measured fact]. The Saudi market is dominated by OEM service contracts, so a neutral parts/maintenance-marketplace role is less obvious than in Egypt (open question, section 9).

---

## 3. GCC

| Item | Finding | Tag |
|---|---|---|
| GCC installed base | ~327,900 units in 2023 (Ken Research); Arizton 388.5k by 2029; 2023 new installs 8.0k (Arizton) | [SOURCED: S9] different firms, unreconciled |
| GCC value | USD 3.87B by 2032, CAGR 8.90% (Markntel): new-equipment dominated | [SOURCED: S9] |
| UAE | Installed base ~119.9k by 2031 (Arizton) | [SOURCED: S10] |
| Kuwait | 862 new units by 2029 (Arizton) | [SOURCED: S9] low confidence |
| Qatar, Oman, Bahrain | Not found | [UNKNOWN] |
| Dubai/Abu Dhabi regulation | Not researched | [UNKNOWN] |

Note: the GCC installed-base figure (327.9k, 2023) is smaller than Egypt's forecast 2031 base (498.6k) and the vendors' KSA 2031 figure (254k) is a big part of it. These are inconsistent across vendors; treat GCC as "KSA plus a smaller premium tail" for planning.

---

## 4. Bottom-up segment sizing method (no invented totals)

We cannot size the parts/maintenance pools top-down (section 0). Use bottom-up with inputs that Montra can measure itself during the free year. Formulae:

```
Parts pool (per country)  = L_base x P_parts x (1 - OEM_captive) x (1 - offline_locked)
  L_base        installed lifts today                          [UNKNOWN EG/KSA; vendors give 2030-31 forecasts only]
  P_parts       annual non-contract parts spend per lift (EGP/SAR)   [UNKNOWN]
  OEM_captive   share of lifts whose parts flow only through the OEM service contract [UNKNOWN; high in KSA per S4 concentration]
  offline_locked share purchased by trust/relationship that never moves online [UNKNOWN]

Serviceable-by-Montra (SAM) = Pool x share bought by independent maintenance companies and building owners in launch geography
Obtainable (SOM, year 1) = active buyers x orders/yr x avg basket x Montra take
  take: 0% in year 1 by owner decision (supply side pays later)  [REPO: MASTER_PLAN §2]

Maintenance (ERP) pool = N_firms x avg technicians x seat price   (N_firms [UNKNOWN]; bottom-up census from directories below)
```

**Inputs and how to obtain them (cheapest first)**

| Input | Method | Cost/time |
|---|---|---|
| N independent maintenance/installation firms (EG) | egylifts directory is self-described as 175 companies (repo spec) and its site advertises a separate services subdomain; cross-check Yellow Pages Egypt "elevator" listings (S18), Facebook groups; scrape + dedupe | 1 week, ~0 cost |
| Technicians per firm | 20 discovery calls to firms (Pilot cohort) | 2 weeks |
| P_parts | Collect 30 firms' last-12-month parts invoices (anonymised) in exchange for ERP/BOM free setup | 4-6 weeks |
| Offline share | Ask in discovery calls "where did you buy the last 5 parts: WhatsApp, shop, OEM, online?" | included |
| Montra-observed demand | `/market` RFQ counts, `/dashboard/growth` funnel (contact -> request -> offer -> deal) [REPO: MASTER_PLAN "الكونسيرج بند ٥"] | free, live |
| Search demand | Search Console page `/seo` in admin [REPO] plus Ahrefs keyword volumes (not run here) | free |

**Illustrative arithmetic only (placeholder inputs, not forecasts):** if a firm services 100 lifts and spends X on parts per lift-year, the firm's annual parts spend is 100 X. A directory of N firms at that size gives 100 N X as the pool, before captive/offline haircuts. Every input is [UNKNOWN] today; no total is claimed.

---

## 5. Competitor landscape

### 5.1 Direct: Arabic elevator-parts marketplaces / e-shops

| # | Name | Type | Country | Offer | Pricing | Strengths | Weaknesses | Threat | Source |
|---|---|---|---|---|---|---|---|---|---|
| D1 | **EgyLifts (مصاعد مصر)** egylifts.com | Parts e-shop + RFQ + service-company directory + academy + jobs | EG | Home page shows 4 top categories (machines/accessories 295, services 47, cabins 99, electrical 503 products; claims "+5000 products", "+55 categories", "+100 brands", "+11000 customers"); RFQ form "طلب مقايسة مبدئية لتركيب مصعد" returns company offers; cart/checkout; EGP/USD toggle; seller sign-up free; separate services directory (services.egylifts.com) | EGP prices shown (e.g. EGP 14,000); payment methods not stated on home page | Brand ownership of the niche; breadth; academy/jobs/news = content flywheel; self-reports 11k customers (unverified) | Visible category counts sum to ~944 vs claim of 5,000+ (self-reported claims unverified); repo spec records thin product pages, no calculator | **High** (only like-for-like Egyptian rival found) | S11, S12; repo `docs/superpowers/specs/2026-09-29-growth-p1-design.md` |
| D2 | HiLift Egypt / Misr Elevator (misrelevator.com) / Golden Eagle blog | Parts shops + SEO content | EG | Listed in repo marketing doc as "shop + phone + blog" competitors; price-range articles | Articles with ranges | Local relationships | Fetch of the HiLift URL returned 404 on 2026-12-13; not re-verified | Low-Med | [REPO] only; S47 (unverified) |
| D3 | Yellow Pages Egypt "elevator spare part" | Directory | EG | A handful of listings (e.g., one in Nasr City) | none | Generic search presence | Sparse | Low | S18 |
| D4 | OpenSooq / Haraj classifieds | Classified | KSA/EG | Individual listings; KSA company listing offers annual maintenance from SAR 1,499; Mecca listing for new/used lifts and parts | per listing | Zero friction, where sellers already are | No escrow/verification, no catalogue | Med as habit, low as product | S16, S17 |
| D5 | Space Journey Elevators | Parts supplier | KSA | Named as the closest model to a spare-parts supplier in an unverified third-party competitor PDF | [UNKNOWN] | - | Source weak (nokba-proposal PDF) | Unknown | S20 (low confidence) |
| D6 | Dedicated KSA Arabic parts e-shop | - | KSA | Searched Arabic; no dedicated online lift-parts store found | - | - | - | - | S16-S17 results; **not found** |

### 5.2 Indirect

| # | Name | Type | Country | Offer | Pricing | Strengths | Weaknesses | Threat | Source |
|---|---|---|---|---|---|---|---|---|---|
| I1 | KONE Parts (parts.kone.com) | OEM multi-brand webshop | Global | 24/7 shop, 300,000+ multi-brand parts incl. Otis, Schindler, Thyssen, Orona; limited to **Certified Maintenance Companies**; coverage of EG/KSA not shown | Login-gated | Authentic, huge range | Gated to certified firms; country availability unconfirmed | Med (for KSA big accounts); Low for independents | S13 (+ search summary) |
| I2 | Otis / Schindler / TK Elevator / Mitsubishi | OEM parts inside service contracts | Global | Otis promotes "Certified OEM parts" within service; no open Otis or Schindler eShop for third parties found | n/a | Captive base; 75% KSA value | Closed to independents | Structural (captive demand) | S4; search summary |
| I3 | Raloe "Multilifts" | Multi-brand compatible parts store | EU | 26,000 references, 24h delivery, fits Schindler/Otis/KONE/Orona/TKE | public | Proof of the model; could ship to MENA | Not Arabic/MENA-focused | Low-Med | S14 |
| I4 | Wittur web shop; J&L Elevator Components shop | Component maker/distributor e-shops | US | Online parts catalogues | public | Brand | Not MENA | Low | S15 |
| I5 | Tradewheel, Globy, Alibaba-type | Global B2B directories | CN/Global | Supplier listings incl. "elevator spare parts for Egypt" | quote | Cheapest source | Trust, shipping, customs, no warranty | Med as sourcing alternative; Alibaba itself **not researched** | S19; Alibaba [UNKNOWN] |
| I6 | Sary (KSA), MaxAB-Wasoko (EG), Fatura | Grocery/FMCG B2B marketplaces | KSA / EG | Sary acquired Mowarrid (EG) 2022; MaxAB-Wasoko merged Aug 2024, then bought Fatura (626 wholesalers, 16 cities) | n/a | Logistics + merchant fintech know-how | Food/FMCG, not parts; **no elevator/MRO coverage found** | Low | S46 |
| I7 | Tradeling | MENA B2B marketplace | UAE | No result in my searches | - | - | - | [UNKNOWN] | not found |
| I8 | Facebook / WhatsApp groups, local part shops (Cairo downtown etc.) | Informal | EG | Where the real trade happens | negotiated | Habit, credit, relationships | No warranty, no price transparency | **High as incumbent behaviour** | [REPO: MARKETING_PILLARS]; no independent source found |

### 5.3 Field-service / maintenance SaaS (for Montra ERP)

| # | Name | Type | Offer | Pricing | Weakness vs Montra ERP | Source |
|---|---|---|---|---|---|---|
| E1 | **MaintainPro** | Maintenance mgmt (assets, work orders, technician app) | Studied in depth in `montra-erp/docs/research/competitor-maintainpro.md` (reuse; not redone). Includes offline technician app, GPS, SLA escalation, spare-part stores | Not recorded in that file | General CMMS, Arabic market fit unverified | [REPO] |
| E2 | ServiceTitan | US FSM | quote-based; third-party reports ~USD 89-119/tech/month (unverified) | Quote | US trades, price, no Arabic | S22 |
| E3 | Method:Field Services | FSM on QuickBooks | from USD 15 per field technician/month | public | Not Arabic/RTL, no ETA/ZATCA | S21, S22 |
| E4 | Joblogic | FSM (UK) | from USD 50 per user/month | public | Not MENA | S23 |
| E5 | Fieldcode | Elevator-specific FSM (EU) | from EUR 25 per user | public | EU focus | S24 |
| E6 | ElevatorPlus, Shifton, ManageMart, UpKeep, Limble | Elevator or generic CMMS | various (ManageMart USD 9.99-14.99 per unit; Shifton free up to 2) | public | Generic | S21 results |
| E7 | Odoo Field Service, local ERPs | ERP modules | pricing not found | - | - | [UNKNOWN] |

**ERP price anchors for Montra (facts):** USD 9.99-15 per tech or unit/month at the low end, USD 25-119 per user/tech/month for dedicated field-service SaaS (S21-S24; vendor pages, may be introductory). Egyptian willingness-to-pay is [UNKNOWN] and must be tested.

### 5.4 Procurement / tender platforms

| Name | Country | What | Relevance | Source |
|---|---|---|---|---|
| Etimad | KSA | Government tenders & procurement portal (2018, HRSD); private-sector supplier subscription ~SAR 1,500/yr; foreign-supplier route | Montra's Tenders section is private/project tenders; Etimad is an **input** (lead source) and a compliance gate, not a competitor | S33, S34 |
| Egypt Public Procurement Portal (Law 182/2018) | EG | All tenders published online; registration needs Egyptian business credentials | Same: lead source for public elevator tenders | S35 |
| Private tender/RFQ in construction (Buildbook etc.) | - | Not researched | [UNKNOWN] | - |

---

## 6. Market gaps (where Montra can win) vs evidence

| Gap | Evidence | Tag |
|---|---|---|
| No Arabic, multi-brand, transparent-price parts marketplace outside egylifts in KSA; none found | Searches returned classifieds only | [SOURCED: S16, S17] absence-of-evidence |
| OEM webshops are gated to certified firms | KONE shop CMC-only | [SOURCED: S13] |
| Independent technicians lack training and tools | EnterpriseAM | [SOURCED: S3] |
| Price volatility, supply gaps from imports | EnterpriseAM | [SOURCED: S3] |
| Egylifts weaknesses: thin pages, no calculator, RFQ unspecific | Repo audit of competitor | [REPO] |
| ERP: no Arabic/RTL, Egypt-compliant (ETA) FSM aimed at lifts found | Competitor list above is all EN/EU/US | [SOURCED: S21-S24] absence-of-evidence |
| Cabin design with factory pricing | No competitor found | [UNKNOWN] not searched |

---

## 7. Barriers to entry

| Barrier | Egypt | KSA | Notes |
|---|---|---|---|
| Trust/authenticity | High (counterfeit narrative; unverified press in repo) | High (SASO conformity for parts) | Supplier verification + provenance for safety parts |
| Incumbent habit (WhatsApp, local shops) | High | Med | Must beat WhatsApp on speed, not features |
| Two-sided liquidity | Need supply before demand | same | Supply side pays later; seed supply first (see GTM) |
| Regulation | Light/unclear (Civil Defense, company registry [UNKNOWN]) | Medium-High: SASO, Nitaqat for sales staff, e-commerce law, CR/MISA | |
| Tax/e-invoicing | ETA B2B clearance | ZATCA Phase 2 | Marketplace-as-merchant vs agent decision drives obligations [UNKNOWN] |
| Payments | Gateways removed (Paymob/Fawry config removed, PR #99 [REPO]); bank transfer + wallets only | mada/STC Pay/Apple Pay expected | |
| Capital intensity | Low (marketplace, no stock) | Medium (local entity, hires) | |
| OEM captivity | Low | High | S4 |

---

## 8. Localisation requirements

| Dimension | Egypt | Saudi Arabia | GCC (other) | Product status [REPO] |
|---|---|---|---|---|
| Currency | EGP | SAR | AED, QAR, KWD, OMR, BHD | `'EGP'` and `formatEGP` still hard-coded in code; must be removed before any other country opens (MASTER_PLAN §3, §4 phase 5). Country config model (currency, VAT, payment methods, mobile pattern) exists in schema but only EG is live (`docs/GEOGRAPHY.md`) |
| VAT | 14% [S29, S30] | 15% [S31, S32] | UAE/Bahrain/Oman exist (not researched); Qatar/Kuwait none [UNKNOWN] | `Country.vatRate` field exists |
| E-invoicing | ETA clearance [S27] | ZATCA FATOORA Phase 2: clearance (B2B), report within 24h (B2C), UBL 2.1, QR, crypto stamp, waves by revenue [S25, S26] | UAE e-invoicing not researched | Invoice engine produces branded VAT-inclusive PDF (Puppeteer); no ETA/ZATCA integration found in my reading; verify in the technical audit |
| Arabic | Egyptian colloquial for sales, fuseha for UI; Egyptian terms (مقايسة, كابينة, ونش) | Gulf/Najdi terms; "عرض سعر" and "مقاول" common; part names may differ | varies | UI is fuseha + English per owner [MASTER_PLAN §5]; terminology glossary planned (`UX_GLOSSARY.md`) |
| Payments | Bank transfer, wallets, **InstaPay**: >16M users and >1.1bn transactions by Jun 2025 (CBE); >EGP 7tn through Sep 2026; 0.1% fee since Apr 2025 [S41]; Fawry not verified | **mada** drives e-commerce (SAR 29.86bn in one month of 2025); e-payments 85% of retail payments in 2025 [S42, S43]; wallets ~40% of e-com per Worldpay-via-Antom vendor estimate [S44]; STC Pay share [UNKNOWN] | - | Wallet + bank transfer + deposits; `PaymentProvider` interface ready, no gateway chosen |
| Phone/WhatsApp | +20 mobile | +966 mobile | - | Mobile pattern per country in `geo_countries` |
| Government procurement | Law 182/2018 [S35] | Etimad [S33] | - | - |
| Entity | Egyptian entity (Makhloof Studio) | Local CR, possibly MISA licence for foreign-owned [S45, unconfirmed], Nitaqat | - | - |

---

## 9. Open strategic questions revealed by the research
1. **KSA OEM captivity:** with top five at ~75% of value and OEM-gated webshops (S4, S13), is there a neutral independent-parts market large enough? Test with 15 Saudi independent firms before committing.
2. **Alibaba/Chinese direct sourcing** is the real price anchor for imported parts [S3]; Montra's supplier prices must be compared with it. Not researched.
3. **egylifts' self-reported "+11000 customers"** (S11) is unverified; treat as marketing. Measure its real traffic (Ahrefs Site Explorer, not run here) before sizing share.

---

## 10. What we could not verify (searched, not found or not confirmed)
- Egypt installed base today; Egypt maintenance-contract market size/share; KSA same; parts-aftermarket size anywhere.
- Egypt Civil Defence lift requirements; registration/classification rules for maintenance companies in Egypt; any pending lifts law.
- Contents of the Egyptian lift code (existence only) and the SASO lift regulation articles (inspection frequency, part certification).
- ETA primary source for e-invoicing scope/threshold (EGP 250k vs 500k conflict); whether a marketplace must clear invoices for supplier sales (EG or KSA).
- Official Egypt e-tenders portal URL and registration steps.
- KSA e-commerce licensing for a foreign-owned seller (MISA/CR/Maroof vs Business Platform): consultancy sources conflict.
- STC Pay share of e-commerce; Fawry current status.
- Tradeling, Alibaba-specific offers for elevator parts; Odoo field-service pricing; local Egyptian FSM/ERP vendors for lifts.
- Qatar, Oman, Bahrain, Kuwait installed bases; Dubai/Abu Dhabi lift regulation.
- Egylifts' real traffic, revenue, ownership; HiLift/Misr Elevator current sites (HiLift article returned 404).
- Counterfeit-parts statistics (press links inherited from repo, not re-checked).
- Verification depth: several figures come from vendor landing-page snippets and search-engine summaries, not the full paid reports. Treat as indicative.

---

## 11. Source register (all accessed 2026-12-13)

| ID | URL |
|---|---|
| S1 | https://www.arizton.com/market-reports/egypt-elevator-and-escalator-market |
| S2 | https://www.credenceresearch.com/report/egypt-elevators-and-escalators-market |
| S3 | https://enterpriseam.com/egypt/inside_industry/amid-rising-demand-what-are-the-challenges-facing-the-elevator-industry-in-egypt/ |
| S4 | https://www.arizton.com/market-reports/saudi-arabia-elevator-and-escalator-market |
| S5 | https://www.kenresearch.com/industry-reports/saudi-arabia-elevator-and-escalator-market.md |
| S6 | https://www.researchandmarkets.com/reports/6075798/saudi-arabia-elevator-escalator-market-size-and |
| S6b | https://www.nextmsc.com/compass/egypt/elevator-market |
| S7 | https://www.nextmsc.com/report/saudi-arabia-elevator-market-cm4090 |
| S8 | https://www.marknteladvisors.com/research-library/saudi-arabia-elevator-escalator-market.html |
| S9 | https://www.kenresearch.com/industry-reports/middle-east-elevator-and-escalator-market.md ; https://prnewswire.com/news-releases/gcc-emerges-as-leader-in-elevators--escalators-market-with-projected-32-7-thousand-new-installations-by-2029-kuwait-to-witness-surge-to-862-units---arizton-302082850.html ; https://www.marknteladvisors.com/press-release/gcc-elevator-and-escalator-market-share |
| S10 | https://www.webull.com/news/15231684697859072 |
| S11 | https://egylifts.com |
| S12 | https://www.cbinsights.com/compare/egylifts-vs-wurtec |
| S13 | https://parts.kone.com/Home/DynamicContent?key=whyus |
| S14 | https://www.raloe.com/en/multilifts-by-raloe-the-multi-brand-spare-parts-store-with-26-000-references-and-24-hour-delivery/ |
| S15 | https://elevatorworld.com/news/daily-news/wittur-usa-launches-web-shop |
| S16 | https://sa.opensooq.com/en/search/280696219 |
| S17 | https://haraj.com.sa/11158274186 |
| S18 | https://yellowpages.com.eg/ar/keyword/elevator-spare-part |
| S19 | https://www.tradewheel.com/p/elevator-spare-parts-for-egypt-260645/ |
| S20 | https://nokba-proposal.pages.dev/public/AL%20Nokba%20Direct%20Competitors%20Analysis.pdf (weak) |
| S21 | https://safetyculture.com/apps/elevator-service-software |
| S22 | https://www.method.me/blog/best-elevator-software-service/ |
| S23 | https://www.joblogic.com/us/elevator-service-software |
| S24 | https://fieldcode.com/en/industries/elevator-escalator |
| S25 | https://zatca.gov.sa/en/MediaCenter/News/Pages/Wave25-E-invoicing.aspx |
| S26 | https://kpmg.com/us/en/taxnewsflash/news/2026/07/saudi-arabia-e-invoicing-mandatory-for-taxpayers-with-revenue-above-sar-187500.html |
| S27 | https://www.avalara.com/vatlive/en/country-guides/africa-and-middle-east/egypt-vat/egyptian-e-invoicing.html |
| S28 | https://www.basware.com/en/compliance-map/egypt ; https://www.cygnet.one/eg/products/e-invoicing/ |
| S29 | https://taxsummaries.pwc.com/egypt/corporate/other-taxes |
| S30 | https://trykintsugi.com/sales-tax-guides/middle-east/egypt |
| S31 | https://zatca.gov.sa/en/HelpCenter/guidelines/Documents/Guideline-on-Imports-and-Exports-under-VAT-Provision.pdf |
| S32 | https://taxsummaries.pwc.com/saudi-arabia/corporate/other-taxes |
| S33 | https://analytix.sa/etimad-registration-government-tenders-saudi-arabia/ ; https://motaded.com.sa/services/vendor-registration-services-saudi-arabia |
| S34 | https://www.hrsd.gov.sa/en/ministry/about-ministry/competitions-and-purchases |
| S35 | https://eg.andersen.com/translation-of-law-182-of-2018/ ; https://www.trade.gov/country-commercial-guides/egypt-selling-public-sector ; https://openopps.com/blog/how-to-win-government-contracts-and-tenders-in-egypt |
| S36 | https://www.middleeastbriefing.com/news/saudi-arabias-nitaqat-2026-update-latest-quotas-by-sector-and-what-foreign-employers-need-to-comply-now/ ; https://kpmg.com/xx/en/our-insights/gms-flash-alert/2026/flash-alert-2026-188.html |
| S37 | https://saso.gov.sa/en/Laws-And-Regulations/Technical_regulations/Pages/regulation17.aspx ; https://saso.gov.sa/en/Laws-And-Regulations/Technical_regulations/Documents/TR%20-%20Electrical%20Lifts%20Used%20in%20Buildings%20and%20Facilities%20-%20Version%201%20%20Amendment%201.pdf ; https://saso.gov.sa/en/mediacenter/news/Pages/saso_news_861.aspx ; https://momah.gov.sa/sites/default/files/2022-02/Law%20on%20Implementation%20of%20the%20Saudi%20Building%20Code.pdf |
| S38 | https://www.saudigazette.com.sa/article/525944 |
| S39 | https://www.youm7.com/6364068 |
| S40 | https://archive.org/download/kahrba/Elevators.pdf |
| S41 | https://english.ahram.org.eg/News/581997.aspx ; https://www.zawya.com/en/business/banking-and-insurance/central-bank-of-egypts-digital-transformation-push-lifts-financial-inclusion-to-763-in-june-2025-o9ytdkh8 ; https://www.zawya.com/en/economy/north-africa/egypt-instapay-turns-profitable-a-year-after-transfer-fee-rollout-rt18pyrt |
| S42 | https://www.sama.gov.sa/en-us/mediacenter/news/pages/news-1139.aspx |
| S43 | https://www.arabnews.pk/node/2616539 |
| S44 | https://www.antom.com/markets/saudi-arabia |
| S45 | https://mc.gov.sa/en/mediacenter/News/Pages/29-03-23-02.aspx ; https://misa.gov.sa/app/uploads/2025/07/E-Commerce-Law.pdf ; https://noblecoreksa.com/ecommerce-license-maroof-saudi/ |
| S46 | https://techcabal.com/?p=158548 ; https://www.wamda.com/en/2022/03/saudi-arabia-sary-acquires-egypt-mowarrid |
| S47 | https://hilift-egypt.com/articles_desc/86/ (404 on fetch 2026-12-13) |
| S48 | Repo `docs/MARKETING_PILLARS.md` appendix links (youm7, almasryalyoum, masrawy, WTR, mobilityforesights): inherited, not re-opened |

Repo internal references used: `docs/MASTER_PLAN.md`, `docs/MARKETING_PILLARS.md`, `docs/GEOGRAPHY.md`, `docs/PILOT.md`, `docs/REFERRAL.md`, `docs/SEO_ACTION_ITEMS.md`, `docs/superpowers/specs/2026-09-29-growth-p1-design.md`, `catalog-data/README.md`, `/Users/mahmoodmakhloof/Projects/montra-erp/docs/research/competitor-maintainpro.md`, `/Users/mahmoodmakhloof/Projects/montra-erp/docs/PLAN.md`.

**Catalogue provenance warning [REPO]:** `catalog-data/README.md` records that the catalogue and 1,282 images were scraped from egylifts.com on 2026-07-21; `docs/SEO_ACTION_ITEMS.md` line 131 already flags image licensing as an open question. A competitor with 1,000+ visible SKUs that Montra copied is also a legal and reputational risk if egylifts notices; resolve licensing before any public egylifts comparison or KSA expansion.
