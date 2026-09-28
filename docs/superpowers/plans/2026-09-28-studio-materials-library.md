# Studio Materials & References Library Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Procedural material engine, a large materials/ceiling/reference library, a studio material browser, 3D reference thumbnails and admin control, as described in the spec.

**Architecture:** Pure generators write pixel buffers in `frontend-client/lib/cabin/materials-gen/` (testable in node), and browser wrappers turn them into three.js textures and swatches. The appearance contract in `CabinOption.specs` gains `category/procedural/tileMm/ceilingPattern/tags`. The backend seeder grows the library, and a new admin endpoint turns a share link into a reference.

**Spec:** `docs/superpowers/specs/2026-09-28-studio-materials-library-design.md` (read it first).

## Global Constraints
- Worktree `.claude/worktrees/studio-2`, branch `feature/studio-doors-watermark-home`. Never push. Stage explicit paths. Never commit `frontend-client/AGENTS.md` or `CLAUDE.md`. Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- UI rules: Montra tokens only; light and dark; Arabic-first RTL; numbers `dir=ltr`; strings go through `lib/cabin/studio-i18n.ts` (en + ar, Egyptian professional Arabic).
- No FWARSNA photos, codes or copy. Use generic market names only.
- Validation stays strict: hex only; URLs same-origin or https only; numbers clamped.
- **Seeder rule:** idempotent; never undo admin curation; validate everything before the first write; prices are create-only.
- **Backend e2e** runs only with `E2E_DATABASE_URL=mysql://root:<pw>@127.0.0.1:3307/montra_test_studio`. Take the password from `backend/.env.test` and swap the DB name for `montra_test_studio`. Needs the `montra-mysql-test` container up; if Docker is down, say so and run the unit tests only.
- **Browser checks** follow `/private/tmp/claude-501/studio2/brief.md` (ports 3014/4522; mocked API if MySQL is down; stop only your own PIDs; never pkill).

## Review Focus
1. Generator determinism and tiling: a seam or a different pattern per load would look broken and would break "the factory sees the same thing".
2. Performance: generating 30+ 1024² textures must not freeze the UI. Generate lazily per visible swatch, at small sizes (128²) for swatches and 512² for 3D, cached, off the main thread where cheap (`requestIdleCallback` batching is enough).
3. Appearance precedence and legacy options: old options without the new keys still render.
4. The from-shared endpoint: admin-only, validated, and must not leak or copy the owner's personal data.
5. The seeder must not undo admin edits and must keep every reference quotable.

---

### Task C1: Procedural generators (pure)
**Files:** create `frontend-client/lib/cabin/materials-gen/{prng.ts,noise.ts,families.ts,index.ts}` and tests.

**Interface:**
```ts
type Family = 'MARBLE'|'GRANITE'|'TRAVERTINE'|'WOOD'|'BRUSHED_METAL'|'PATTERN_METAL'|'SOLID'|'FABRIC'|'LEATHER'|'GLASS';
interface ProceduralSpec { family: Family; params?: Record<string, unknown>; seed?: number }
interface Generated { size: number; albedo: Uint8ClampedArray; roughness: number; metalness: number; transparent?: number }
export function normalizeProcedural(input: unknown): ProceduralSpec | null; // clamps and defaults every param; null when the input is invalid
export function generate(spec: ProceduralSpec, size: number): Generated;   // deterministic, seamless tiling
export function specHash(spec: ProceduralSpec): string;
```
Uses periodic value/simplex noise so textures tile.

**Tests:**
- Same spec gives an identical buffer hash.
- A different seed gives a different buffer.
- Clamping works.
- Left and right columns are nearly equal (tiling).
- Every family produces non-uniform output.
- `normalizeProcedural` rejects unknown families and bad hex values.

### Task C2: Ceiling patterns (pure)
**Files:** `frontend-client/lib/cabin/ceiling-patterns.ts` and a test.

**Interface:**
- `CEILING_PATTERNS: { id: string; name: string; nameAr: string; path(): string }[]` with 24 original patterns in a unit square (0..1).
- `ceilingPatternById(id)`.

