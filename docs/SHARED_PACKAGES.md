# Shared packages: design and migration plan

Status (Phase 3, item 7 of `docs/MASTER_PLAN.md`): approach C approved and started. Migrated through `scripts/sync-shared.mjs`: the used-market kit (client + trader), `lib/monitoring.ts` (3 apps, `{{APP}}` placeholder), the analytics event names (3 apps + mobile core), the maintenance guides content `packages/guides`, the lift price arithmetic `packages/elevator-price` (`price.ts`: server, admin, site, mobile core; `wish.ts`: site and mobile core), the fault-code reader `packages/fault-reader` (reader: site, admin, mobile core; the drawing `SegmentDisplay.tsx`: site and admin, `{{READER}}` placeholder), and the base design tokens `packages/tokens` (`tokens.json` -> `scripts/build-tokens.mjs` -> `tokens.css`/`tokens.ts`, CSS copied to `frontend-*/app/tokens.generated.css`; CI runs `build-tokens.mjs --check`) (pure TS data + hub helpers → `frontend-client/content/guides` and the customer app `mobile/packages/core/src/guides/content`; `frontend-client/content/guides/index.test.ts` stays web-only). The dead `shared/` folder and the `@shared/*` aliases are removed. API types are NOT generated yet (section 6).

How it works today: `packages/<name>/` holds the source; `scripts/sync-shared.mjs` has a MANIFEST of `source -> consumer paths` (optional `{{VAR}}` per target), writes the copies with a GENERATED header, and `--check` exits 1 on drift. CI runs `node scripts/sync-shared.mjs --check` as a step of the existing "Deploy scripts" job (no new required job). Edit the source, run the script, commit both.

Goal from the master plan: one repo-level home for the design system (components + tokens, Arabic-first), an API client/types generated from the server (OpenAPI), and translations, with mobile using the same types.

## 1. Constraints that decide the design

| Fact | Where | Consequence |
| --- | --- | --- |
| Every Docker image is built with a per-app context: `./backend`, `./frontend-client`, `./frontend-trader`, `./frontend-admin` | `.github/workflows/deploy.yml`, `docker-compose*.yml` (dev builds use the same per-app contexts) | Nothing outside an app folder exists inside its build. `../shared` cannot be read by `COPY . .`. |
| Each Next app has its own `package-lock.json` and installs with `npm ci --legacy-peer-deps`; Dockerfiles copy only `package*.json` before `npm ci` | `frontend-*/Dockerfile`, `ci.yml` (`frontend` job) | No workspace hoisting. A `file:../shared` dependency would fail `npm ci` in Docker. |
| `scripts/deploy/plan.sh` decides what to rebuild from the files changed under `backend/`, `frontend-client/`, `frontend-trader/`, `frontend-admin/` | `scripts/deploy/plan.sh` (path map, lines ~33-36) | A change that only touches `shared/` rebuilds nothing. Any approach that keeps the source outside the app folders needs a plan.sh change, or it silently ships stale apps. |
| `mobile/` is its own npm workspace (`@montra/core`, no lockfile yet) and CI treats it separately | `ci.yml` (`mobile` job), `mobile/AGENTS.md` | Mobile can import real packages only inside `mobile/`. |
| Disk on dev machines is tight | owner | No approach may require installing a new toolchain everywhere. |

Existing, unused scaffolding: `shared/{api-client,types,utils}` (562 lines, package `@elevator-ecommerce/shared`) and a `@shared/*` -> `../shared/*` path alias in all three Next `tsconfig.json` files. Grep finds no import of `@shared/` anywhere, and the alias would not resolve inside Docker. It is dead code and should be removed when the first real package lands.

## 2. Duplication inventory (measured)

Line counts are `wc -l`; "diff" is the number of differing lines from `diff` between the two copies.

Byte-identical copies between `frontend-client` and `frontend-trader` (diff = 0):
- `components/used/{UsedBrowse,UsedListingForm,UsedListingView,UsedLists,UsedWanted,kit}.tsx` (139+258+222+221+243+435 = ~1,500 lines)
- `lib/used/{types,api,asset}.ts` (251+92+15)
- `lib/market.ts` also identical to the admin copy (client has none; trader = admin)

Near-identical (small drift, a few lines):
- `lib/monitoring.ts`: 486 lines in all three Next apps, 4 differing lines each
- `lib/analytics/usage.tsx`: ~190 lines x 3 apps, ~20 lines differ
- `lib/used/adapter.ts` (65/68, diff 59 mostly formatting)
- `lib/tenders/types.ts` (296 vs 286, diff 52)

