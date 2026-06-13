# Blog Feature Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Admin-managed bilingual blog — admins create/edit rich-text posts in the dashboard; visitors browse and read published posts on the client site.

**Architecture:** New NestJS `blogs` module (Prisma `BlogPost` + `BlogCategory`, MySQL) following the existing `banners` pattern, with public (PUBLISHED-only) and ADMIN-guarded endpoints and server-side HTML sanitization. Admin dashboard gets CRUD pages + a Tiptap WYSIWYG editor. Client gets server-rendered `/blog` hub + `/blog/[slug]` article pages with SEO metadata + JSON-LD.

**Tech Stack:** NestJS, Prisma (MySQL), class-validator, Next.js (App Router), react-hook-form + zod, Tiptap, sanitize-html, Tailwind.

Spec: `docs/superpowers/specs/2026-06-14-blog-feature-design.md`

---

## Phase 1 — Backend

### Task 1: Prisma models + migration

**Files:**
- Modify: `backend/prisma/schema.prisma`

- [ ] **Step 1: Add enum + models** (place near the `Banner` model)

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
  title             String
  titleAr           String?
  excerpt           String?       @db.Text
  excerptAr         String?       @db.Text
  content           String        @db.LongText
  contentAr         String?       @db.LongText
  coverImage        String?
  author            String?
  metaTitle         String?
  metaTitleAr       String?
  metaDescription   String?       @db.Text
  metaDescriptionAr String?       @db.Text
  categoryId        String?
  category          BlogCategory? @relation(fields: [categoryId], references: [id])
  isFeatured        Boolean       @default(false)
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

- [ ] **Step 2: Create migration**

Run: `cd backend && npx prisma migrate dev --name add_blog`
Expected: migration created, `blog_posts` + `blog_categories` tables, Prisma client regenerated.

- [ ] **Step 3: Commit**

```bash
git add backend/prisma && git commit -m "feat(blog): add BlogPost + BlogCategory schema and migration"
```

---

### Task 2: Slug + sanitization helpers

**Files:**
- Create: `backend/src/blogs/blog-content.util.ts`
- Test: `backend/src/blogs/blog-content.util.spec.ts`
- Add dep: `sanitize-html`, `@types/sanitize-html`

- [ ] **Step 1: Add dependency**

Run: `cd backend && npm install sanitize-html && npm install -D @types/sanitize-html`

- [ ] **Step 2: Write failing test** (`blog-content.util.spec.ts`)

```ts
import { slugify, sanitizeBlogHtml } from './blog-content.util';

describe('slugify', () => {
  it('lowercases, hyphenates, strips punctuation', () => {
    expect(slugify('Elevator Door Faults!')).toBe('elevator-door-faults');
  });
  it('falls back when empty', () => {
    expect(slugify('—؟')).toMatch(/^post(-|$)/);
  });
});

describe('sanitizeBlogHtml', () => {
  it('strips script tags and on* handlers', () => {
    const dirty = '<p onclick="x()">hi</p><script>alert(1)</script>';
    const clean = sanitizeBlogHtml(dirty);
    expect(clean).toContain('hi');
    expect(clean).not.toContain('script');
    expect(clean).not.toContain('onclick');
  });
  it('keeps allowed formatting and forces rel on links', () => {
    const clean = sanitizeBlogHtml('<h2>T</h2><a href="https://x.com">l</a>');
    expect(clean).toContain('<h2>');
    expect(clean).toContain('rel="noopener noreferrer"');
  });
  it('drops javascript: urls', () => {
    expect(sanitizeBlogHtml('<a href="javascript:alert(1)">x</a>')).not.toContain('javascript:');
  });
});
```

- [ ] **Step 3: Run test, expect FAIL** — Run: `cd backend && npx jest blog-content.util` → module not found.

- [ ] **Step 4: Implement** (`blog-content.util.ts`)

