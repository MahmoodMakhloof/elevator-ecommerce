# 🏗️ MONTRA Landing Page - Technical Architecture

## System Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│                        Internet / Users                      │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│                    Nginx Reverse Proxy                       │
│  (SSL/TLS, Load Balancing, Static Files, Compression)       │
└─────────────────────────────────────────────────────────────┘
        ↓                       ↓                       ↓
    (root)            (/marketplace)              (/admin)
        ↓                       ↓                       ↓
  ┌─────────────┐      ┌──────────────┐       ┌──────────────┐
  │  Landing    │      │   Client     │       │   Admin      │
  │   Page      │      │ (Marketplace)│       │   CMS        │
  │  Next.js    │      │   Next.js    │       │   Next.js    │
  │  Port 3001  │      │  Port 3000   │       │  Port 3004   │
  └─────────────┘      └──────────────┘       └──────────────┘
        ↓                       ↓                       ↓
  ┌─────────────────────────────────────────────────────────┐
  │            Backend API (NestJS)                         │
  │            Port 4422                                    │
  │                                                         │
  │  ├── Services Controller/Service                        │
  │  ├── LiftTypes Controller/Service                       │
  │  ├── Portfolio Controller/Service                       │
  │  ├── Blog Controller/Service                            │
  │  ├── Clients Controller/Service                         │
  │  ├── Settings Controller/Service                        │
  │  ├── Upload Service                                     │
  │  └── SEO Service                                        │
  └─────────────────────────────────────────────────────────┘
                           ↓
                    ┌──────────────┐
                    │  PostgreSQL  │
                    │  Database    │
                    └──────────────┘
                           ↓
              ┌────────────────────────┐
              │  Image Storage         │
              │  (Cloudinary/Local)    │
              └────────────────────────┘
