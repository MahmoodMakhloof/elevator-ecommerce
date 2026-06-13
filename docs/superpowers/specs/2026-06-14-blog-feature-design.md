# Blog Feature — Design Spec

**Date:** 2026-06-14
**Branch:** `feature/blog`
**Status:** Approved (pending spec review)

## Goal

Let admins create, edit, and manage bilingual (Arabic + English) blog posts with a
rich-text body from the admin dashboard, and let visitors browse and read published
posts on the client website. The feature follows the existing banners/categories
content-module pattern across the NestJS+Prisma backend, the Next.js admin dashboard,
and the Next.js client storefront.

## Confirmed decisions

- **Rich text body:** WYSIWYG editor (**Tiptap**) in the admin, stored as sanitized HTML.
- **Language:** Bilingual per post — base fields required, `*Ar` fields optional, matching
  the existing `field`/`fieldAr` convention (banners, categories). Client renders the
  active-locale field with fallback to the base field.
- **Organization:** Dedicated **`BlogCategory`** model (its own small admin CRUD) + a
  per-post `isFeatured` flag.
- **Extra fields:** featured/cover image + excerpt, author byline, SEO meta, and
  draft/publish status with a publish date.
- **Client route base:** `/blog`.

## Out of scope (YAGNI)

Comments, freeform tags, like/view counters, future-dated auto-publish (cron), RSS feed,
multi-author accounts. `publishedAt` is a manually-set/editable timestamp, not a scheduler.

---

## 1. Data model (Prisma — `backend/prisma/schema.prisma`, MySQL)

Conventions reused from `Banner`/`Category`: UUID primary keys, `field`+`fieldAr`
bilingual pairs, `slug @unique`, `order`/`isActive`, `createdAt`/`updatedAt`, `@@map`
to snake_case table names, indexes on filter columns.

```prisma
enum BlogStatus {
  DRAFT
  PUBLISHED
}

model BlogCategory {
  id        String     @id @default(uuid())
  name      String
  nameAr    String?
  slug      String     @unique
  order     Int        @default(0)
  isActive  Boolean    @default(true)
  createdAt DateTime   @default(now())
  updatedAt DateTime   @updatedAt
  posts     BlogPost[]

  @@index([slug])
  @@index([isActive])
  @@map("blog_categories")
}

model BlogPost {
  id                String        @id @default(uuid())
  slug              String        @unique

  // Bilingual text (base required, *Ar optional)
  title             String
  titleAr           String?
  excerpt           String?       @db.Text
  excerptAr         String?       @db.Text
  content           String        @db.LongText  // sanitized WYSIWYG HTML (base)
  contentAr         String?       @db.LongText  // sanitized WYSIWYG HTML (Arabic)

  // Media
  coverImage        String?                      // URL from /upload/image

  // Meta / SEO
  author            String?
  metaTitle         String?
  metaTitleAr       String?
  metaDescription   String?       @db.Text
  metaDescriptionAr String?       @db.Text

  // Taxonomy
  categoryId        String?
  category          BlogCategory? @relation(fields: [categoryId], references: [id])
  isFeatured        Boolean       @default(false)

  // Publishing
  status            BlogStatus    @default(DRAFT)
  publishedAt       DateTime?

  createdAt         DateTime      @default(now())
  updatedAt         DateTime      @updatedAt

  @@index([status])
  @@index([slug])
  @@index([categoryId])
  @@index([isFeatured])
  @@index([publishedAt])
  @@map("blog_posts")
}
```

A Prisma migration is generated for both tables. (Local dev: MySQL in Docker per
project setup; migration gotchas noted in project memory.)

---

## 2. Backend module (`backend/src/blogs/`)

Standard NestJS module mirroring `banners` — `blogs.controller.ts`, `blogs.service.ts`,
`blogs.module.ts`, and a `dto/` folder. `BlogsModule` imports `PrismaModule` and is
registered in `app.module.ts`. Images reuse the existing JWT-protected `/upload/image`
endpoint (no new upload code).