```ts
import sanitizeHtml from 'sanitize-html';

export function slugify(input: string): string {
  const base = (input || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return base || 'post';
}

export function sanitizeBlogHtml(html: string): string {
  if (!html) return '';
  return sanitizeHtml(html, {
    allowedTags: [
      'p', 'h2', 'h3', 'h4', 'strong', 'em', 'u', 's', 'ul', 'ol', 'li',
      'a', 'img', 'blockquote', 'code', 'pre', 'br', 'hr', 'figure', 'figcaption',
    ],
    allowedAttributes: {
      a: ['href', 'title', 'target', 'rel'],
      img: ['src', 'alt', 'title'],
    },
    allowedSchemes: ['http', 'https', 'mailto'],
    allowedSchemesByTag: { img: ['http', 'https'] },
    transformTags: {
      a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer' }),
    },
  });
}
```

- [ ] **Step 5: Run test, expect PASS.** Commit:

```bash
git add backend/src/blogs backend/package.json backend/package-lock.json
git commit -m "feat(blog): slugify + HTML sanitization helpers"
```

---

### Task 3: DTOs

**Files:**
- Create: `backend/src/blogs/dto/create-blog-post.dto.ts`, `update-blog-post.dto.ts`, `create-blog-category.dto.ts`, `update-blog-category.dto.ts`

- [ ] **Step 1: `create-blog-post.dto.ts`**

```ts
import {
  IsString, IsOptional, IsBoolean, IsEnum, IsDateString,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BlogStatus } from '@prisma/client';

export class CreateBlogPostDto {
  @ApiProperty() @IsString() title: string;
  @ApiPropertyOptional() @IsOptional() @IsString() titleAr?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() slug?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() excerpt?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() excerptAr?: string;
  @ApiProperty() @IsString() content: string;
  @ApiPropertyOptional() @IsOptional() @IsString() contentAr?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() coverImage?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() author?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() metaTitle?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() metaTitleAr?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() metaDescription?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() metaDescriptionAr?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() categoryId?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isFeatured?: boolean;
  @ApiPropertyOptional({ enum: BlogStatus }) @IsOptional() @IsEnum(BlogStatus) status?: BlogStatus;
  @ApiPropertyOptional() @IsOptional() @IsDateString() publishedAt?: string;
}
```

- [ ] **Step 2: `update-blog-post.dto.ts`**

```ts
import { PartialType } from '@nestjs/swagger';
import { CreateBlogPostDto } from './create-blog-post.dto';
export class UpdateBlogPostDto extends PartialType(CreateBlogPostDto) {}
```

- [ ] **Step 3: `create-blog-category.dto.ts`**

```ts
import { IsString, IsOptional, IsInt, IsBoolean } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateBlogCategoryDto {
  @ApiProperty() @IsString() name: string;
  @ApiPropertyOptional() @IsOptional() @IsString() nameAr?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() slug?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() order?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}
```

- [ ] **Step 4: `update-blog-category.dto.ts`**

```ts
import { PartialType } from '@nestjs/swagger';
import { CreateBlogCategoryDto } from './create-blog-category.dto';
export class UpdateBlogCategoryDto extends PartialType(CreateBlogCategoryDto) {}
```

---

### Task 4: BlogsService (TDD)

**Files:**
- Create: `backend/src/blogs/blogs.service.ts`
- Test: `backend/src/blogs/blogs.service.spec.ts`

Service responsibilities: posts CRUD, category CRUD, unique-slug generation, sanitize content on write, set `publishedAt` on first publish, public reads filtered to PUBLISHED.

- [ ] **Step 1: Write failing spec** — mock PrismaService (`blogPost` + `blogCategory` with create/findMany/findUnique/findFirst/update/delete). Cover:
  - `create` generates slug from title when absent and sanitizes content.
  - `create` with `status: PUBLISHED` sets `publishedAt`.
  - `findAllPublic` queries `where.status = 'PUBLISHED'`.
  - `findBySlugPublic` throws NotFound when missing/draft.
  - `remove` returns `{ message: 'Blog post deleted successfully' }`.

Use the existing `banners.service.spec.ts` mocking style.