```

---

## Directory Structure

```
elevator-ecommerce/
│
├── backend/
│   ├── src/
│   │   ├── main.ts
│   │   ├── app.module.ts
│   │   │
│   │   ├── services/          ← NEW
│   │   │   ├── dto/
│   │   │   │   ├── create-service.dto.ts
│   │   │   │   └── update-service.dto.ts
│   │   │   ├── services.controller.ts
│   │   │   ├── services.service.ts
│   │   │   └── services.module.ts
│   │   │
│   │   ├── lift-types/        ← NEW
│   │   │   ├── dto/
│   │   │   ├── lift-types.controller.ts
│   │   │   ├── lift-types.service.ts
│   │   │   └── lift-types.module.ts
│   │   │
│   │   ├── portfolio/         ← NEW
│   │   │   ├── dto/
│   │   │   ├── portfolio.controller.ts
│   │   │   ├── portfolio.service.ts
│   │   │   └── portfolio.module.ts
│   │   │
│   │   ├── blog/              ← NEW
│   │   │   ├── dto/
│   │   │   ├── blog.controller.ts
│   │   │   ├── blog.service.ts
│   │   │   └── blog.module.ts
│   │   │
│   │   ├── clients/           ← NEW
│   │   │   ├── dto/
│   │   │   ├── clients.controller.ts
│   │   │   ├── clients.service.ts
│   │   │   └── clients.module.ts
│   │   │
│   │   ├── settings/          ← NEW
│   │   │   ├── dto/
│   │   │   ├── settings.controller.ts
│   │   │   ├── settings.service.ts
│   │   │   └── settings.module.ts
│   │   │
│   │   ├── seo/               ← NEW
│   │   │   ├── seo.controller.ts
│   │   │   ├── seo.service.ts
│   │   │   └── seo.module.ts
│   │   │
│   │   ├── upload/            ← ENHANCED
│   │   │   └── upload.service.ts
│   │   │
│   │   └── (existing modules)
│   │
│   ├── prisma/
│   │   ├── schema.prisma      ← UPDATED with new models
│   │   └── migrations/
│   │       └── [timestamp]_add_landing_models/
│   │
│   └── (existing structure)
│
├── landing-page/              ← NEW
│   ├── app/
│   │   ├── layout.tsx
│   │   ├── page.tsx
│   │   ├── not-found.tsx
│   │   │
│   │   ├── sitemap.ts
│   │   ├── robots.ts
│   │   │
│   │   ├── (pages)/
│   │   │   ├── services/
│   │   │   │   └── [slug]/
│   │   │   │       └── page.tsx
│   │   │   ├── lift-types/
│   │   │   │   └── [slug]/
│   │   │   │       └── page.tsx
│   │   │   ├── portfolio/
│   │   │   │   └── [slug]/
│   │   │   │       └── page.tsx
│   │   │   ├── blog/
│   │   │   │   └── [slug]/
│   │   │   │       └── page.tsx
│   │   │   ├── about/
│   │   │   │   └── page.tsx
│   │   │   └── contact/
│   │   │       └── page.tsx
│   │   │
│   │   ├── api/
│   │   │   └── revalidate/
│   │   │       └── route.ts (ISR revalidation)
│   │   │
│   │   └── marketplace/
│   │       └── [[...catchall]]/
│   │           └── page.tsx (redirect to client)
│   │
│   ├── components/
│   │   ├── landing/
│   │   │   ├── HeroSection.tsx
│   │   │   ├── ServicesSection.tsx
│   │   │   ├── LiftTypesSection.tsx
│   │   │   ├── PortfolioSection.tsx
│   │   │   ├── BlogSection.tsx
│   │   │   ├── ClientsSection.tsx
│   │   │   ├── MarketplacePreview.tsx
│   │   │   ├── CTAButton.tsx
│   │   │   └── Features.tsx
│   │   │
│   │   ├── shared/
│   │   │   ├── Header.tsx
│   │   │   ├── Navigation.tsx
│   │   │   ├── Footer.tsx
│   │   │   └── Breadcrumb.tsx
│   │   │
│   │   ├── seo/
│   │   │   ├── SchemaMarkup.tsx
│   │   │   ├── MetaTags.tsx
│   │   │   └── OpenGraph.tsx
│   │   │
│   │   └── ui/
│   │       ├── Button.tsx
│   │       ├── Card.tsx
│   │       ├── Image.tsx
│   │       └── (reusable UI)
│   │
│   ├── lib/
│   │   ├── api.ts (API client)
│   │   ├── seo.ts (SEO utilities)
│   │   ├── schema.ts (Schema generation)
│   │   ├── constants.ts
│   │   └── utils.ts
│   │
│   ├── public/
│   │   ├── images/
│   │   ├── fonts/
│   │   └── icons/
│   │
│   ├── next.config.ts
│   ├── package.json
│   └── tsconfig.json
│
├── admin-cms/                 ← NEW
│   ├── app/
│   │   ├── layout.tsx
│   │   ├── page.tsx (dashboard)
│   │   │
│   │   ├── (dashboard)/
│   │   │   ├── services/
│   │   │   │   ├── page.tsx (list)
│   │   │   │   ├── create/page.tsx
│   │   │   │   └── [id]/
│   │   │   │       └── edit/page.tsx
│   │   │   ├── lift-types/
│   │   │   │   ├── page.tsx
│   │   │   │   ├── create/page.tsx
│   │   │   │   └── [id]/edit/page.tsx
│   │   │   ├── portfolio/
│   │   │   │   ├── page.tsx
│   │   │   │   ├── create/page.tsx
│   │   │   │   └── [id]/edit/page.tsx
│   │   │   ├── blog/
│   │   │   │   ├── page.tsx
│   │   │   │   ├── create/page.tsx
│   │   │   │   └── [id]/edit/page.tsx
│   │   │   ├── clients/
│   │   │   │   ├── page.tsx
│   │   │   │   ├── create/page.tsx
│   │   │   │   └── [id]/edit/page.tsx
│   │   │   └── settings/
│   │   │       ├── hero/page.tsx
│   │   │       ├── company/page.tsx
│   │   │       ├── marketplace/page.tsx
│   │   │       └── seo/page.tsx
│   │   │
│   │   └── api/
│   │       ├── auth/
│   │       └── upload/
│   │
│   ├── components/
│   │   ├── forms/
│   │   │   ├── ServiceForm.tsx
│   │   │   ├── BlogForm.tsx
│   │   │   └── (other forms)
│   │   ├── tables/
│   │   │   ├── ServicesTable.tsx
│   │   │   └── (other tables)
│   │   ├── ui/
│   │   └── shared/
│   │
│   ├── lib/
│   │   ├── api.ts
│   │   └── utils.ts
│   │
│   ├── package.json
│   └── tsconfig.json
│
├── frontend-client/           ← UPDATED (routing to /marketplace)
│   ├── next.config.ts         (basePath: '/marketplace')
│   └── (existing structure)
│
├── nginx/
│   └── conf.d/
│       └── elevator.conf      ← UPDATED with routing rules
│
└── docker-compose.yml         ← UPDATED with new services
```

---

## API Endpoint Structure

### Services Endpoints
```
GET    /api/v1/services              - List all services
GET    /api/v1/services/:id          - Get service by ID
GET    /api/v1/services/slug/:slug   - Get service by slug
POST   /api/v1/services              - Create service (ADMIN)
PUT    /api/v1/services/:id          - Update service (ADMIN)
DELETE /api/v1/services/:id          - Delete service (ADMIN)
```

Repeat pattern for:
- `/api/v1/lift-types`
- `/api/v1/portfolio`
- `/api/v1/blog`
- `/api/v1/clients`

### Settings Endpoints
```
GET    /api/v1/settings/hero         - Get hero settings
PUT    /api/v1/settings/hero         - Update hero settings

