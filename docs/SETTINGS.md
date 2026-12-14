# Settings — one registry for every business decision

Owner rule: every business decision (rates, durations, limits, fees, profit
switches) lives in **admin settings**, never as a constant in a service. The
single source is `backend/src/settings/settings-registry.ts` (`SETTINGS_REGISTRY`).
Technical constants (timeouts, batch sizes, page sizes, cache TTLs, upload byte
caps, crypto lengths) stay in code.

## How it works

| Piece | File | Role |
|---|---|---|
| Registry | `backend/src/settings/settings-registry.ts` | Every key: `key`, `store` (`company`/`system` table), `type` (`text textarea email url phone image number boolean select json`), `domain` (one of 10), Arabic `label`/`description` (MSA), `labelEn`/`descriptionEn`, `defaultValue`, `min`/`max`, `options` (select), `profitSwitch` (+ `profitOffValue`), `adminHref` (structured value with its own editor → read-only on the unified screen), `envFallback` (legacy env var still honoured), `validate`. |
| Facade | `backend/src/settings/settings-facade.service.ts` | `GET/PATCH /admin/settings/all` (returns `tabs`, `domains`, `definitions`, `values`), `getValues(keys)`, public `GET /public/site-config` (`isPublic` keys only). Rejects unknown keys, invalid values and writes to `adminHref` keys. |
| Readers | `backend/src/settings/settings-reader.ts` | `readRegistryNumber(prisma, key)` / `readRegistryNumbers(prisma, keys)`: stored value (valid and inside min/max) → `envFallback` → registry default; never throws (DB error → default). `registryNumberDefault(key)` for sync defaults. |
| Admin | `frontend-admin/app/dashboard/settings` tab **«كل الإعدادات»** (default tab, `?tab=all`), `components/settings/UnifiedSettings.tsx`, `lib/settings/registry-view.ts` | One screen grouped by the 10 domains, search (Arabic letter-folding + English + key), domain filter, "profit switches only" filter, label/description/key/default/current value per row, client-side validation mirroring the backend, «استعادة الافتراضي», profit switches badged «مفتاح ربح — متوقف/مفعّل» with an on-count in the toolbar. The other tabs stay as specialised editors (pricing bands, deposits, shipping classes, calculator rate card, bank account); `adminHref` rows link to them. The raw "system settings" editors hide registry keys (`managedByRegistry` flag from `GET /admin/settings`) so a stale copy can never be saved over them. |
| Specs | `settings-registry.spec.ts`, `settings-reader.spec.ts`, `settings-facade.service.spec.ts`, `frontend-admin/lib/settings/__tests__/registry-view.test.ts` | Completeness (ar/en label + description, domain, default passes its own validation and bounds, select defaults among options, business numbers have defaults, profit switches default OFF, no duplicate keys) and parity with the code defaults they replaced. |

### Adding a key

1. Append one entry to `SETTINGS_REGISTRY` with **all** fields above (the spec fails otherwise). Use `domain`, not `tab`, for new keys; old-shape entries (`tab` only) still compile and map to a domain via `TAB_DOMAIN`.
2. Default = the behaviour you are replacing (identical value).
3. Read it with `readRegistryNumber(s)` (numbers) or `SettingsFacadeService.getValues` (anything). Never hard-code a second fallback.
4. If turning it on makes Montra charge someone, set `profitSwitch: true` and ship it OFF.

### Domains

`platform`, `identity`, `catalog`, `store`, `markets`, `services`, `cabin`, `projects`, `money`, `communication` (display order = `SETTING_DOMAINS`).

## Inventory of settings sources (2026-12-02)