### Endpoints

Public (no auth) — PUBLISHED posts only:

- `GET /blog-posts` — paginated list; query: `categorySlug?`, `featured?`, `page?`, `limit?`;
  ordered by `publishedAt` desc.
- `GET /blog-posts/slug/:slug` — single published post by slug (client detail page).
- `GET /blog-categories` — active categories (for filter chips).

Admin (`@UseGuards(JwtAuthGuard, RolesGuard)` + `@Roles('ADMIN')` + `@ApiBearerAuth()`) —
all statuses:

- `GET /blog-posts/admin` — paginated list incl. drafts (filters: status, category).
- `GET /blog-posts/admin/:id` — fetch one by id for editing.
- `POST /blog-posts` — create.
- `PATCH /blog-posts/:id` — update.
- `DELETE /blog-posts/:id` — delete (returns `{ message: '...deleted successfully' }`).
- `POST /blog-categories`, `PATCH /blog-categories/:id`, `DELETE /blog-categories/:id`,
  and an admin list `GET /blog-categories/admin`.

### DTOs (class-validator + Swagger, like banners)

- `CreateBlogPostDto` — `title` (required), `titleAr?`, `excerpt?`, `excerptAr?`,
  `content` (required), `contentAr?`, `coverImage?`, `author?`, `metaTitle?`,
  `metaTitleAr?`, `metaDescription?`, `metaDescriptionAr?`, `categoryId?`,
  `isFeatured?`, `status?` (enum), `slug?` (auto-generated if omitted), `publishedAt?`.
- `UpdateBlogPostDto` — partial of create.
- `CreateBlogCategoryDto` / `UpdateBlogCategoryDto` — `name`, `nameAr?`, `slug?`,
  `order?`, `isActive?`.

### Service logic

- **Slug:** auto-generate from `title` (lowercase, hyphenated, ASCII) when `slug` not
  provided; guarantee uniqueness by appending `-2`, `-3`, … on collision. Same for
  category slugs.
- **HTML sanitization:** on create/update, run `content` and `contentAr` through
  `sanitize-html` (new backend dependency) with an allowlist: `p, h2, h3, h4, strong,
  em, u, s, ul, ol, li, a, img, blockquote, code, pre, br, hr, figure, figcaption`;
  allowed attrs: `a[href,title,target,rel]`, `img[src,alt,title]`; force
  `rel="noopener noreferrer"` and restrict `img src` / `a href` to http(s) and relative
  URLs. Store the sanitized output (primary XSS defense; authoring is admin-only).
- **Publishing:** when status transitions to `PUBLISHED` and `publishedAt` is null, set
  `publishedAt = now()`. Allow manual override of `publishedAt`.
- Throw `NotFoundException` for missing records; public reads 404 on non-published.

---

## 3. Admin dashboard (`frontend-admin/`)

### Pages (`app/dashboard/`)

- `blogs/page.tsx` — list (table/cards) with status badge, featured badge, category
  name, cover thumbnail; actions: edit, delete, toggle publish.
- `blogs/new/page.tsx` and `blogs/[id]/edit/page.tsx` — shared form (react-hook-form +
  zod) with:
  - **EN / العربية language tabs**, each tab containing title, excerpt, and the
    rich-text body editor.
  - Cover image upload with preview (via `/upload/image`).
  - Category `<Select>`, author input, `isFeatured` checkbox.
  - Status (DRAFT/PUBLISHED) + publish date.
  - Collapsible **SEO** section (meta title/description, bilingual).
  - Slug field (auto-filled from title, manually editable).
- `blog-categories/page.tsx` (+ `new` / `[id]/edit`) — minimal CRUD identical to the
  existing category management pattern.

### Components & API

