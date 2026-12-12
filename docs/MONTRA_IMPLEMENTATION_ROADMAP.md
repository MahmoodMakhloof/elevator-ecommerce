# MONTRA — Implementation Roadmap

Date: 2026-12-13 · Source: `MONTRA_PRODUCT_AUDIT.md`, `MONTRA_TECHNICAL_AUDIT.md`, `MONTRA_SEO_AUDIT.md`, `MONTRA_UX_AUDIT.md`.

## Guiding facts

- The codebase is mature (four apps, 170 models, prior 12-module audit remediated). The right move is **targeted fixes and a design-system pass**, not a rewrite.
- Several brief items need the owner, not an engineer: client-logo relationships, brand direction, GCC launch timing, production credentials.

## Status legend
PASS · FAIL · NOT VERIFIED · REQUIRES HUMAN APPROVAL · DONE (in branch, unverified by build)

## Now — P0 / P1

| ID | Item | Owner | Status |
|---|---|---|---|
| PR-1 | Confirm relationship + permission for each client logo; reword «من عملائنا» or remove | Owner → then eng (1 h) | REQUIRES HUMAN APPROVAL |
| T-1 | Confirm prod passwords ≠ seeded defaults; decide repo visibility; move credentials/incident docs out | Owner | REQUIRES HUMAN APPROVAL |
| T-2 / S-1 / U-1 | Server-render first catalogue page | Eng | DONE in branch — verify in CI + live curl |
| PR-2 | Rewrite catalogue meta to quote-first model (`/items` done); sweep other "شحن/معتمد/ضمان" claims | Eng | `/items` DONE in branch; sweep TODO |
| T-0 | Enable package installs so build/tests/Lighthouse can run in this workflow | Owner (settings) | BLOCKER for later phases |

## Next — P2

| ID | Item |
|---|---|
| PR-3 | Retire `SYSTEM_OVERVIEW.md`; one current business-model doc |
| PR-4 | Hide app section until store links are live |
| U-4 | Guest navigation by intent (after browser check) |
| T-3 | Nonce CSP; scope `unsafe-eval` |
| S-3 | Sitemap index by type |
| S-2 | Locale URL architecture — only when GCC launch is scheduled |

## Later — brief phases 1–11, gated

| Phase | Gate before starting |
|---|---|
| 1 Brand strategy | Owner picks direction from 2–3 options (palette in brief is a starting point; current tokens in `frontend-client/MONTRA_DESIGN_SYSTEM.md` must be inventoried first) |
| 2 Design system | Phase 1 decision; consolidate the three existing design-system docs into `docs/MONTRA_DESIGN_SYSTEM.md` |
| 3–6 Page redesigns | Running build + screenshots (T-0) so before/after can be compared |
| 7 Technical SEO | S-3, S-4, S-6; keyword data from Ahrefs / Search Console |
| 9 Performance | Lighthouse baseline on production first — no optimisation by assumption |
| 10 Testing & visual QA | T-0 |
| 11 Production | Deploys only with explicit authorization |

## Never without authorization
Production deploys · destructive migrations · data changes · removing client logos from the database · making the repo private.
