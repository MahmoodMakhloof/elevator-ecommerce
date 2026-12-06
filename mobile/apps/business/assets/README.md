# Assets to add before a store build — مونترا للأعمال (Montra Business)

**Generated 2026-12-06 from `branding/v2/montra-mark.svg`** (customer: white background; business: ink #0B1B3A background). Regenerate from the SVG if the mark changes.
without them (`app.config.ts` only references a file that exists), but a store
build without `icon.png` gets Expo's default icon and **will be rejected**.

Drop the files into this folder with exactly these names; `app.config.ts` picks them up
on the next `eas build` (no code change).

| File (this folder) | Size | Used for | Notes |
| --- | --- | --- | --- |
| `icon.png` | 1024×1024 PNG | iOS app icon + Android legacy icon | **No transparency, no rounded corners** (iOS masks it). sRGB. |
| `adaptive-icon.png` | 1024×1024 PNG | Android adaptive icon (foreground) | Transparent background; logo inside the central ~66% safe zone. Background color is `#2748A5` (set in `app.config.ts`). |
| `splash-icon.png` | ~400×400 PNG | Splash screen | Logo on transparent background, shown at 160 dp on `#F8F9FB` (dark: `#0D121B`). Must read on both. |
| `notification-icon.png` | 96×96 PNG | Android status-bar notification icon | **White silhouette on transparent only** (Android tints it; colors become a white square). Tint `#2748A5`. |

Source artwork: `/branding` at the repo root (logo SVG). Export from the designer's
master file, do not upscale a small logo.

## Store listing assets (uploaded in the consoles, not kept here)

| Store | Asset | Size |
| --- | --- | --- |
| App Store Connect | Screenshots, 6.9" iPhone (required) | 1320×2868 (or 1290×2796) |
| App Store Connect | Screenshots, 6.5" iPhone | 1284×2778 |
| Google Play | Feature graphic | 1024×500 |
| Google Play | Phone screenshots (2–8) | 1080×1920 or larger, 9:16 |
| Google Play | Hi-res icon | 512×512 (same art as `icon.png`) |

Screenshots: Arabic first (primary language), English second. Use the review/demo
account (`REVIEW_LOGIN_PHONES`, see `mobile/README.md` → "Store review") so no real
customer's name or number appears.