- [ ] **Step 2: Run, expect FAIL.** Run: `cd backend && npx jest blogs.service`

- [ ] **Step 3: Implement service**

```ts
import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, BlogStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateBlogPostDto } from './dto/create-blog-post.dto';
import { UpdateBlogPostDto } from './dto/update-blog-post.dto';
import { CreateBlogCategoryDto } from './dto/create-blog-category.dto';
import { UpdateBlogCategoryDto } from './dto/update-blog-category.dto';
import { slugify, sanitizeBlogHtml } from './blog-content.util';

@Injectable()
export class BlogsService {
  constructor(private prisma: PrismaService) {}

  // ---- slug helper ----
  private async uniqueSlug(
    model: 'blogPost' | 'blogCategory',
    desired: string,
    ignoreId?: string,
  ): Promise<string> {
    const base = slugify(desired);
    let slug = base;
    let n = 1;
    // eslint-disable-next-line no-constant-condition
    while (true) {
      const existing = await (this.prisma[model] as any).findUnique({ where: { slug } });
      if (!existing || existing.id === ignoreId) return slug;
      n += 1;
      slug = `${base}-${n}`;
    }
  }

  // ---- posts ----
  async createPost(dto: CreateBlogPostDto) {
    const slug = await this.uniqueSlug('blogPost', dto.slug || dto.title);
    const status = dto.status ?? BlogStatus.DRAFT;
    const publishedAt =
      dto.publishedAt
        ? new Date(dto.publishedAt)
        : status === BlogStatus.PUBLISHED
        ? new Date()
        : null;
    return this.prisma.blogPost.create({
      data: {
        slug,
        title: dto.title,
        titleAr: dto.titleAr,
        excerpt: dto.excerpt,
        excerptAr: dto.excerptAr,
        content: sanitizeBlogHtml(dto.content),
        contentAr: dto.contentAr ? sanitizeBlogHtml(dto.contentAr) : null,
        coverImage: dto.coverImage,
        author: dto.author,
        metaTitle: dto.metaTitle,
        metaTitleAr: dto.metaTitleAr,
        metaDescription: dto.metaDescription,
        metaDescriptionAr: dto.metaDescriptionAr,
        categoryId: dto.categoryId || null,
        isFeatured: dto.isFeatured ?? false,
        status,
        publishedAt,
      },
      include: { category: true },
    });
  }

  async findAllPublic(params: { categorySlug?: string; featured?: boolean; page?: number; limit?: number }) {
    const page = Math.max(1, params.page || 1);
    const limit = Math.min(50, Math.max(1, params.limit || 9));
    const where: Prisma.BlogPostWhereInput = {
      status: BlogStatus.PUBLISHED,
      ...(params.featured ? { isFeatured: true } : {}),
      ...(params.categorySlug ? { category: { slug: params.categorySlug } } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.blogPost.findMany({
        where,
        include: { category: true },
        orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.blogPost.count({ where }),
    ]);
    return { items, total, page, limit, pages: Math.ceil(total / limit) };
  }

  async findBySlugPublic(slug: string) {
    const post = await this.prisma.blogPost.findFirst({
      where: { slug, status: BlogStatus.PUBLISHED },
      include: { category: true },
    });
    if (!post) throw new NotFoundException('Blog post not found');
    return post;
  }

  async findAllAdmin(params: { status?: BlogStatus; page?: number; limit?: number }) {
    const page = Math.max(1, params.page || 1);
    const limit = Math.min(100, Math.max(1, params.limit || 20));
    const where: Prisma.BlogPostWhereInput = params.status ? { status: params.status } : {};
    const [items, total] = await Promise.all([
      this.prisma.blogPost.findMany({
        where,
        include: { category: true },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.blogPost.count({ where }),
    ]);
    return { items, total, page, limit, pages: Math.ceil(total / limit) };
  }

  async findOneAdmin(id: string) {
    const post = await this.prisma.blogPost.findUnique({ where: { id }, include: { category: true } });
    if (!post) throw new NotFoundException('Blog post not found');
    return post;
  }

  async updatePost(id: string, dto: UpdateBlogPostDto) {
    const existing = await this.findOneAdmin(id);
    const data: Prisma.BlogPostUpdateInput = { ...dto } as any;
    delete (data as any).categoryId;
    if (dto.slug !== undefined || dto.title !== undefined) {
      data.slug = await this.uniqueSlug('blogPost', dto.slug || dto.title || existing.title, id);
    }
    if (dto.content !== undefined) data.content = sanitizeBlogHtml(dto.content);
    if (dto.contentAr !== undefined) data.contentAr = dto.contentAr ? sanitizeBlogHtml(dto.contentAr) : null;
    if (dto.categoryId !== undefined) {
      data.category = dto.categoryId ? { connect: { id: dto.categoryId } } : { disconnect: true };
    }
    if (dto.publishedAt !== undefined) {
      data.publishedAt = dto.publishedAt ? new Date(dto.publishedAt) : null;
    } else if (dto.status === BlogStatus.PUBLISHED && !existing.publishedAt) {
      data.publishedAt = new Date();
    }
    return this.prisma.blogPost.update({ where: { id }, data, include: { category: true } });
  }

  async removePost(id: string) {
    await this.findOneAdmin(id);
    await this.prisma.blogPost.delete({ where: { id } });
    return { message: 'Blog post deleted successfully' };
  }

  // ---- categories ----
  async createCategory(dto: CreateBlogCategoryDto) {
    const slug = await this.uniqueSlug('blogCategory', dto.slug || dto.name);
    return this.prisma.blogCategory.create({
      data: { name: dto.name, nameAr: dto.nameAr, slug, order: dto.order ?? 0, isActive: dto.isActive ?? true },
    });
  }

  async findCategories(activeOnly = false) {
    return this.prisma.blogCategory.findMany({
      where: activeOnly ? { isActive: true } : {},
      orderBy: [{ order: 'asc' }, { name: 'asc' }],
    });
  }

  async updateCategory(id: string, dto: UpdateBlogCategoryDto) {
    const existing = await this.prisma.blogCategory.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Blog category not found');
    const data: any = { ...dto };
    if (dto.slug !== undefined || dto.name !== undefined) {
      data.slug = await this.uniqueSlug('blogCategory', dto.slug || dto.name || existing.name, id);
    }
    return this.prisma.blogCategory.update({ where: { id }, data });
  }

  async removeCategory(id: string) {
    const existing = await this.prisma.blogCategory.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Blog category not found');
    await this.prisma.blogCategory.delete({ where: { id } });
    return { message: 'Blog category deleted successfully' };
  }
}
```