| Source | What | Status |
|---|---|---|
| `settings-registry.ts` (`company_settings` + `system_settings`) | Contact, company, services fees, pro discount, tenders, used market, analytics | Registry (unchanged storage). |
| `common/platform-settings.util.ts` `POLICY_KEYS`/`POLICY_DEFAULTS` | Credit limit, cabin chain/weights/deposit/commission/timeout, return window, deposit rules & hold, listing staleness, reliability, customer failure thresholds, wallet penalty, bank details | **Registered** (same keys, same defaults; spec asserts parity). Code still reads via `getNumericSetting(s)` with `POLICY_DEFAULTS`. |
| Pricing tab (`admin.service` `get/updatePricingSettings`, `pricing-engine`) | `commission_bands`, `commission_rate`, `commission_max_cap_egp`, `minimum_margin_rate`, loyalty_* | **Registered**; bands read-only (edited on the pricing tab). Loyalty defaults live in `loyalty.service.ts` `LOYALTY_DEFAULTS` (same values). |
| `open-market/market-phase.ts` + `market-settings.ts` | `market.phase` (profit switch), `market.freeOffersPerMonth`, `market.subscriptionPrices`, `market.rescueHours`, the response-speed timings and `market.widen*` (see OPEN_MARKET.md) | **Registered**; prices read-only (market settings page). Read through a 30 s cache, so a change made on the unified screen applies within 30 s. |
| `providers/provider-policy.ts` + `providers.common.ts` | `providers.*` phase (profit switch), quota, subscription prices, booking/contract commissions, contract billing (profit switch), job TTL | **Registered**; prices read-only (providers settings page). 30 s cache as above. |
| `supplier-selection/`, `sub-orders.service.ts`, `score-recalc-cron.service.ts` | Assignment mode (`order_assignment_mode`), `listing_stale_days`, `reliability_min_score` | **Registered**. Phase 2B (docs/SUPPLIER_SELECTION.md): one supplier selection, no weights — `assignment_strategy`, `assignment_*_weight`, `availability_*_weight`, `assignment_prefer_priced_supplier` are no longer registered (stored rows are left untouched, nothing reads them). |
| `shipping/*` | Legacy formula rates, class rates, estimate warning % | **Registered**; class rates read-only (shipping tab). |
| `wallet.service.ts`, `orders/order-wallet.ts` | `wallet_manual_entry_max`, `wallet_checkout_enabled` | **Registered**. |
| `cabin/cabin-commerce.ts` | `cabin_delivery_dispute_days` (3), `cabin_design_reminder_hours` (48) | **Registered**. |
| `calculator/elevator-rates.ts` | `elevator_calculator_rates` | **Registered** read-only (calculator tab). |
| Env vars `SERVICE_JOBS_PER_DAY`, `SERVICE_JOBS_PER_DAY_PRO`, `SERVICE_OFFERS_PER_DAY` | Business caps set by env | **Moved** to `services.*` keys with `envFallback` (env still honoured when nothing is stored). |
| `geo` `Country` rows (docs/GEOGRAPHY.md) | Per-country currency, VAT, phone rules, payment methods | Per-row data, edited on the country page — intentionally not registry keys. |
| `WhatsAppConfig` model | Meta Cloud credentials/templates | Technical config, not business — out of scope. |
| `CompanySetting` raw endpoint `POST /company-settings/batch`, `PATCH /admin/settings` | Raw key/value writes (no registry validation) | Still used by older screens (bank card, pricing). Follow-up: validate registry keys there too. |

### Hard-coded constants moved into the registry (behaviour unchanged)

| Was | Now | Default |
|---|---|---|
| `service-jobs.service.ts` env `SERVICE_JOBS_PER_DAY` / `_PRO` / `SERVICE_OFFERS_PER_DAY` | `services.jobsPerDay` / `services.jobsPerDayPro` / `services.offersPerDay` | 5 / 15 / 60 |
| `service-contracts.service.ts` `PROPOSALS_PER_DAY` | `services.contractProposalsPerDay` | 20 |
| `providers.service.ts` `PROFILE_CONTACTS_PER_DAY` | `services.profileContactsPerDay` | 20 |
| `tenders.service.ts` `CREATE_PER_DAY` | `tenders.createPerDay` | 10 |
| `market-reports/reports.util.ts` `MAX_REPORTS_PER_DAY` (open market, services, used market) | `moderation.reportsPerDay` | 20 |
| `returns-escalation-cron.service.ts` `RETURN_ESCALATION_DAYS` | `returns.escalationDays` | 3 |
| `price-guard.service.ts` `PRICE_REVIEW/WARN_DEVIATION_PCT`, `OWN_PRICE_REVIEW_CHANGE_PCT` | `listings.priceReviewDeviationPct` / `priceWarnDeviationPct` / `ownPriceReviewChangePct` | 50 / 25 / 60 |

### Business constants still in code (next candidates)

Pure policy modules take these as module constants; moving them means passing settings into the pure functions (and their specs). Listed so nothing is forgotten:

- **markets** — `open-market/open-market.util.ts`: request TTL 3 d, offer default TTL 24 h / max 7 d, WhatsApp fallback 20 min, trader reminder 3 h, customer WhatsApp batch 30 min, stale request 2 h, review request delay 3 d, max images 6, max price options 5; `market-deals.ts`: deal ask delay 24 h, max asks 2; `market-lines.ts`: 30 lines / 3 images / 10 categories; `market-files.ts`: 5 request files, 40 files & 150 MB per day; `market-match.ts`: price hint min points 5, tolerance 15 %; `open-market.service.ts`: extend-expired window 7 d. `used-market/used-policy.ts`: renew window 7 d, expiry warning 3 d, images 1–10, documents 3; `used-market.scheduler.ts`: rating reminder 3 d (max age 30 d).
- **services** — `deal-policy.ts`: re-ask 3 d, max asks 3, max age 30 d; `maintenance-schedule.ts`: invoice lead 7 d, renewal reminder 14 d; `service-jobs.service.ts`: offer notice gap 10 min; `provider-policy.ts`: rating prior 3.5 × 3; `providers.service.ts`: stats window 90 d; DTO caps (job images 6, portfolio 12).
- **projects** — `tender-policy.ts`: 20 services per tender, 15 files × 15 MB, 300 MB/day, stale closed 30 d; `tenders.scheduler.ts`: rating reminder 3 d; `bom-estimate.ts`: estimate spread 10 %; `elevator-rates.ts`: default spread 10 %.
- **cabin** — `cabin-assignment.service.ts`: rejection penalty 5, cancellation penalty 10.
- **store** — `supplier-listings.service.ts`: low stock 5; `review-request.util.ts`: review ask after 48 h, lookback 14 d, public rating min count 3; `cart-share.util.ts`: share TTL 7 d, 20 lines; `pricing-engine.service.ts`: outlier multiple 10; order DTO caps (100 lines, qty 10 000).
- **money** — `money.util.ts` `VAT_PERCENTAGE` 14 (Egypt; per-country VAT now lives on `Country`), wallet top-up max 1 000 000 (DTO), `MAX_ORDER_DEPOSIT_PERCENT` 0.99 (an invariant, keep in code).
- **communication** — `whatsapp/scheduling.ts`: AI replies 20/h, proactive TTL 24 h, coalesce 3 min; `whatsapp-order-notifier.service.ts`: order notice lookback 48 h.
- **identity** — OTP (6 digits, 5 min, 5 attempts, resend 60 s, 5/h), phone proof 30 min, link code 15 min: security parameters — keep in code unless the owner wants them editable. Login lockout / rate limits are env (`LOGIN_LOCKOUT_*`, `*_RATE_LIMIT*`): security/ops, not business.

