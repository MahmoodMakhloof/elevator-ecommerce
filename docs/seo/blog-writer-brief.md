# Writer brief — Montra SEO articles (waves 2026-09)

Read `docs/seo/blog-content-plan-2026-09.md` first (plan, keyword research, rules).

## What you produce per article `<name>`

1. `backend/src/scripts/seo-blog/articles/<name>.ts` — replace the STUB. Keep the
   stub's `slug`, `categorySlug`, `keywords`, `featured`, `daysAgo`, `coverImage`
   exactly. Fill `titleAr`, `excerptAr`, `metaTitleAr`, `metaDescriptionAr`,
   `contentAr`. Build the HTML with the helpers in `../helpers` (`figure`, `faq`,
   `related`, `cta`, `link`) inside a template literal.
2. **Cover and figure** — 3D scenes made with the kit in
   `frontend-client/scripts/blog-art/3d` (read its README). A cover is one clear
   subject that tells the reader what the article is about, without a title on
   it. A figure is a working view with numbered pins; the numbers are explained
   in an `<ol>` right after `figure()`, never as text on the picture.
   The flat drawings in `covers/` and `diagrams/` are the old style: do not add
   new ones.
3. `python3 -I export.py` writes the WebP files and
   `backend/src/scripts/seo-blog/picture-sizes.ts` (width/height, so the page
   does not jump while a picture loads).
4. LOOK at every output picture, large and at phone width. Wrong pin, cut
   object, black metal, unreadable label: fix and render again.
5. Verify: `cd backend && npx jest src/scripts/seo-blog -t '<slug>'`.
   Everything must pass EXCEPT the "content hash registered" test — ignore that
   one and do NOT edit `seeded-hashes.ts`, `articles/index.ts`, `site-paths.ts`,
   `helpers.ts`, `types.ts` or the spec (other writers work in parallel; the
   coordinator does those).

Do not touch any other files. Do not commit.

## Writing rules

- **Language:** clear professional Arabic (فصحى مبسّطة) as used by Egyptian
  trade: use the market words people search (أسانسير، مصعد، ماكينة، كنترول،
  كابينة، بئر، كامة، كالون، وايرات…) naturally, and pair the colloquial term
  with the formal one the first time (e.g. «الوايرات (حبال الجر)»). Egyptian
  market context (Cairo/Giza/Alexandria, العمارات السكنية، الفيلات).
- **Search intent first:** the opening paragraph (before the first H2) answers
  the query directly and contains the primary keyword (the spec checks this;
  hamza/taa-marbuta are normalised). Title contains the primary keyword.
  Use the supporting keywords naturally in H2/H3s — no stuffing.
- **Depth:** 1,300–2,000 words is the target (spec minimum 1,000). ≥ 4 H2. Use
  tables (`<table><caption>…</caption><thead>…<th scope="col">`) where a
  comparison helps. Numbered steps for procedures.
- **FAQ:** `faq([...])` with 4–6 real questions people type (autocomplete-style
  phrasing), each answered directly in 1–3 sentences. Then `related([...])`.
- **Internal links (≥ 6):** only paths listed in
  `backend/src/scripts/seo-blog/site-paths.ts`, other blog slugs from
  `articles/index.ts` stubs (`/blog/<slug>`), or `/items?search=<encoded term>`.
  NO `/items/<product-slug>` links. Anchor text = descriptive Arabic, not «اضغط هنا».
- **No money figures at all** (spec rejects digits followed by جنيه/ج.م/EGP/$).
  Explain what drives cost and send readers to `/prices`, the catalogue or a
  quote (`/services/installation`, `/services/maintenance`, `/studio`).
  Also do not invent market statistics, percentages, lifetimes-in-years or
  failure rates. Engineering/standard facts are fine only when you are sure
  (e.g. EN 81-20: 75 kg per person) — otherwise phrase qualitatively.
- **Legal/regulatory claims** (Egyptian law 78/1974 on electric elevators, its
  executive regulations, Unified Building Law 119/2008, the Egyptian elevator
  code): verify with WebSearch/WebFetch before writing, keep them general,
  and add a line advising readers to confirm current procedures with the local
  حي/مركز. List the sources you relied on in your final report.
- **No origin stereotypes:** never "European is better / Chinese is worse".
  Compare on checkable criteria: spare-part availability in Egypt, documentation,
  certification (CE / EN 81), technician familiarity, warranty.
- **Brands/models:** only name brands that really exist in our catalogue. Check
  with `curl -s "https://api.montralift.com/api/v1/client/items?search=<urlencoded>&limit=20"`
  (returns `{items:[{name, nameAr, slug,…}]}`). Never name suppliers/vendors
  or competitor sites.
- **Montra positioning (truthful only):** Montra is a marketplace for elevator
  spare parts with one clear VAT-inclusive price, plus installation and
  maintenance services and a cabin designer (Montra Cabin Studio at `/studio`). Do not promise anything else
  (no free visits, no delivery times, no guarantees beyond "/warranty").
- **HTML:** only tags allowed by `backend/src/blogs/blog-content.util.ts`
  (p h2 h3 h4 strong em ul ol li a img figure figcaption table thead tbody tr
  th td caption blockquote br hr). No classes/styles/ids, no `&` raw — write
  «و». The spec checks the sanitizer round-trip. Don't use h1.
- Meta title ≤ 65 chars ending «| مونترا»; meta description 110–165 chars with
  the primary keyword and a benefit.

## Final report (your last message)

For each article: final title, word count, the H2 outline, images made, and
any facts you were unsure of or verified (with source URLs).

## Lessons from wave 2 (read before writing)

- **Law:** Law 78/1974 on elevators is REPEALED (Art. 3 of the issuing law of
  Building Law 119/2008). Cite Law 119/2008 (Art. 68: maintenance contract with a
  licensed company is a condition for operation) and its executive regulation
  (decree 144/2009). Read `/blog/رخصة-الاسانسير` and `/blog/صيانة-الاسانسير`
  (articles/license.ts, maintenance.ts) and stay consistent with them.
- **Cabin designer** lives at `/studio` (`/design-cabin` is a redirect — never link it).
- **Images:** use `figure()` as-is (it emits a self-closing `<img />` with its size). If the
  article continues with another list right after the pins' `<ol>`, put a short
  sentence between them, or the reader takes both for one list.
- **What Montra is (and is not):** an open market. Parts are sold by traders and
  the store; installation and maintenance are done by verified companies and
  technicians who send their own offers. Never write that Montra installs,
  maintains, visits a site or guarantees someone else's work, and never promise
  "live prices": most prices come as offers.
- **Suppliers:** the catalogue's `brand` field and many item names contain
  VENDOR names (EGEC, El Gamal/الجمل, Vitoria, Mega-Electric, Star Tek,
  التوني, Ultimatro…). Never name them. Only real manufacturer brands.
- **Cross-link** the existing 15 articles (slugs in `articles/*.ts`) and the other
  wave-3 articles (`/blog/<slug>` from the stubs) where genuinely relevant, and
  avoid repeating what an existing article already covers in depth — link to it.