- [ ] **Step 4: Run spec, expect PASS.** Iterate until green.

- [ ] **Step 5: Commit** `feat(blog): BlogsService with slug + sanitize + publish logic`

---

### Task 5: Controller + module + registration

**Files:**
- Create: `backend/src/blogs/blogs.controller.ts`, `blogs.module.ts`
- Modify: `backend/src/app.module.ts`

- [ ] **Step 1: `blogs.controller.ts`**

```ts
import {
  Controller, Get, Post, Body, Patch, Param, Delete, Query, UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { BlogStatus } from '@prisma/client';
import { BlogsService } from './blogs.service';
import { CreateBlogPostDto } from './dto/create-blog-post.dto';
import { UpdateBlogPostDto } from './dto/update-blog-post.dto';
import { CreateBlogCategoryDto } from './dto/create-blog-category.dto';
import { UpdateBlogCategoryDto } from './dto/update-blog-category.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';

@ApiTags('blog')
@Controller()
export class BlogsController {
  constructor(private readonly blogs: BlogsService) {}

  // ---------- public ----------
  @Get('blog-posts')
  @ApiOperation({ summary: 'List published blog posts (public)' })
  @ApiQuery({ name: 'categorySlug', required: false })
  @ApiQuery({ name: 'featured', required: false, type: Boolean })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  listPublic(
    @Query('categorySlug') categorySlug?: string,
    @Query('featured') featured?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.blogs.findAllPublic({
      categorySlug,
      featured: featured === 'true',
      page: page ? +page : undefined,
      limit: limit ? +limit : undefined,
    });
  }

  @Get('blog-posts/slug/:slug')
  @ApiOperation({ summary: 'Get published post by slug (public)' })
  bySlug(@Param('slug') slug: string) {
    return this.blogs.findBySlugPublic(slug);
  }

  @Get('blog-categories')
  @ApiOperation({ summary: 'List active blog categories (public)' })
  publicCategories() {
    return this.blogs.findCategories(true);
  }

  // ---------- admin: posts ----------
  @Get('blog-posts/admin')
  @UseGuards(JwtAuthGuard, RolesGuard) @Roles('ADMIN') @ApiBearerAuth()
  @ApiOperation({ summary: 'List all posts (Admin)' })
  listAdmin(@Query('status') status?: BlogStatus, @Query('page') page?: string, @Query('limit') limit?: string) {
    return this.blogs.findAllAdmin({ status, page: page ? +page : undefined, limit: limit ? +limit : undefined });
  }

  @Get('blog-posts/admin/:id')
  @UseGuards(JwtAuthGuard, RolesGuard) @Roles('ADMIN') @ApiBearerAuth()
  getAdmin(@Param('id') id: string) { return this.blogs.findOneAdmin(id); }

  @Post('blog-posts')
  @UseGuards(JwtAuthGuard, RolesGuard) @Roles('ADMIN') @ApiBearerAuth()
  createPost(@Body() dto: CreateBlogPostDto) { return this.blogs.createPost(dto); }

  @Patch('blog-posts/:id')
  @UseGuards(JwtAuthGuard, RolesGuard) @Roles('ADMIN') @ApiBearerAuth()
  updatePost(@Param('id') id: string, @Body() dto: UpdateBlogPostDto) { return this.blogs.updatePost(id, dto); }

  @Delete('blog-posts/:id')
  @UseGuards(JwtAuthGuard, RolesGuard) @Roles('ADMIN') @ApiBearerAuth()
  removePost(@Param('id') id: string) { return this.blogs.removePost(id); }

  // ---------- admin: categories ----------
  @Get('blog-categories/admin')
  @UseGuards(JwtAuthGuard, RolesGuard) @Roles('ADMIN') @ApiBearerAuth()
  adminCategories() { return this.blogs.findCategories(false); }

  @Post('blog-categories')
  @UseGuards(JwtAuthGuard, RolesGuard) @Roles('ADMIN') @ApiBearerAuth()
  createCategory(@Body() dto: CreateBlogCategoryDto) { return this.blogs.createCategory(dto); }

  @Patch('blog-categories/:id')
  @UseGuards(JwtAuthGuard, RolesGuard) @Roles('ADMIN') @ApiBearerAuth()
  updateCategory(@Param('id') id: string, @Body() dto: UpdateBlogCategoryDto) { return this.blogs.updateCategory(id, dto); }

  @Delete('blog-categories/:id')
  @UseGuards(JwtAuthGuard, RolesGuard) @Roles('ADMIN') @ApiBearerAuth()
  removeCategory(@Param('id') id: string) { return this.blogs.removeCategory(id); }
}
```