**Tests:** path strings parse, and their coordinates lie within [0, 1].

### Task C3: Appearance and 3D/swatch integration
**Files:** `lib/cabin/appearance.ts`, a new `lib/cabin/materials-gen/browser.ts` (texture and swatch cache, idle batching), `components/cabin/Cabin3DView.tsx`, `components/studio/panels/OptionSwatchGrid.tsx`, the home showcase if it uses `appearanceOf`.

**What changes:**
- `Appearance` gains `procedural?`, `tileMm?`, `category?` and `ceilingPattern?`.
- Precedence: `textureUrl`, then `procedural`, then legacy.
- The 3D view uses the generated `CanvasTexture`, whose repeat derives from `tileMm`.
- The ceiling uses the pattern as an alpha mask, with an emissive backlight when `lit`.
- Swatches show the generated preview.

**Tests:** precedence, legacy fallback and validation.

### Task C4: Backend seed library and references
**Files:** `backend/prisma/seed-cabin-library.ts` (new; reuse the helpers and median pricing from `seed-cabin-studio.ts` by extracting shared helpers into a small module if needed), a `package.json` script, and e2e coverage in `backend/test/e2e/cabin-studio.e2e-spec.ts`.

**Content:**
- About 30 floors, about 25 walls, 24 ceiling patterns plus flat types, and a few handrail and lighting options. Each carries `specs.category`, `procedural`, `colorHex`, `tags` and `tileMm`.
- About 20 new references, for about 35 in total. They must be buildable within the demo pricing bounds, and each passes `designProblem`.
- Every reference gets an e2e quote.

**Seeder rules:** idempotent; curation-safe; create-only prices; validate before the first write.

### Task C5: Studio material browser
**Files:**
- `components/studio/panels/MaterialBrowser.tsx` (new), used by FinishPanel and AccessoriesPanel.
- `lib/cabin/color-family.ts` (pure, tested).
- A favourites store (localStorage, wrapped in try/catch).
- i18n keys.

**Features:** category tabs, search (localized name and tags), colour chips, favourites, and paging past 40 items. Keyboard and RTL friendly, and the existing radio semantics are kept.

### Task C6: 3D reference thumbnails
**Files:** `components/cabin/ReferenceThumbnail.tsx` (new; a shared offscreen renderer with a queue, drawing only when visible), `ReferenceGrid.tsx`.

**Behaviour:** caches in memory and in Cache Storage, keyed by model id and `updatedAt`. `heroImage` wins. Falls back to the plan outline when WebGL is unavailable.

### Task C7: Admin control + material lab + from-shared
**Backend:**
- `POST /admin/cabin/models/from-shared/:token`, admin only, taking `{code, name, nameAr?, styleCode?, isFeatured?}`.
- Copies type, dimensions, doors, COP, load and options from the shared design.
- Validates with `designProblem`.
- Rejects duplicate codes with 409.
- Covered by an e2e test.

**Client:** `/studio/material-lab?spec=<base64url>` renders the swatch and a lit 3D sample panel, and is noindexed.

**Admin cabin-catalog page:**
- Procedural editor (family select, parameter inputs, seed, "Preview in lab" link built from `NEXT_PUBLIC_CLIENT_URL` or the existing client URL env var).
- Photo upload through the existing `uploadImage`, which sets `textureUrl` and `tileMm`, plus a remove action.
- An "unpriced" badge.
- A "Create reference from share link" dialog.

### Task C8: Verification + Playwright
- Extend `e2e/tests/cabin-studio.spec.ts` to cover browser filters and search, a thumbnail canvas or image rendering, and the material lab rendering.
- Run everything:
  - client tsc and vitest
  - admin and trader tsc
  - backend tsc and `jest src/cabin`
  - e2e on the private DB, if Docker is up
  - Playwright
- Update the DEPLOY runbook section for `node dist/prisma/seed-cabin-library.js`.