### Findings

- `supplier_accept_timeout_minutes` had two code defaults (30 in auto-assignment, 60 on reassignment); both consumers were retired in the phase-1 archive, so the key is no longer registered. Phase 2B confirmed it: store sub-orders have no accept step (forced assignment; the accept/reject routes were removed), so nothing creates a PENDING assignment with a deadline — the last 30-minute constant (`calculateTimeout`) had no caller and was deleted with the dead strategies. Re-register the key only together with a real accept step (docs/SUPPLIER_SELECTION.md §5).
- Quiet hours were split (open market 22–08 vs WhatsApp 23–08); now ONE window: `notifications.quietStartHour` (22) / `notifications.quietEndHour` (8), domain communication, read by `common/quiet-hours.ts` (`getQuietWindow`, 30 s cache; wraps midnight; start == end disables) in each recipient country's time zone — market, services, tenders, cabin reminders and the WhatsApp outbox. WhatsApp moved from 23 to 22 (the stricter window).
- Registered legacy keys keep snake_case names (stored rows exist); new keys use `area.camelCase`.
- `loyalty_enabled` and `order_deposit_enabled` are typed `number` 0/1 (their readers parse floats); switching them to `boolean` is safe only after checking every reader.

## Key reference (snapshot of the registry; the registry file is authoritative)

### Platform — المنصة (`platform`, 28)

| Key | Type | Default | Bounds | Notes |
|---|---|---|---|---|
| `contact.phonePrimary` | phone | — |  | Sales phone. public; company store |
| `contact.phoneSecondary` | phone | — |  | Secondary phone. public; company store |
| `contact.whatsapp` | phone | — |  | WhatsApp number. public; company store |
| `contact.email` | email | — |  | Email. public; company store |
| `contact.supportEmail` | email | — |  | Support email. public; company store |
| `contact.address` | textarea | — |  | Address (Arabic). public; company store |
| `contact.addressEn` | textarea | — |  | Address (English). public; company store |
| `contact.businessHours` | text | — |  | Business hours. public; company store |
| `contact.mapsUrl` | url | — |  | Google Maps link. public; company store |
| `contact.latitude` | number | — | -90–90 | Latitude. public; company store |
| `contact.longitude` | number | — | -180–180 | Longitude. public; company store |
| `social.facebook` | url | — |  | Facebook. public; company store |
| `social.tiktok` | url | — |  | TikTok. public; company store |
| `social.instagram` | url | — |  | Instagram. public; company store |
| `social.youtube` | url | — |  | YouTube. public; company store |
| `social.linkedin` | url | — |  | LinkedIn. public; company store |
| `social.x` | url | — |  | X (Twitter). public; company store |
| `company.name` | text | — |  | Company name. public; company store |
| `company.tagline` | text | — |  | Tagline. public; company store |
| `company.logo` | image | — |  | Company logo. public; company store |
| `company.website` | url | — |  | Website. public; company store |
| `site.title` | text | — |  | Site title. public; company store |
| `site.description` | textarea | — |  | Site description. public; company store |
| `company.commercialRegistry` | text | — |  | Commercial registry number. company store |
| `company.taxId` | text | — |  | Tax ID. company store |
| `moderation.reportsPerDay` | number | `20` | 1–1000 | Reports per user per day |
| `analytics.enabled` | boolean | `1` |  | Record usage events |
| `analytics.retentionDays` | number | `395` | 30–1825 | Event retention (days) |

### Identity & accounts — الهوية والحسابات (`identity`, 3)

