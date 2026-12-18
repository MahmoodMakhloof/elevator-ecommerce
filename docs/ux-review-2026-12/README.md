# Customer journey UX review — December 2026

Review of the customer website and both mobile apps against staging, done
inside the existing visual identity (no restyle; owner rejected the Oct-2026
redesign).

| Part | Findings | Fixed in |
|---|---|---|
| Website ([WEB_FINDINGS.md](WEB_FINDINGS.md), screenshots in `web/`) | 36 (4 🔴, 21 🟡, 11 🟢) | #134 navigation & layout, #135 sign-up/home/copy, #140 polish |
| Mobile apps ([MOBILE_FINDINGS.md](MOBILE_FINDINGS.md), screenshots in `mobile/`) | 32 (2 🔴, 15 🟡, 15 🟢) | #137 (JS-only), shipped in the 1.0.1 APKs (#139); #142 round 2 (OTA) |
| Trader portal ([TRADER_FINDINGS.md](TRADER_FINDINGS.md), screenshots in `trader/`) | 32 (4 🔴, 21 🟡, 7 🟢) | #144 money privacy (customer totals and deposits no longer reach suppliers/factories), #145 navigation, setup checklist, quote form, managed-mode wording |

`after/` holds staging screenshots taken after the fixes (2026-12-18).

Web round 2 (#143) closed W-05, W-06, W-14, W-16 (stats row), W-22 and W-33.

Still open:
- Web: W-25, W-26, W-36 (brand decisions), W-29, W-30, W-34 (larger layout work); meta descriptions for /how-it-works and /about.
- Mobile: M-15, M-17, M-23–M-26, M-28, M-29 need a device run to verify.
- Trader: T-10, T-17, T-18, T-19, T-22, T-23, T-26, T-28, T-30, T-31, T-32; signed-in business-app screens and cabin-factory flows not yet reviewed (no factory test account).
- Owner: permission to show government logos in the home trust section (W-16).

Mobile screenshots come from `.github/workflows/mobile-snapshots.yml`
(branch `design/mobile-snapshots`): Android emulator + Maestro against staging.
