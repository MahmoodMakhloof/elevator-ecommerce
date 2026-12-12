# MONTRA — UX Audit (Phase 0)

Date: 2026-12-13

**Scope limit:** this phase read live HTML and code. It did **not** render pages or take screenshots, so layout, responsive behaviour (360–1920 px), contrast and motion are **NOT VERIFIED** here. Visual QA is Phase 10 and needs a running build or a browser session against production.

Existing UX docs to build on (not duplicate): `docs/UX_IA.md`, `UX_JOURNEYS.md`, `UX_INVENTORY.md`, `UX_STATES_AUDIT.md`, `UX_GLOSSARY.md`, `DESIGN_SYSTEM.md`, `DESIGN_PREMIUM.md`, `frontend-client/MONTRA_DESIGN_SYSTEM.md`.

## Homepage structure (live)

1. Hero — H1 «قطع غيار المصاعد بأفضل سعر، من تجار موثّقين»; CTAs «اطلب عروض أسعار» (primary), «انضم كتاجر», «لا تعرف ما تحتاجه؟ ابدأ من هنا»
2. «كيف تحصل على أفضل سعر؟» — 3 steps
3. «تسوّق قطع غيار المصاعد» — categories, top searches, featured, brands
4. «كل ما يحتاجه مصعدك في منصة واحدة» — market, tenders, cabin studio, technicians, used, guides
5. «يثق بنا التجار والعملاء» — numbers + client logos
6. Trader acquisition
7. Apps (coming soon)
8. FAQ

Assessment: the buyer journey (RFQ) already leads, which matches the brief's §4.1 hierarchy. The value is stated in the first screen. The brief's proposed headline ("Everything Your Elevator Business Needs…") is broader but less concrete than the current one, which carries the search intent «قطع غيار المصاعد»; changing it is an SEO and positioning decision, not a pure design one.

## Issues

### U-1 · Catalogue shows skeletons until JavaScript loads — **P1 (fixed)**
Same root cause as T-2. Besides SEO, users on slow mobile networks saw 6 grey boxes instead of the 24 products the server had already fetched. Now the real first page is in the HTML.

### U-2 · Trust band wording — **P0** — see Product Audit PR-1.

### U-3 · Non-functional app download section — **P2** — see PR-4.

### U-4 · Main nav labels mix states and destinations — **P2 (needs visual check)**
Header items: «الرئيسية», «ماذا تحتاج؟», «طلباتي», «الرسائل», «الأقسام». For a guest, «طلباتي» and «الرسائل» are account destinations that lead to login. Recommend guest nav by intent (أقسام/المتجر, اطلب عرض سعر, الخدمات, المناقصات, استوديو الكبائن) and account items only after sign-in. Verify current guest behaviour in a browser before changing.

### U-5 · Search-scope control rendered twice in markup — **P3 (needs visual check)**
Live HTML contains «نطاق البحث / كل الفئات» twice (likely desktop + mobile variants both in DOM). Fine if one is hidden with `hidden`/`display:none`; confirm screen readers don't announce both.

## To verify in Phase 10 (browser required)

Responsive at 360/390/430/768/1024/1440/1920; RFQ flow end-to-end incl. image upload and error states; trader onboarding; tender creation; Cabin Studio on tablet; keyboard and focus order in RTL; colour contrast of brand tokens.