> Note: declare specific routes (`blog-posts/admin`, `blog-posts/slug/:slug`) before any `:id`-style param route. Here public list uses `blog-posts` and detail uses `blog-posts/slug/:slug`, so there is no `:id` collision on the public side.

- [ ] **Step 2: `blogs.module.ts`** (mirror `banners.module.ts`)

```ts
import { Module } from '@nestjs/common';
import { BlogsService } from './blogs.service';
import { BlogsController } from './blogs.controller';
import { PrismaModule } from '../prisma/prisma.module';

@Module({
  imports: [PrismaModule],
  controllers: [BlogsController],
  providers: [BlogsService],
  exports: [BlogsService],
})
export class BlogsModule {}
```

- [ ] **Step 3: Register in `app.module.ts`** — add `import { BlogsModule } from './blogs/blogs.module';` and add `BlogsModule` to the `imports` array (next to `BannersModule`).

- [ ] **Step 4: Build check** — Run: `cd backend && npx tsc --noEmit` → no errors.

- [ ] **Step 5: Commit** `feat(blog): blogs controller + module wired into app`

---

### Task 6: Backend e2e tests

**Files:**
- Create: `backend/test/blog.e2e-spec.ts` (follow an existing e2e spec for app bootstrap + admin login helper)

- [ ] **Step 1: Write e2e** covering: non-admin POST `/blog-posts` → 401/403; admin create draft then publish; public `GET /blog-posts` excludes drafts; `GET /blog-posts/slug/:slug` returns published; category CRUD + `categorySlug` filter; sanitization (post content containing `<script>` comes back clean).