| Key | Type | Default | Bounds | Notes |
|---|---|---|---|---|
| `customer_failed_warning_threshold` | number | `2` | 0–100 | Customer warning threshold (failed deliveries) |
| `customer_failed_block_threshold` | number | `3` | 0–100 | Customer block threshold (failed deliveries) |
| `partners.autoApproveSuppliers` | boolean | `1` | — | Phone-verified SUPPLIER applications open an UNVERIFIED trader account at once; factories stay manual |

### Catalog — الكتالوج (`catalog`, 0)

_No keys yet._

### Store — المتجر (`store`, 32)

| Key | Type | Default | Bounds | Notes |
|---|---|---|---|---|
| `pro.discountEnabled` | boolean | `0` |  | Enable pro discount |
| `pro.technicianCommissionWaiverPct` | number | `0` | 0–100 | Commission waived for technicians (%) |
| `pro.companyCommissionWaiverPct` | number | `0` | 0–100 | Commission waived for companies (%) |
| `pro.minMarginPct` | number | `0` | 0–100 | Minimum Montra margin after discount (% of supplier price) |
| `pro.maxCombinedDiscountPct` | number | `0` | 0–100 | Max combined pro + loyalty discount (%) |
| `commission_bands` | json | — |  | Degressive commission bands. edited on `/dashboard/settings?tab=pricing` |
| `commission_rate` | number | `0.03` | 0–1 | Flat commission rate (fallback) |
| `commission_max_cap_egp` | number | `1000` | 0–10000000 | Flat commission cap (EGP) |
| `minimum_margin_rate` | number | `0.01` | 0–1 | Minimum margin rate |
| `loyalty_enabled` | number | `1` | 0–1 | Loyalty program enabled |
| `loyalty_window_days` | number | `90` | 1–3650 | Loyalty window (days) |
| `loyalty_silver_threshold_egp` | number | `50000` | 0–1000000000 | Silver threshold (EGP) |
| `loyalty_gold_threshold_egp` | number | `150000` | 0–1000000000 | Gold threshold (EGP) |
| `loyalty_silver_discount` | number | `0.01` | 0–1 | Silver discount |
| `loyalty_gold_discount` | number | `0.02` | 0–1 | Gold discount |
| `loyalty_margin_guard` | number | `0.5` | 0–1 | Margin guard |
| `loyalty_monthly_cap_egp` | number | `5000` | 0–100000000 | Monthly loyalty cap (EGP) |
| `shipping_base_cost` | number | `20` | 0–1000000 | Base shipping cost (EGP) |
| `shipping_per_km_rate` | number | `0.5` | 0–100000 | Shipping per km (EGP) |
| `shipping_per_volume_rate` | number | `0.01` | 0–100000 | Shipping per cm³ (EGP) |
| `shipping_per_weight_rate` | number | `5` | 0–100000 | Shipping per kg (EGP) |
| `shipping_max_cost` | number | `500` | 0–10000000 | Shipping cost cap (EGP) |
| `shipping_class_rates` | json | — |  | Shipping class rates. edited on `/dashboard/settings?tab=shipping` |
| `shipping_estimate_warn_pct` | number | `25` | 0–1000 | Shipping estimate warning threshold (%) |
| `order_assignment_mode` | select | `automatic` | automatic / manual | Order assignment mode |
| `listing_stale_days` | number | `30` | 0–3650 | Listing staleness (days) |
| `reliability_min_score` | number | `30` | 0–100 | Minimum trader reliability |
| `return_window_days` | number | `14` | 0–365 | Return window (days) |
| `returns.escalationDays` | number | `3` | 1–60 | Escalate pending returns after (days) |
| `listings.priceReviewDeviationPct` | number | `50` | 0–1000 | Price deviation requiring review (%) |
| `listings.priceWarnDeviationPct` | number | `25` | 0–1000 | Price deviation warning (%) |
| `listings.ownPriceReviewChangePct` | number | `60` | 0–1000 | Own price change requiring review (%) |

### Markets — الأسواق (`markets`, 20)