Same idea, diverged (consolidation needs design, not copy-paste):
- `lib/api/client.ts` (1,241 / 1,037 / 2,565 lines): three hand-written axios clients, all hand-typing the server's shapes
- `lib/store/auth.store.ts` (129/113/111), `lib/utils.ts`, `lib/i18n/*` (client 2,186-line `translations.ts`; trader 6; admin 350-line index)
- Trust UI: `frontend-client/lib/tenders/trust.tsx`, `frontend-trader/components/tenders/trust.tsx`, `frontend-client/app/technicians/_ui/trust.tsx`, `frontend-admin/lib/trust.ts`
- Base UI kit (`components/ui/*`, 26 files in client: button, card, dialog, input, select, tabs ...) re-created per app

Four-way sync enforced by a test instead of by code: the analytics event list in `frontend-client|trader|admin/lib/analytics/usage.tsx` and `mobile/packages/core/src/analytics.ts` must equal `CLIENT_EVENT_NAMES` from `backend/src/analytics/event-catalogue.ts` (`backend/src/analytics/event-catalogue.spec.ts`, lines ~120-132). This is the template for the whole approach: a generated or copied artifact plus a CI check that fails on drift.

Mobile: `mobile/packages/core/src/api/*` (e.g. `used.ts`) re-declare the same server DTOs a fifth time; `mobile/packages/core/src/i18n/*` is a separate i18n engine.

## 3. Options and trade-offs

### A. Build context = repo root (true npm workspaces)
Change `context: .` + `dockerfile: frontend-x/Dockerfile` in `deploy.yml` and all compose files; Dockerfiles `COPY packages ./packages`; root workspaces and one lockfile.
- Pro: the textbook monorepo; imports are normal package imports; one install.
- Con: every Dockerfile, the deploy workflow, compose (dev/staging/test), the per-app lockfiles and `plan.sh` change in one go; the context becomes the whole repo (catalog data, docs, PDFs: hundreds of MB unless a strict `.dockerignore` is written); the per-app `--legacy-peer-deps` installs have to be reconciled into one lockfile; mobile has no lockfile at all. A mistake breaks production deploys, and the deploy path can only be tested by deploying. Highest risk, highest cost.

### B. Publish packages to a registry (GHCR npm)
- Pro: per-app contexts stay untouched; versioned.
- Con: a release process, tokens in Docker builds, version-bump friction for what is one team and one repo. Overkill.

### C. Source of truth in the repo, committed copy inside each app, drift checked by CI (recommended)
Packages live in `packages/<name>/` (or `shared/`). A small script copies/generates the needed files into each consumer at a fixed path (e.g. `frontend-client/lib/generated/api-types.ts`, `frontend-client/lib/shared/ui/*`, `mobile/packages/core/src/generated/*`). The copies are committed. CI re-runs the sync and fails if `git diff` is non-empty, exactly like the analytics catalogue spec does today.
- Pro: Docker contexts, Dockerfiles, lockfiles, compose and deploy.yml are unchanged. `plan.sh` keeps working because the committed copy sits inside the app folder, so a shared change shows up as a change under each affected app and rebuilds exactly those apps. Reviewable diffs. Zero new dependencies for the pipeline. Can be adopted one package at a time and reverted per package.
- Con: duplicated bytes in git (but generated and gated, so they cannot drift silently); a contributor must run the sync before committing (CI tells them how); editing the copy by hand is a mistake (mark files `// GENERATED, edit packages/...` and let the check fail).

Recommendation: C. It captures the real benefit (one source, no silent drift) at the lowest risk, and does not close the door on A: if the owner later wants real workspaces, the `packages/` layout already matches and only the sync step is replaced by a workspace dependency plus the Docker-context change.

## 4. Target layout (approach C)

```
packages/
  api-types/        # generated: openapi.json -> types.ts   (pure TS, no deps)
  tokens/           # design tokens: colors, spacing, radii, Arabic font stacks, as JSON + generated CSS vars + RN theme object
  i18n/             # shared key sets (common words, statuses, errors) ar first; plain TS objects
  ui-web/           # React components used by the 3 Next apps (kit, TrustCard, used-market kit); Tailwind class based
  (scripts/sync-shared.mjs at the repo root copies each package into its consumers; --check verifies)
  used-market/ monitoring/ usage-events/   # already migrated
```

Why not reuse `shared/`: its name and `@elevator-ecommerce/shared` package imply a published/workspace package that nothing uses. It is removed (step 1 done); `packages/` is the only home.

Consumers:

| Package | frontend-client / trader / admin | mobile |
| --- | --- | --- |
| api-types | `lib/generated/api-types.ts` (types only, imported by `lib/api/client.ts`) | `mobile/packages/core/src/generated/api-types.ts` |
| tokens | `lib/generated/tokens.css` imported by `globals.css` | `mobile/packages/core/src/ui/tokens.generated.ts` |
| i18n | `lib/generated/i18n-common.ts` | `mobile/packages/core/src/i18n/common.generated.ts` |
| ui-web | `components/shared/*` (client + trader first, admin after) | not applicable (React Native has its own `ui/`) |

The sync config is a table of `package file -> [consumer paths]`, so adding a consumer is one line. Generated files carry a header with source path and a content hash.

## 5. CI changes

Done: a `Shared packages in sync` step (setup-node + `node scripts/sync-shared.mjs --check`) inside the existing lightweight `Deploy scripts` job, so branch protection is unchanged. No OpenAPI gate yet (section 6). The Existing `frontend` and `mobile` jobs already typecheck the copies as part of the normal build, so a bad copy fails there too.

No changes to `deploy.yml`, Dockerfiles, compose or `plan.sh` for approach C.

## 6. OpenAPI to types: pilot and its limits

Pilot delivered:
- `backend/scripts/generate-openapi.ts` builds the Swagger document from the real module graph with no database (`NestFactory.create` without `init()`; throwaway env values; nothing connects) and writes sorted-key JSON to `backend/dist-openapi/openapi.json` (gitignored). Run it with `npm run openapi:generate` (686 paths, 788 operations, 285 schemas, about 770 KB).
- Deliberately NOT committed and NOT gated in CI: every backend PR would have to regenerate a 770 KB file (constant merge conflicts), and with untyped responses consumers gain nothing yet. API types come later, after response DTOs exist (migration step 2).

Important limit found: only 3 backend files carry `@ApiProperty` and the Nest Swagger CLI plugin is not enabled in `backend/nest-cli.json`. So today the spec has 274 operations with request bodies but zero typed responses. Generated types would type requests only; every response would be `unknown`. Making responses useful needs one of:
1. Enable the `@nestjs/swagger` plugin in `nest-cli.json` (`"plugins": ["@nestjs/swagger"]`). It infers DTO schemas from class fields at compile time. It changes the build pipeline, so it is an owner decision, and `ts-node --transpile-only` will not apply it: the generator must then run against `nest build` output (`node dist/...`) instead of ts-node.
2. Add `@ApiOkResponse({ type: XxxResponseDto })` to controllers, which requires response DTO classes (many handlers return Prisma objects or ad-hoc shapes). Realistically module by module, starting with money, orders and used-market.

Types generation (later; needs `openapi-typescript` as a dev dependency): `npx openapi-typescript backend/dist-openapi/openapi.json -o packages/api-types/types.ts`, then the sync copies it into consumers. At that point the freshness gate (generate and compare) can be added, once the spec is worth gating.

## 7. Migration order (each step is its own PR, independently revertable)

1. DONE: plan, `packages/` + `scripts/sync-shared.mjs --check` in CI, dead `shared/` and `@shared/*` aliases removed, first migrations (used-market kit, monitoring, analytics event names).
2. api-types: decide the response-typing route (section 6), add openapi-typescript, generate, sync into the 3 Next apps and mobile core. Migrate one module's client calls (used-market, 100% duplicated already) to the generated types.
3. i18n common keys + tokens: tokens first (pure data, lowest risk), then common Arabic strings. This also unblocks the Arabic cleanup item (master plan item 8).
4. ui-web: move the byte-identical used-market kit and `lib/used/*` from client+trader into `packages/ui-web`, synced to both. Then TrustCard variants, then base `components/ui/*`. Gate each move with `next build` for all three apps (existing `frontend` CI job).
5. DONE: analytics event names live in `packages/usage-events`, copied to 3 apps + mobile core; the backend spec now checks the single source against `CLIENT_EVENT_NAMES` (kept, since the sync cannot see the backend catalogue).
6. Reassess approach A only if more than ~10 packages or real cross-package dependencies appear.

## 8. What needs the owner or CI to accept

- Whether to enable the Swagger CLI plugin (or commit to `@ApiOkResponse` DTOs); without one of them the generated client types responses as `unknown`.
- Adding `openapi-typescript` as a dev dependency when API types start.
- Nothing here touches Dockerfiles, compose files, `deploy.yml` or `plan.sh`. Note the used-market kit and monitoring changes ship to client/trader/admin images on the next deploy (header comment only; file contents otherwise identical).
