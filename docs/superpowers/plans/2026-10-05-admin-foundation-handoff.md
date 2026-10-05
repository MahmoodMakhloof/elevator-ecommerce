# Admin Foundation — Hand-off to Sub-projects 2–4

Branch `feature/admin-foundation` (sub-project 1) delivered tokens, dark mode, UI kit, nav model, primitive kit,
shell, Cmd+K palette, design docs and 3 pilot pages. This file carries what the next sub-projects must pick up.

## Open before/at merge
- **Superadmin pages not browser-checked** (`/dashboard/admins`, `/dashboard/danger-zone`): no local superadmin
  account exists. Check once with a superadmin login at 1440 light + dark (render, confirm dialogs open/cancel,
  both entries visible in sidebar + palette).

## Deferred minors (safe to wait)
- `usePrompt`: a second `prompt()` while one is open orphans the first promise — fix before pages adopt it.
- `useAsync`: no explicit unmount guard (harmless on React 19).
- `formatRelativeTime` rounds before thresholds ("٦٠ دقيقة"); `normalizeArabic` doesn't fold ؤ/ئ or digits.
- Nav: palette-only pages (`/returns/analytics`) don't highlight their parent sidebar item; trailing-slash paths lose breadcrumbs.
- Shell: clicking the header of the group holding the active page writes collapsed state; MobileNav keeps a zoom-out close animation.
- Palette "/" shortcut ignores modifier keys / IME composition.
- `ResponsiveTable` has no `flush` prop — the overview uses child selectors to drop its frame.
- Overview fetches the full `getOrders()` list for 8 rows → needs a limited endpoint (sub-project 4).
- The same unlayered `*:focus-visible` rule and Radix `dir` default likely exist in frontend-trader / frontend-client.

## Sub-project 2 hand-off (from the browser sweep)
**Dark-mode offenders (legacy palette classes; readable but glaring light pills with dark-coloured text, which need token-based status tones/StatusBadge):**
- /dashboard/financial/traders: bg-green-50 / bg-red-50 / bg-blue-50 money pills (20 elements).
- /dashboard/orders/[id]: bg-blue-100/gray-100/gray-300/sky-100/purple-50/blue-50 badges; text-purple-600 commission figures (low contrast on navy).
- /dashboard/cabin-orders and /cabin-orders/[id]: STATUS maps of bg-*-100 text-*-800 (amber/blue/green/emerald/sky/rose/gray), plus bg-rose-50 banners.
- /dashboard/cabin-manufacturers: bg-green-50/blue-50/amber-50 + text-*-700 badges.
- /dashboard/traders: reliabilityBadgeClass (bg-green/amber/red-50 + text-*-700) and the commissionBalance pill (bg-amber-50) are still light pills. Only the two inherited-text badges were swapped.
- /dashboard/traders/[id]: other legacy classes on the page (only the two inherited-text badges were swapped).
- text-red-600 / text-purple-600 numbers on dark: /dashboard/analytics, /dashboard/projects, /dashboard/stock (dim red on navy; use text-danger etc.).
- Many un-migrated pages keep the old \`bg-gradient-to-r from-foreground … bg-clip-text\` H1 and their own headers (activity, support, stock, categories, brands, traders, users, notifications, traders/new). They are readable but inconsistent with PageHeader.
- /dashboard/projects: KPI cards use legacy coloured gradients (green "تم الطلب" card, blue total card). Readable, off-system.

**Mobile / tables:**
- No page-level horizontal scroll offenders at 375 or 1024.
- ItemsTable (/dashboard/items) is still a table at 375 that scrolls inside its card (deliberately left untouched in Task 9). Convert it to ResponsiveTable cards in sub-project 2.
- /dashboard/traders filter selects ("الكل", "10") look cramped and pill-shaped next to their labels (legacy markup).
- Items page header at 375: the electric CTA wraps to its own row under تصدير/استيراد. Acceptable, but could go first.

**Other observations (not fixed, low severity):**
- Palette ranking: for "اضافه" the quick actions (keyword "إضافة") outrank "طلبات إضافة الأصناف" (label match). Consider ranking label matches over keyword matches.
- Dev "N" Next.js indicator sits bottom-left over content at 375 (dev only).
- frontend-trader / frontend-client probably have the same unlayered \`*:focus-visible\` rule and Radix-dir default. Sync by hand if they show the same symptoms.
- Local DB has few records (many lists empty), so dense-data states were not exercised on most un-migrated pages.