GET    /api/v1/settings/company      - Get company info
PUT    /api/v1/settings/company      - Update company info

GET    /api/v1/settings/marketplace  - Get marketplace settings
PUT    /api/v1/settings/marketplace  - Update marketplace settings

GET    /api/v1/settings/seo          - Get SEO settings
PUT    /api/v1/settings/seo          - Update SEO settings
```

### Upload Endpoint
```
POST   /api/v1/upload/image          - Upload image (returns URL)
```

### SEO Endpoints
```
GET    /api/v1/seo/sitemap           - Generate sitemap XML
GET    /api/v1/seo/robots            - Generate robots.txt
```

---

## Data Models

### Service Model
```typescript
{
  id: string
  title: string
  slug: string (unique, auto-generated)
  description: string
  icon: string (URL)
  image: string (URL)
  order: number
  seoTitle: string
  seoDescription: string
  seoKeywords: string
  createdAt: date
  updatedAt: date
}
```

### LiftType Model
```typescript
{
  id: string
  title: string
  slug: string (unique, auto-generated)
  description: string
  image: string (URL)
  order: number
  seoTitle: string
  seoDescription: string
  seoKeywords: string
  portfolioItems: Portfolio[] (relation)
  createdAt: date
  updatedAt: date
}
```

### Portfolio Model
```typescript
{
  id: string
  title: string
  slug: string (unique, auto-generated)
  location: string
  description: string
  images: string[] (JSON array)
  order: number
  liftTypeId: string (optional, foreign key)
  seoTitle: string
  seoDescription: string
  seoKeywords: string
  createdAt: date
  updatedAt: date
}
```

### BlogPost Model
```typescript
{
  id: string
  title: string
  slug: string (unique, auto-generated)
  content: string (HTML/rich text)
  tags: string[] (JSON array)
  featureImage: string (URL)
  published: boolean
  order: number
  seoTitle: string
  seoDescription: string
  seoKeywords: string
  createdAt: date
  updatedAt: date
}
```

### Client Model
```typescript
{
  id: string
  name: string
  logo: string (URL)
  description: string (optional)
  order: number
  createdAt: date
  updatedAt: date
}
```

### HeroSettings Model
```typescript
{
  id: string
  slogan: string
  bannerImage: string (URL)
  cta1Text: string
  cta1Link: string
  cta2Text: string
  cta2Link: string
  updatedAt: date
}
```

---

## Routing Architecture

### Nginx Configuration
```nginx
server {
  # Landing Page (Root)
  location / {
    proxy_pass http://landing-page:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
  
  # Marketplace under /marketplace
  location /marketplace {
    rewrite ^/marketplace/(.*)$ /$1 break;
    proxy_pass http://client:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Prefix /marketplace;
  }
  
  # Admin Dashboard under /admin
  location /admin {
    rewrite ^/admin/(.*)$ /$1 break;
    proxy_pass http://admin-cms:3004;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Prefix /admin;
  }
  
  # Backend API
  location /api {
    proxy_pass http://backend:4422;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
  }
}
```

### Next.js Routes (Landing Page)
```
/                    → Home page
/services/:slug      → Service detail page (SSG)
/lift-types/:slug    → Lift type detail page (SSG)
/portfolio/:slug     → Portfolio detail page (SSG)
/blog/:slug          → Blog article page (SSG)
/about               → About page (static)
/contact             → Contact page (static)
/marketplace/*       → Redirect to client marketplace
/sitemap.xml         → Dynamic sitemap
/robots.txt          → Dynamic robots.txt
```

---

## Caching Strategy

### ISR (Incremental Static Regeneration)
```typescript
// Revalidate every 1 hour (3600 seconds)
export const revalidateTime = 3600

// Or on-demand revalidation via API
// POST /api/revalidate?path=/services/my-service
```

### API Response Caching
```
Backend API endpoints cache responses for:
- Services: 1 hour
- Blog posts: 1 hour  
- Portfolio: 1 hour
- Settings: 30 minutes
```

### Static Assets
```
Nginx caches static files for:
- Images: 1 month
- CSS/JS: 1 week
- HTML: No cache (use HTTP headers)
```

---

## Security Architecture

### Authentication
- Existing JWT auth system
- Admin role validation on protected endpoints
- Session tokens stored in secure HTTP-only cookies

### Authorization
```
Public Endpoints:
- GET /api/v1/services
- GET /api/v1/blog
- GET /api/v1/portfolio
- GET /api/v1/lift-types
- GET /api/v1/clients
- GET /api/v1/settings/hero
- GET /api/v1/seo/*

Admin-Only Endpoints (verify ADMIN role):
- POST/PUT/DELETE /api/v1/services
- POST/PUT/DELETE /api/v1/blog
- POST/PUT/DELETE /api/v1/portfolio
- POST/PUT/DELETE /api/v1/lift-types
- POST/PUT/DELETE /api/v1/clients
- PUT /api/v1/settings/*
- POST /api/v1/upload/image
```

### Input Validation
- All DTOs use class-validator decorators
- Frontend form validation with React Hook Form + Zod
- Backend validates all inputs before database operations

---

## SEO Architecture

### Meta Tags
Every page includes:
```html
<title>Page Title | MONTRA</title>
<meta name="description" content="...">
<meta name="keywords" content="...">
<meta property="og:title" content="...">
<meta property="og:description" content="...">
<meta property="og:image" content="...">
<meta property="og:url" content="...">
<meta name="canonical" content="...">
<link rel="alternate" hreflang="en" href="...">
```

### Schema Markup
```json
// LocalBusiness (homepage)
{
  "@context": "https://schema.org",
  "@type": "LocalBusiness",
  "name": "MONTRA Lifts",
  "url": "https://montralifts.com",
  "telephone": "+...",
  "address": {...}
}

// Service
{
  "@type": "Service",
  "name": "...",
  "description": "...",
  "url": "https://montralifts.com/services/..."
}

// Article (blog posts)
{
  "@type": "Article",
  "headline": "...",
  "description": "...",
  "image": "...",
  "datePublished": "...",
  "author": {"@type": "Person", "name": "MONTRA"}
}

// Product (from marketplace preview)
{
  "@type": "Product",
  "name": "...",
  "price": "...",
  "image": "..."
}
```

### Sitemap
Auto-generated `/sitemap.xml` includes:
- Home page
- All services
- All lift types
- All portfolio items
- All blog posts
- Marketplace root

### Robots.txt
```
User-agent: *
Allow: /
Allow: /marketplace
Allow: /sitemap.xml

Disallow: /api
Disallow: /admin

Sitemap: https://montralifts.com/sitemap.xml
```

---

## Performance Optimization

### Image Optimization
```typescript
// Use Next.js Image component
<Image
  src={url}
  alt={title}
  width={800}
  height={600}
  quality={75}
  placeholder="blur"
  blurDataURL={blurDataUrl}
/>
```

### Code Splitting
```typescript
// Dynamic imports for heavy components
const HeavyComponent = dynamic(() => import('./Heavy'), {
  loading: () => <div>Loading...</div>,
})
```

### Database Indexing
```sql
CREATE INDEX idx_services_slug ON services(slug);
CREATE INDEX idx_blog_slug ON blog_posts(slug);
CREATE INDEX idx_portfolio_slug ON portfolio(slug);
CREATE INDEX idx_lift_types_slug ON lift_types(slug);
CREATE INDEX idx_blog_published ON blog_posts(published);
CREATE INDEX idx_lift_type_id ON portfolio(liftTypeId);
```

---

## Monitoring & Logging

### Application Logs
```
Backend logs: /var/log/backend/
Frontend logs: /var/log/landing-page/
Admin logs: /var/log/admin-cms/
```

### Performance Monitoring
- Lighthouse scores
- Core Web Vitals (CLS, LCP, FID)
- API response times
- Database query performance

### Error Tracking
- Sentry integration (optional)
- Error logs with stack traces
- API error responses

---

## Deployment Pipeline

```
1. Code commit to main branch
2. Run tests & linting
3. Build Docker images
4. Push to VPS
5. Run database migrations
6. Restart services
7. Verify health checks
8. Monitor logs
```

---

## Technology Summary

| Layer | Technology | Version |
|-------|-----------|---------|
| Frontend Landing | Next.js | 14+ |
| Admin Dashboard | Next.js | 14+ |
| Marketplace | Next.js | 14+ |
| Backend | NestJS | 10+ |
| Database | PostgreSQL | 13+ |
| ORM | Prisma | 5+ |
| Web Server | Nginx | 1.24+ |
| Container | Docker | Latest |
| CSS | Tailwind CSS | 3+ |
| Form State | React Hook Form | 7+ |
| Image Upload | Cloudinary/Local | - |

---

**Document Version:** 1.0  
**Created:** December 11, 2025  
**Last Updated:** December 11, 2025  
**Status:** Ready for Development