- [ ] **Step 2: Run** `cd backend && npm run test:e2e -- blog` → PASS (real MySQL test DB per project setup).

- [ ] **Step 3: Commit** `test(blog): e2e for auth, publish visibility, sanitization, categories`

---

## Phase 2 — Admin dashboard (`frontend-admin/`)

### Task 7: Tiptap deps + RichTextEditor component

**Files:**
- Create: `frontend-admin/components/editor/RichTextEditor.tsx`
- Add deps: `@tiptap/react @tiptap/starter-kit @tiptap/extension-link @tiptap/extension-image`

- [ ] **Step 1:** `cd frontend-admin && npm install @tiptap/react @tiptap/pm @tiptap/starter-kit @tiptap/extension-link @tiptap/extension-image`

- [ ] **Step 2: Implement editor** — controlled component: props `{ value: string; onChange: (html: string) => void; dir?: 'ltr' | 'rtl' }`. StarterKit (limit headings to H2-H4), Link, Image. Toolbar buttons: bold, italic, H2, H3, bullet list, ordered list, link (prompt URL), image (open file picker → `apiClient.uploadImage(file)` → `editor.chain().focus().setImage({ src: url }).run()`). Sync external `value` changes via `editor.commands.setContent`. Render `<EditorContent>` inside a bordered container with `prose` classes; set `editorProps.attributes.dir` from `dir`.

- [ ] **Step 3: Commit** `feat(admin): Tiptap RichTextEditor with image upload`

---

### Task 8: Admin API client + types

**Files:**
- Modify: `frontend-admin/lib/api/client.ts` (after the banner methods, ~line 595)
- Modify: `frontend-admin/lib/types/index.ts`

- [ ] **Step 1: Add types** `BlogStatus = 'DRAFT' | 'PUBLISHED'`, `BlogCategory`, `Blog` (all fields from schema, `category?: BlogCategory`).

- [ ] **Step 2: Add API methods** mirroring banner methods:

```ts
// Blog methods
async getBlogPostsAdmin(params?: { status?: string; page?: number; limit?: number }) {
  const response = await this.client.get("/blog-posts/admin", { params });
  return response.data;
}
async getBlogPost(id: string) {
  const response = await this.client.get(`/blog-posts/admin/${id}`);
  return response.data;
}
async createBlogPost(data: Record<string, unknown>) {
  const response = await this.client.post("/blog-posts", data);
  return response.data;
}
async updateBlogPost(id: string, data: Record<string, unknown>) {
  const response = await this.client.patch(`/blog-posts/${id}`, data);
  return response.data;
}
async deleteBlogPost(id: string) {
  const response = await this.client.delete(`/blog-posts/${id}`);
  return response.data;
}
async getBlogCategoriesAdmin() {
  const response = await this.client.get("/blog-categories/admin");
  return response.data;
}
async createBlogCategory(data: Record<string, unknown>) {
  const response = await this.client.post("/blog-categories", data);
  return response.data;
}
async updateBlogCategory(id: string, data: Record<string, unknown>) {
  const response = await this.client.patch(`/blog-categories/${id}`, data);
  return response.data;
}
async deleteBlogCategory(id: string) {
  const response = await this.client.delete(`/blog-categories/${id}`);
  return response.data;
}
```