| Key | Type | Default | Bounds | Notes |
|---|---|---|---|---|
| `market.phase` | select | `OPEN` | OPEN / QUOTA / SUBSCRIPTION | Open market monetization phase. **profit switch** (off = `OPEN`) |
| `market.freeOffersPerMonth` | number | `20` | 0–10000 | Free offers per trader per month |
| `market.concierge.enabled` | json | `{}` (off) | `{"EG":true}` per country | «مونترا كوسيط»: admins may add offers for traders and sell under Montra's name. Off at any time |
| `market.concierge.marginPercent` | json | `{}` | per country, 0–1000 | Default Montra margin on cost; editable per offer; none → the admin must give a margin or sell price |
| `market.concierge.contactPhone` | json | `{}` | per country, E.164 | The number a customer reaches Montra on after choosing a Montra offer |
| `market.mode` | json | `{}` (OPEN everywhere) | `{"EG":"MANAGED"}` per country | Market mode: OPEN = traders visible, direct contact. MANAGED = the customer sees offers as anonymous «تاجر #N», the reveal is refused (409 `MANAGED_NO_CONTACT`) and customer and trader talk in the in-app chat that masks numbers/links. Instant, reversible; a request keeps the mode it was created (or published) in |
| `market.chat.enabled` | boolean | `1` | | Managed-market chat on/off (off: offers show without a chat button, sending is refused 409 `CHAT_OFF`) |
| `market.chat.maskFlagThreshold` | number | `3` | 1–100 | Masked contact attempts (30 days) after which a user shows in the admin «محاولات تبادل بيانات التواصل» list |
| `market.chat.messagesPerMinute` | number | `20` | 1–120 | Chat messages one user may send per minute (429 `CHAT_RATE_LIMIT`) |
| `market.managed.payment.enabled` | boolean | `1` | | Managed market: invoice + pay through Montra in the chat. Off: new invoices and payments are refused (409), existing ones continue |
| `market.managed.autoReceiptDays` | number | `3` | 1–30 | Days after shipping when receipt is confirmed automatically (the customer may still dispute before) |
| `market.managed.holdHours` | number | `0` | 0–720 | Hold window between confirmed receipt and release to the trader (0 = release at once) |
| `market.managed.commissionPercent` | number | `0` | 0–30 | **Profit switch.** Montra's cut on goods (never delivery), added once on the customer price; frozen on the invoice at issue. Opening needs `confirmOpen` and `market.managed.payment.enabled` |
| `market.managed.closeCommissionPercent` | number | `0` | 0–30 | The percent the «قفل السوق» channel preset applies when it closes the market (`openMarket` preset) |
| `market.unmetWindowDays` | number | `30` | 1–365 | How far back the unmet-demand list looks |
| `market.supplierTaskBackfillMax` | number | `10` | 1–50 | Newest open requests a trader added from a supplier task receives |
| `market.subscriptionPrices` | json | `{}` |  | Monthly trader subscription price per country. edited on `/dashboard/market-settings` |
| `market.rescueHours` | number | `6` | 1–72 | Rescue a request without offers after (hours) |
| `market.featuredEnabled` | boolean | `0` |  | Featured trader placement (purchase, badge, ranking). **profit switch** (off = `0`) |
| `market.featuredMaxPerCategory` | number | `3` | 1–50 | Max featured traders per category and country |
| `market.featuredPrices` | json | `{}` |  | Monthly featured price per country / category. edited on `/dashboard/market-settings` |
| `usedMarket.enabled` | boolean | `1` |  | Enable the used market |
| `usedMarket.listingDays` | number | `60` | 1–365 | Listing lifetime (days) |
| `usedMarket.maxActive` | number | `30` | 1–10000 | Active listings per account |
| `usedMarket.postsPerDay` | number | `10` | 1–1000 | New listings per account per day |
| `usedMarket.safetyPolicy` | text | `APPROVAL` |  | Safety parts policy |
| `usedMarket.wantedDays` | number | `30` | 1–180 | Wanted post lifetime (days) |
| `usedMarket.wantedMaxOpen` | number | `5` | 1–100 | Open wanted posts per user |
| `usedMarket.wantedNotifyMax` | number | `50` | 1–1000 | Sellers notified per wanted post |
| `usedMarket.revealsPerDay` | number | `30` | 1–1000 | Seller contact reveals per buyer per day |
| `usedMarket.featuredEnabled` | boolean | `0` |  | Featured listings (later phase). **profit switch** (off = `0`) |
| `usedMarket.featuredPrice` | number | `0` | 0–10000000 | Featured listing price — Egypt (EGP) |
| `usedMarket.featuredDays` | number | `7` | 1–90 | Featured duration (days) |
| `growth.firstOfferMinutes` | number | `60` | 5–1440 | Growth dashboard: «first valid offer within N minutes» KPI (concierge item 5) |
| `seo.gscEnabled` | boolean | `1` |  | Pull Google Search Console data daily (needs the keys, docs/SEO_SEARCH_CONSOLE.md) |
| `seo.minImpressions` | number | `50` | 1–100000 | Minimum impressions for a query to enter the «keywords without a good page» report |
| `seo.poorPosition` | number | `10` | 1–100 | Best page ranking worse than this = not on the first page |
| `seo.lowCtrPct` | number | `2` | 0.1–50 | First-page query under this CTR (%) is flagged |
| `growth.traderReportEnabled` | boolean | `1` |  | Send traders the monthly performance summary (growth item 6) |
| `growth.traderReportDay` | number | `1` | 1–28 | Day of the month (trader's country time) the summary starts going out |
| `growth.traderReportHour` | number | `10` | 0–23 | Hour (trader's country time) sending starts; quiet hours delay it |
| `growth.traderReportMinReceived` | number | `1` | 1–1000 | Minimum requests last month to send a summary |
| `growth.traderReportMissedLimit` | number | `20` | 0–100 | Missed requests listed in the report |

### Services — الخدمات (`services`, 29)

| Key | Type | Default | Bounds | Notes |
|---|---|---|---|---|
| `services.feeNewInstallation` | number | `1500` | 0–1000000 | New installation inspection fee (EGP). public |
| `services.feeRepair` | number | `500` | 0–1000000 | Repair inspection fee (EGP). public |
| `services.feeMaintenanceContract` | number | `750` | 0–1000000 | Maintenance contract inspection fee (EGP). public |
| `services.feeModernization` | number | `1000` | 0–1000000 | Modernization inspection fee (EGP). public |
| `services.depositPercent` | number | `30` | 0–100 | Execution deposit (%). public |
| `services.emergencyPhone` | phone | — |  | Maintenance emergency phone. public |
| `services.managedEnabled` | boolean | `0` (off) | | Accept new managed service bookings (legacy inspection fee, then quote). Off = new customer requests answer 410 `MANAGED_SERVICE_PAUSED` and point to the technician request; existing requests are unaffected. A stored `1`/`0` wins; with nothing stored the env var `MANAGED_SERVICES_ENABLED` (`true`/`1`/`yes`) is the fallback; unset = off, which is the production behaviour (compose passes `${MANAGED_SERVICES_ENABLED:-}`). Read by `isManagedServicesEnabled` in `service-requests/managed-services.ts` |
| `services.jobsPerDay` | number | `5` | 1–1000 | Service jobs per customer per day. env fallback `SERVICE_JOBS_PER_DAY` |
| `services.jobsPerDayPro` | number | `15` | 1–1000 | Service jobs per verified pro per day. env fallback `SERVICE_JOBS_PER_DAY_PRO` |
| `services.offersPerDay` | number | `60` | 1–10000 | Offers per provider per day. env fallback `SERVICE_OFFERS_PER_DAY` |
| `services.contractProposalsPerDay` | number | `20` | 1–1000 | Maintenance contract proposals per day |
| `services.profileContactsPerDay` | number | `20` | 1–1000 | Provider contact reveals per day |
| `services.dispatchMode` | select | `OFFERS` | OFFERS / INSTANT | How new «اطلب فني» jobs reach technicians: offers (default) or nearest-first instant dispatch. **profit switch** (off = `OFFERS`; flip via the technicians channel preset) |
| `services.instant.acceptWindowSeconds` | number | `120` | 30–900 | Seconds a technician has to accept an instant job |
| `services.instant.waveSize` | number | `3` | 1–50 | Technicians offered the job together in one wave |
| `services.instant.maxWaves` | number | `5` | 1–20 | Waves before falling back / expiring |
| `services.instant.fallbackToOffers` | boolean | `1` |  | After the last wave, continue as an offers job (otherwise expire) |
| `services.instant.radiusKm` | number | `0` | 0–500 | Search radius (km); 0 = region only |
| `services.instant.maxActivePerProvider` | number | `1` | 1–10 | Active instant jobs per technician |
| `services.instant.shareContactsAfterAccept` | boolean | `1` |  | Customer and technician see each other's phone after acceptance |
| `services.instant.visitFeePolicy` | select | `CUSTOMER` | CUSTOMER / WAIVED_IF_REPAIRED | Whether the visit fee stands, or drops when parts are fitted in the visit |
| `services.instant.autoConfirmPaymentHours` | number | `72` | 1–720 | Hours after the report before the payment is auto-confirmed |
| `services.instant.noShowMinutes` | number | `120` | 15–1440 | Minutes after acceptance before the customer may ask for another technician |
| `services.jobCommissionEnabled` | boolean | `0` |  | Montra commission on instant jobs created from now on (percent frozen on each job). **profit switch** (needs the percent above 0; flipped by the technicians channel preset) |
| `services.jobCommissionPercent` | number | `0` | 0–100 (2 decimals) | Percent of the commission base billed to the technician after settlement |
| `services.jobCommissionBase` | select | `LABOUR_AND_VISIT` | LABOUR_AND_VISIT / TOTAL | Base of the commission: labour and visit fee (parts excluded) or the whole confirmed total |
| `services.disputeWindowHours` | number | `48` | 0–720 | Hours after payment during which customer or technician may dispute; then the job settles. 0 = settle at once |
| `services.jobPayment` | select | `DIRECT_CASH` | DIRECT_CASH / THROUGH_MONTRA | Who the customer pays for instant jobs: the technician directly, or Montra (wallet / bank receipt; the technician's net is credited to his wallet after the dispute window). EGP jobs only, snapshotted per job. **profit switch** (off = `DIRECT_CASH`; flipped by the technicians channel preset) |
| `services.providerDuesLimit` | json | `{}` | `{"EG":500}` per country | Open commission dues above which a technician is skipped by new instant jobs (offers unaffected). `{}` = no limit |
| `providers.phase` | select | `OPEN` | OPEN / SUBSCRIPTION / BOOKING | Provider monetization phase. **profit switch** (off = `OPEN`) |
| `providers.freeJobsPerMonth` | number | `5` | 0–10000 | Free jobs per provider per month |
| `providers.subscriptionPrices` | json | `{}` |  | Monthly provider subscription price per country. edited on `/dashboard/providers/settings` |
| ~~`providers.bookingCommissionPercent`~~ | — | — | — | **Removed (v9, year-1 model)**: no bookings/fees through Montra. Stored rows are kept, nothing reads them; a stored `providers.phase = BOOKING` reads as `OPEN`. |
| `providers.jobTtlDays` | number | `7` | 1–60 | Service job lifetime (days) |
| `providers.contractBilling` | boolean | `0` |  | Bill maintenance contracts in-app. **profit switch** (off = `0`) |
| `providers.contractCommissionPercent` | number | `5` | 0–100 | Montra commission on in-app contracts (%) |

### Cabins — الكبائن (`cabin`, 12)

| Key | Type | Default | Bounds | Notes |
|---|---|---|---|---|
| `cabin_commission_rate` | number | `4` | 0–100 | Cabin commission (%) |
| `cabin_deposit_percent` | number | `0.4` | 0–1 | Cabin deposit |
| `cabin_chain_size` | number | `4` | 1–20 | Factories in the assignment chain |
| `cabin_chain_max_spread_percent` | number | `15` | 0–1000 | Max cost spread in the chain (%) |
| `cabin_assign_timeout_hours` | number | `24` | 1–720 | Factory response timeout (hours) |
| `cabin_weight_price` | number | `0.45` | 0–100 | Factory choice: price weight |
| `cabin_weight_reliability` | number | `0.2` | 0–100 | Factory choice: reliability weight |
| `cabin_weight_leadtime` | number | `0.15` | 0–100 | Factory choice: lead-time weight |
| `cabin_weight_capacity` | number | `0.1` | 0–100 | Factory choice: capacity weight |
| `cabin_weight_rating` | number | `0.1` | 0–100 | Factory choice: rating weight |
| `cabin_delivery_dispute_days` | number | `3` | 0–90 | Cabin dispute window (days) |
| `cabin_design_reminder_hours` | number | `48` | 0–8760 | Unfinished design reminder (hours) |

### Projects & tenders — المشاريع والمناقصات (`projects`, 10)

| Key | Type | Default | Bounds | Notes |
|---|---|---|---|---|
| `elevator_calculator_rates` | json | — |  | Elevator calculator rate card. edited on `/dashboard/settings?tab=calculator` |
| `tenders.enabled` | boolean | `1` |  | Enable tenders |
| `tenders.creationFee` | number | `0` | 0–1000000 | Tender creation fee — Egypt (EGP). **profit switch** (off = `0`) |
| `tenders.entryFee` | number | `0` | 0–1000000 | Tender entry fee — Egypt (EGP). **profit switch** (off = `0`) |
| `tenders.closeEntryFee` | number | `0` | 0–1000000 | The entry fee the «tenders» channel button applies when it closes the channel (config, not a switch; must be above 0 to close). The creation fee is never touched by the button |
| `tenders.feesByCountry` | textarea | — |  | Fees by country (local currency) |
| `tenders.minDurationHours` | number | `24` | 1–720 | Minimum tender duration (hours) |
| `tenders.maxDurationDays` | number | `90` | 1–365 | Maximum tender duration (days) |
| `tenders.followUpDays` | number | `30` | 0–365 | Post-award follow-up (days) |
| `tenders.createPerDay` | number | `10` | 1–1000 | New tenders per customer per day |

### Money & payments — المال والمدفوعات (`money`, 14)

| Key | Type | Default | Bounds | Notes |
|---|---|---|---|---|
| `order_deposit_enabled` | number | `1` | 0–1 | Allow store order deposits |
| `order_deposit_percent` | number | `0.25` | 0–1 | Store order deposit share |
| `order_deposit_hold_hours` | number | `72` | 0–8760 | Deposit transfer hold (hours) |
| `platform_bank_details` | json | — |  | Platform bank / InstaPay account. edited on `/dashboard/settings?tab=system` |
| `credit_limit_default_egp` | number | `30000` | 0–100000000 | Default trader credit limit (EGP) |
| `wallet_penalty_failed_delivery_egp` | number | `0` | 0–1000000 | Failed delivery penalty (EGP) |
| `wallet_manual_entry_max` | number | `50000` | 1–100000000 | Manual wallet entry cap (EGP) |
| `wallet_checkout_enabled` | boolean | `1` |  | Pay from wallet at checkout |
| `monetization.earliestOpenDate` | text | — | YYYY-MM-DD | Earliest date to open profit switches; empty = all locked (docs/MONEY.md §4) |
| `monetization.gate.maxFirstOfferMedianMinutes` | number | `60` | 5–1440 | Gate: median time to first offer |
| `monetization.gate.minResponseRatePct` | number | `40` | 0–100 | Gate: supplier response rate |
| `monetization.gate.minTradersWithDealPct` | number | `20` | 0–100 | Gate: active traders with a confirmed deal |
| `monetization.gate.maxOpsOverdueQueues` | number | `0` | 0–50 | Gate: ops queues past the review deadline |
| `monetization.gate.minSample` | number | `20` | 1–1000 | Gate: smallest sample that counts as data |

#### «هات زميلك» (growth item 4, domain `markets`; details in docs/REFERRAL.md)

| Key | Type | Default | Meaning |
| --- | --- | --- | --- |
| `referral.enabled` | boolean | `1` | Programme on: codes bind new sign-ups and rewards are paid |
| `referral.rewardAmounts` | json | `{}` | Reward per country, in its currency, e.g. `{"EG": 50}` |
| `referral.monthlyCap` | number | `10` | Max automatic rewards per inviter per calendar month (UTC) |
| `referral.withdrawable` | boolean | `0` | Off: invite credit stays out of cash withdrawals |
| `referral.flagSameDevice` | boolean | `1` | Hold look-alike sign-ups (same install) for review |
| `referral.qualifyOn` | select | `EITHER` | What counts as the first completed order: DEAL / DELIVERED / EITHER |
| `referral.qualifyWithinDays` | number | `90` | Days after sign-up the friend has to complete it |

### Communication & notifications — التواصل والإشعارات (`communication`, 0)

_No keys yet._


## Write guard and lost updates (2C)

Every write path (`PATCH /admin/settings/all`, `PATCH /admin/settings`, `PATCH /admin/settings/pricing`, `POST /company-settings/batch`) goes through `backend/src/settings/settings-write-guard.ts`:

- Registry keys are validated with `validateSettingValue` (400 names the key). A registry key sent to the wrong store is refused. Keys the registry does not declare (legacy tunables such as `assignment_*`, `company.phone`) are accepted on the raw endpoints after a key-format check; the unified endpoint rejects them.
- Version = the row `updatedAt`. `GET /admin/settings/all` returns `versions`, `GET /admin/settings/pricing` returns `version`, grouped `GET /admin/settings` returns `updatedAt` per row. Writers send `expectedVersions` / `expectedUpdatedAt` / `expectedVersion`; a changed row gives 409 `SETTINGS_STALE` with an Arabic + English message. A write without a version is still accepted and logged (old clients keep working).

## Business gaps (backend/src/ops)

| Key | Default | Doc |
| --- | --- | --- |
| `pilot.hiddenSections`, `pilot.regions` | `[]`, `{}` (all open) | docs/PILOT.md — edited on `/dashboard/pilot` |
| `dealReward.amounts` | `{}` (off) | docs/DEAL_REWARD.md |
| `dealReward.monthlyCap`, `dealReward.holdHours`, `dealReward.windowDays`, `dealReward.withdrawable` | 5, 72, 14, 0 | docs/DEAL_REWARD.md |
| `approvals.slaHours`, `approvals.digestHour`, `approvals.digestEnabled` | 24, 9, 1 | docs/APPROVALS.md |
| `approvals.autoHideReportedUsed` | 0 (off) | docs/APPROVALS.md |

## Channels control panel («لوحة القنوات»)

Admin page `/dashboard/channels` (finance group), backend `GET /admin/monetization/channels` and `POST /admin/monetization/channels/:channel/close|open` (`backend/src/monetization/channel-presets.ts`). A channel preset is a list of registry switches (`open` value, `closed` value, or `closed` read from a config key the admin sets beforehand) plus the config keys shown next to the button. The panel reads each key's label, type, bounds and options from this registry, so every key a preset lists must exist here (the preset spec enforces it) and every config field is edited through the normal settings write path (`PATCH /admin/settings/all`, `adminHref` keys link to their own page instead).

| Channel | Switches (open -> closed) | Config keys | Close is blocked while |
|---|---|---|---|
| `technicians` | `services.dispatchMode` OFFERS -> INSTANT; `services.jobCommissionEnabled` 0 -> 1; `services.jobPayment` DIRECT_CASH -> THROUGH_MONTRA | `services.jobCommissionPercent`, base, dispute window, dues limit, dispatch knobs | percent is 0, no available technician, no payment details |
| `openMarket` | `market.mode` EG OPEN -> MANAGED; `market.managed.payment.enabled` 1; `market.managed.commissionPercent` 0 -> `market.managed.closeCommissionPercent` | `market.managed.closeCommissionPercent`, auto-receipt days, hold hours, chat | no payment details, close percent is 0 |
| `used` | `usedMarket.featuredEnabled` 0 -> 1 | `usedMarket.featuredPrice`, `usedMarket.featuredDays` | price is 0, duration under 1 day |
| `tenders` | `tenders.entryFee` 0 -> `tenders.closeEntryFee` (`tenders.creationFee` stays out: SWITCH_PLAN step 0) | `tenders.closeEntryFee` | the close fee is 0 |
| `contracts` | `providers.contractBilling` 0 -> 1 | `providers.contractCommissionPercent` | percent is 0 |
| `providerSubscription` | `providers.phase` OPEN -> SUBSCRIPTION | `providers.subscriptionPrices` (own page), `providers.freeJobsPerMonth` | no monthly price for any country |

`cabin`, `store` and the open-market supply side (`market.phase`, `market.featuredEnabled`) have no preset: the panel lists them as "no paid mode defined yet". Add a preset only when a real profit-switch key exists.
