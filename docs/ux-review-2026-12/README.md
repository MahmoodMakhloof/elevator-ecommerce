# Customer journey UX review — December 2026

Review of the customer website and both mobile apps against staging, done
inside the existing visual identity (no restyle; owner rejected the Oct-2026
redesign).

| Part | Findings | Fixed in |
|---|---|---|
| Website ([WEB_FINDINGS.md](WEB_FINDINGS.md), screenshots in `web/`) | 36 (4 🔴, 21 🟡, 11 🟢) | #134 navigation & layout, #135 sign-up/home/copy, #140 polish |
| Mobile apps ([MOBILE_FINDINGS.md](MOBILE_FINDINGS.md), screenshots in `mobile/`) | 32 (2 🔴, 15 🟡, 15 🟢) | #137 (JS-only), shipped in the 1.0.1 APKs (#139) |

`after/` holds staging screenshots taken after the fixes (2026-12-18).

Still open:
- Web: W-05 header-search sync, W-06, W-22, W-33; managed-mode wording in the FAQ, About, /join, terms and service pages.
- Mobile: M-15, M-17, M-23–M-26, M-28, M-29 (need the app running to verify); managed-mode wording on offer/contact/rating screens.
- Owner: permission to show government logos in the home trust section (W-16).

Mobile screenshots come from `.github/workflows/mobile-snapshots.yml`
(branch `design/mobile-snapshots`): Android emulator + Maestro against staging.