- [ ] **Step 3: Commit** `feat(admin): blog API client methods + types`

---

### Task 9: Admin blog pages

**Files:**
- Create: `frontend-admin/app/dashboard/blogs/page.tsx` (list)
- Create: `frontend-admin/app/dashboard/blogs/new/page.tsx`
- Create: `frontend-admin/app/dashboard/blogs/[id]/edit/page.tsx`
- Create: `frontend-admin/app/dashboard/blogs/BlogForm.tsx` (shared form)
- Create: `frontend-admin/app/dashboard/blog-categories/page.tsx` (+ `new/page.tsx`, `[id]/edit/page.tsx`)
- Modify: `frontend-admin/app/dashboard/layout.tsx` (nav entries)

- [ ] **Step 1: List page** — `apiClient.getBlogPostsAdmin()`, table/cards with cover thumb, title, status badge (DRAFT/PUBLISHED), featured badge, category name, edit/delete buttons + "New Post" link. Mirror `banners/page.tsx` structure/states.

- [ ] **Step 2: Shared `BlogForm.tsx`** — react-hook-form + zod. Fields: slug (optional, auto from title server-side), EN/AR tabs (Tabs component) each with title, excerpt (Textarea), and `RichTextEditor` (en `dir=ltr`, ar `dir=rtl`); cover image upload (reuse banner image-upload pattern → `apiClient.uploadImage`); category Select (load via `getBlogCategoriesAdmin`); author Input; `isFeatured` Checkbox; status Select (Draft/Published); publishedAt date input; collapsible SEO section (metaTitle/metaTitleAr/metaDescription/metaDescriptionAr). Props: `initial?: Blog`, `onSubmit(payload)`. Content/contentAr come from editor state, not register.

- [ ] **Step 3: `new/page.tsx`** — renders `BlogForm`; onSubmit → `createBlogPost` → toast → push `/dashboard/blogs`.

- [ ] **Step 4: `[id]/edit/page.tsx`** — load via `getBlogPost(id)`, pass as `initial`; onSubmit → `updateBlogPost(id, payload)`.

- [ ] **Step 5: blog-categories pages** — simple list + create/edit (name, nameAr, slug, order, isActive), mirroring existing category management.

- [ ] **Step 6: Nav** — in `dashboard/layout.tsx` add `{ name: "Blog", href: "/dashboard/blogs", icon: <FileText/BookOpen> }` and `{ name: "Blog Categories", href: "/dashboard/blog-categories", icon: ... }` (import icon from lucide-react).

- [ ] **Step 7: Build check** — `cd frontend-admin && npx tsc --noEmit` (or `npm run build`).

- [ ] **Step 8: Commit** `feat(admin): blog + blog-category CRUD pages with WYSIWYG`

---

## Phase 3 — Client website (`frontend-client/`)

### Task 10: Client API methods + types + sanitize-safety

**Files:**
- Modify: `frontend-client/lib/api/client.ts`
- Modify/Create: `frontend-client/lib/types` (Blog, BlogCategory types)

- [ ] **Step 1: Add types** Blog, BlogCategory, BlogStatus.

- [ ] **Step 2: Add methods**

```ts
async getBlogPosts(params?: { categorySlug?: string; featured?: boolean; page?: number; limit?: number }) {
  const response = await this.client.get("/blog-posts", { params });
  return response.data; // { items, total, page, limit, pages }
}
async getBlogPostBySlug(slug: string) {
  const response = await this.client.get(`/blog-posts/slug/${slug}`);
  return response.data;
}
async getBlogCategories() {
  const response = await this.client.get("/blog-categories");
  return response.data;
}
```

- [ ] **Step 3: Commit** `feat(client): blog API methods + types`

---

### Task 11: Client blog pages + components