- `components/editor/RichTextEditor.tsx` — Tiptap (`@tiptap/react`,
  `@tiptap/starter-kit`, `@tiptap/extension-link`, `@tiptap/extension-image`) with a
  toolbar: bold, italic, H2/H3, bullet/ordered lists, link, and **image upload** (calls
  `/upload/image`, inserts returned URL). Emits HTML; controlled value bound to the form.
- `lib/api/client.ts` — `getBlogPosts`, `getBlogPost`, `getAdminBlogPosts`,
  `createBlogPost`, `updateBlogPost`, `deleteBlogPost`, plus `getBlogCategories`,
  `createBlogCategory`, `updateBlogCategory`, `deleteBlogCategory`.
- `lib/types` — `Blog`, `BlogCategory`, `BlogStatus` interfaces.
- Sidebar/nav: add **Blog** (and Blog Categories) entries.

---

## 4. Client website (`frontend-client/`)

Server-rendered for SEO (fetching from the backend API server-side, unlike the
client-fetched categories page).

### Pages (`app/blog/`)

- `blog/page.tsx` — hub: featured post(s) highlight + responsive `BlogCard` grid,
  category-filter chips, pagination. `generateMetadata` for the hub (bilingual title/desc).
- `blog/[slug]/page.tsx` — article: cover image, title, author, publish date, sanitized
  HTML body inside a styled "prose" container, **Article JSON-LD** (reusing the guides'
  `GuideJsonLd` approach), and per-post `generateMetadata` derived from the SEO meta
  fields (with canonical URL).

### Components, i18n, SEO

- `components/blog/` — `BlogCard`, `BlogGrid`, `BlogArticle` (renders cleaned HTML via
  `dangerouslySetInnerHTML` with prose/typography styling; add `@tailwindcss/typography`
  if not already present, else hand-styled prose classes).
- `lib/i18n/translations.ts` — add `blog.*` and `nav.blog` strings (ar + en).
- `components/layout/Header.tsx` + `Footer.tsx` — add Blog nav link.
- `app/sitemap.ts` — include published post URLs.
- Bilingual rendering helper: `locale === 'ar' ? (p.titleAr || p.title) : p.title`,
  applied to title/excerpt/content/meta. RTL via existing locale `dir` handling.

---

## 5. Security & SEO summary

- HTML sanitized server-side before storage (primary defense); client renders
  already-clean HTML. External links get `rel="noopener noreferrer"`; image/link URLs
  restricted to http(s)/relative.
- Per-post meta tags + canonical + Article JSON-LD; drafts never served publicly
  (public endpoints filter `status = PUBLISHED`).

---

## 6. Testing

Follows the existing framework (unit + e2e against real MySQL).

- **Backend unit (`blogs.service.spec.ts`):** create/find/update/delete; slug
  auto-generation and uniqueness; sanitization strips `<script>`/`onclick`; publish sets
  `publishedAt`; `findAll` returns published only.
- **Backend e2e:** admin-guard enforcement (401/403 for non-admin writes); public list
  and slug endpoints expose only PUBLISHED; full flow create → publish → fetch-by-slug;
  category CRUD + filtering.
- Manual smoke: admin create with images + bilingual content; client hub + article
  render in both locales.

---

## 7. Build sequence

1. Prisma models + migration.
2. Backend `blogs` module (DTOs, service w/ slug + sanitization, controller) + register +
   `sanitize-html` dep + tests.
3. Admin: Tiptap editor component + Tiptap deps; API client + types; blog list/new/edit
   pages; blog-categories CRUD; nav.
4. Client: API methods/types; `/blog` hub + `/blog/[slug]` article; components; i18n;
   nav links; sitemap; JSON-LD; typography styling.
5. Verify: migrations, unit + e2e, manual smoke in both locales.

## New dependencies

- Backend: `sanitize-html` (+ `@types/sanitize-html`).
- Admin: `@tiptap/react`, `@tiptap/starter-kit`, `@tiptap/extension-link`,
  `@tiptap/extension-image`.
- Client: `@tailwindcss/typography` (only if not already configured).