**Files:**
- Create: `frontend-client/app/blog/page.tsx` (hub, server component)
- Create: `frontend-client/app/blog/[slug]/page.tsx` (article, server component, `generateMetadata`)
- Create: `frontend-client/components/blog/BlogCard.tsx`, `BlogGrid.tsx`, `BlogArticle.tsx`, `BlogJsonLd.tsx`
- Modify: `frontend-client/lib/i18n/translations.ts` (ar + en blog strings, nav.blog)
- Modify: `frontend-client/components/layout/Header.tsx` + `Footer.tsx` (nav link)
- Modify: `frontend-client/app/sitemap.ts`

Bilingual helper used throughout: `const L = (en, ar) => locale === 'ar' ? (ar || en) : en`.

- [ ] **Step 1: Components** — `BlogCard` (cover, category chip, title, excerpt, date). `BlogGrid` (responsive grid of cards). `BlogArticle` (cover, title, author, date, then `<div className="prose ..." dangerouslySetInnerHTML={{ __html: content }} />` — content already sanitized server-side). `BlogJsonLd` (Article schema, mirror `GuideJsonLd`).

- [ ] **Step 2: Hub page** `/blog` — read `preferred-locale` cookie (as `layout.tsx` does), fetch `apiClient.getBlogPosts({ page, categorySlug })` and `getBlogCategories()` server-side, featured row + grid + category chips (links with `?categorySlug=`) + simple pagination. `generateMetadata` bilingual.

- [ ] **Step 3: Article page** `/blog/[slug]` — `getBlogPostBySlug(slug)` (catch 404 → `notFound()`); render `BlogArticle` + `BlogJsonLd`; `generateMetadata` from metaTitle/metaDescription (fallback to title/excerpt) with canonical `https://montralift.com/blog/<slug>`.

- [ ] **Step 4: Prose styling** — if `@tailwindcss/typography` not installed, add it to `frontend-client` and enable in tailwind config; otherwise reuse existing prose styles (the guides article styling is a reference).

- [ ] **Step 5: i18n + nav** — add `nav.blog` (ar: "المدونة", en: "Blog") and a `blog` section (hub title, readMore, byCategory, empty-state) to both locales; add `{ href: "/blog", label: t.nav.blog }` to `companyLinks` (or main nav) in `Header.tsx` and the footer.

- [ ] **Step 6: Sitemap** — fetch published posts in `sitemap.ts`, map to `{ url: .../blog/<slug>, lastModified: updatedAt }`.

- [ ] **Step 7: Build check** — `cd frontend-client && npm run build` (or `npx tsc --noEmit`).

- [ ] **Step 8: Commit** `feat(client): /blog hub + article pages, nav, i18n, sitemap, JSON-LD`

---

## Phase 4 — Verification

### Task 12: Full verification

- [ ] Backend unit + e2e green: `cd backend && npx jest blog && npm run test:e2e -- blog`
- [ ] `tsc --noEmit` clean in backend, frontend-admin, frontend-client.
- [ ] Manual smoke (apps running per local-dev setup): admin create category → create post with cover + bilingual rich text + images → save draft → verify hidden on client → publish → verify visible on `/blog` and `/blog/<slug>` in both `ar` and `en`; confirm SEO `<title>`/meta + JSON-LD render; confirm a pasted `<script>` in the body does not execute.
- [ ] Final commit / branch ready for PR.

---

## Self-review notes

- **Spec coverage:** data model (T1), backend API public+admin (T4/T5), sanitization (T2/T4/T6), slug (T2/T4), admin WYSIWYG + CRUD + categories (T7-T9), client hub+article+SEO+JSON-LD+nav+i18n+sitemap (T10-T11), tests (T4/T6/T12). All spec sections mapped.
- **Type consistency:** service methods (`createPost`, `findAllPublic`, `findBySlugPublic`, `findAllAdmin`, `findOneAdmin`, `updatePost`, `removePost`, `createCategory`, `findCategories`, `updateCategory`, `removeCategory`) match controller calls; API client method names match across admin/client.
- **Route ordering:** specific routes precede param routes; verified no `:id` shadowing.
