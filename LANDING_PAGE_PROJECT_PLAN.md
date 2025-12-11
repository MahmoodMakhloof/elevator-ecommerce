# 🚀 MONTRA Lifts - Landing Page + CMS Project Plan

## 📋 Project Overview

**Current State:**
- Client frontend at `montralifts.com` (marketplace)
- Trader frontend at `trader.montralifts.com`
- Admin frontend at `admin.montralifts.com`

**Target State:**
- Landing Page at `montralifts.com` (home)
- Marketplace moved to `montralifts.com/marketplace`
- Full CMS/Admin Dashboard for content management

---

## 🎯 Phase 1: Planning & Architecture (Week 1)

### 1.1 Database Schema Design
```
Tables needed:
├── services (title, slug, description, icon, image, seo_fields)
├── lift_types (title, slug, description, image, seo_fields)
├── portfolio (title, slug, location, images, lift_type_id, seo_fields)
├── blog_posts (title, slug, content, tags, feature_image, seo_fields)
├── clients (name, logo, description)
├── hero_settings (slogan, banner_image, cta_buttons)
├── company_info (phone, email, address, social_links)
├── marketplace_settings (featured_items, best_sellers, new_arrivals)
└── seo_settings (global_meta, robots_txt, schema_markup)
```

### 1.2 Frontend Structure
```
landing-page/
├── app/
│   ├── layout.tsx (root layout with provider)
│   ├── page.tsx (home/landing)
│   ├── sitemap.xml
│   ├── robots.txt
│   ├── sitemap.ts (dynamic generation)
│   ├── (pages)/
│   │   ├── services/[slug]/page.tsx
│   │   ├── lift-types/[slug]/page.tsx
│   │   ├── portfolio/[slug]/page.tsx
│   │   ├── blog/[slug]/page.tsx
│   │   └── about/page.tsx
│   ├── marketplace/
│   │   └── [[...catchall]]/page.tsx (fallback to client)
│   └── api/
│       └── (revalidate routes)
├── components/
│   ├── landing/
│   │   ├── HeroSection.tsx
│   │   ├── ServicesSection.tsx
│   │   ├── LiftTypesSection.tsx
│   │   ├── PortfolioSection.tsx
│   │   ├── BlogSection.tsx
│   │   ├── ClientsSection.tsx
│   │   └── MarketplacePreview.tsx
│   ├── shared/
│   │   ├── Header.tsx
│   │   ├── Footer.tsx
│   │   └── Navigation.tsx
│   └── seo/
│       ├── SchemaMarkup.tsx
│       ├── MetaTags.tsx
│       └── Breadcrumb.tsx
└── lib/
    ├── api.ts (backend API calls)
    ├── seo.ts (SEO utilities)
    └── constants.ts
```

### 1.3 Admin Dashboard Structure
```
admin-dashboard/
├── app/
│   ├── (dashboard)/
│   │   ├── page.tsx (overview)
│   │   ├── services/
│   │   │   ├── page.tsx (list)
│   │   │   ├── [id]/edit/page.tsx
│   │   │   └── create/page.tsx
│   │   ├── lift-types/
│   │   ├── portfolio/
│   │   ├── blog/
│   │   ├── clients/
│   │   ├── hero-settings/
│   │   ├── company-info/
│   │   ├── marketplace-settings/
│   │   └── seo-settings/
│   └── api/
│       ├── services/
│       ├── lift-types/
│       ├── portfolio/
│       ├── blog/
│       ├── clients/
│       ├── settings/
│       └── upload/
└── components/
    ├── forms/
    ├── tables/
    ├── modals/
    └── shared/
```

---

## 🟦 Phase 2: Backend Implementation (Week 2)

### 2.1 Create Prisma Models
- [ ] Services model with SEO fields
- [ ] LiftTypes model
- [ ] Portfolio model
- [ ] BlogPosts model
- [ ] Clients model
- [ ] HeroSettings model
- [ ] CompanyInfo model
- [ ] MarketplaceSettings model
- [ ] SEOSettings model

### 2.2 Create API Endpoints (NestJS Backend)
```
Backend routes:
POST   /api/v1/services
GET    /api/v1/services
GET    /api/v1/services/:id
PUT    /api/v1/services/:id
DELETE /api/v1/services/:id

(Repeat for lift-types, portfolio, blog, clients, settings)

POST   /api/v1/upload/image
GET    /api/v1/seo/sitemap
GET    /api/v1/seo/robots
```

### 2.3 Create DTOs & Validation
- ServicesDto with SEO fields
- CreateServiceDto
- UpdateServiceDto
- (Same pattern for all entities)

### 2.4 Create Services Layer
- ServicesService
- LiftTypesService
- PortfolioService
- BlogService
- ClientsService
- SettingsService
- SEOService

---

## 🟩 Phase 3: Frontend Landing Page (Week 3)

### 3.1 Build Landing Components
- [ ] HeroSection with dynamic slogan
- [ ] ServicesSection (fetches from API)
- [ ] LiftTypesSection
- [ ] PortfolioSection
- [ ] BlogSection with latest posts
- [ ] ClientsSection/LogosCarousel
- [ ] MarketplacePreview (fetch featured products)
- [ ] CTAButtons
- [ ] Footer with company info

### 3.2 Implement SEO
- [ ] Dynamic meta tags for all pages
- [ ] JSON-LD schema markup
- [ ] Breadcrumb component
- [ ] Sitemap generation
- [ ] Robots.txt
- [ ] Canonical URLs
- [ ] Open Graph tags

### 3.3 Dynamic Routes
- [ ] /services/[slug] page with ISR
- [ ] /lift-types/[slug] page
- [ ] /portfolio/[slug] page
- [ ] /blog/[slug] page
- [ ] /about page (static)

---

## 🟧 Phase 4: Admin Dashboard (Week 3-4)

### 4.1 Authentication
- [ ] Use existing auth system
- [ ] Verify ADMIN role only
- [ ] Session management

### 4.2 CRUD Interfaces
- [ ] Services Management (with slug generator)
- [ ] Lift Types Management
- [ ] Portfolio Management
- [ ] Blog Management (rich text editor)
- [ ] Clients Management
- [ ] Settings modules (Hero, Company Info, Marketplace)

### 4.3 Features
- [ ] Image upload & crop
- [ ] Slug auto-generation
- [ ] SEO field editor (title, description, keywords)
- [ ] Publish/Draft status
- [ ] Preview before publish
- [ ] Bulk actions
- [ ] Search & filter

---

## 🟥 Phase 5: Marketplace Integration (Week 4)

### 5.1 Routing Changes
- [ ] Move marketplace to /marketplace route
- [ ] Update all internal links
- [ ] Create catch-all route for marketplace

### 5.2 Update Configuration
- [ ] Update Nginx config for routing
- [ ] Update next.config.ts rewrites
- [ ] Update environment variables

### 5.3 SEO Updates
- [ ] Update sitemap to include marketplace
- [ ] Update robots.txt
- [ ] Set canonical URLs
- [ ] Update internal links

---

## 📊 Phase 6: SEO & Performance (Week 4-5)

### 6.1 SEO Optimization
- [ ] Meta tags for all pages
- [ ] Schema markup implementation
- [ ] Breadcrumb navigation
- [ ] Structured data testing
- [ ] Lighthouse audit (target 90+)

### 6.2 Content Preparation
- [ ] Services content (4-5 services)
- [ ] Lift types content (6-8 types)
- [ ] Portfolio items (8-10 projects)
- [ ] Blog posts (5-10 articles)
- [ ] Client logos (6-8 clients)

### 6.3 Performance
- [ ] Image optimization
- [ ] Code splitting
- [ ] ISR caching strategy
- [ ] Database query optimization

---

## 🚀 Phase 7: Deployment (Week 5)

### 7.1 Preparation
- [ ] Build scripts
- [ ] Environment setup
- [ ] Database migrations

### 7.2 Deployment
- [ ] Deploy new landing frontend
- [ ] Update Nginx configuration
- [ ] Update DNS/routing if needed
- [ ] Test all endpoints
- [ ] Verify SEO pages

### 7.3 Testing
- [ ] Full site testing
- [ ] SEO validation
- [ ] Mobile responsiveness
- [ ] Performance testing
- [ ] User journey testing

---

## 📝 Implementation Checklist

### Database & Backend
- [ ] Prisma schema updated with all models
- [ ] Migrations created and applied
- [ ] NestJS services created
- [ ] API endpoints tested
- [ ] Image upload functionality

### Landing Page Frontend
- [ ] Home page built with all sections
- [ ] Dynamic routes created
- [ ] SEO implementation complete
- [ ] Responsive design verified
- [ ] Performance optimized

### Admin Dashboard
- [ ] Authentication verified
- [ ] All CRUD modules working
- [ ] Image upload working
- [ ] Slug generation working
- [ ] Form validation complete

### Integration & Deployment
- [ ] Marketplace routing updated
- [ ] Nginx configuration updated
- [ ] Sitemap generation working
- [ ] All links tested
- [ ] SSL certificates verified

---

## 🎨 Design System

### Colors (From Marketplace)
- Primary: [from current theme]
- Secondary: [from current theme]
- Neutral: [from current theme]

### Components Reuse
- Button
- Card
- Modal
- Form inputs
- Loading states
- Error states

---

## 📚 Content to Prepare

### Services (Suggested)
1. Elevator Supply
2. Installation & Commissioning
3. Maintenance & Support
4. Modernization
5. Spare Parts

### Lift Types
1. Passenger Elevators
2. Freight Elevators
3. Gearless Elevators
4. Hydraulic Elevators
5. Machine Room-less
6. Fast Speed

### Portfolio (Sample Projects)
10+ completed projects with images & details

### Blog Articles
5-10 articles about elevator technology, maintenance tips, case studies

---

## 🔗 Key Considerations

1. **SEO Migration**
   - Old URLs should redirect to new ones
   - Preserve Google ranking if marketplace is indexed
   - Update backlinks

2. **Performance**
   - ISR revalidation time: 3600s (1 hour)
   - Database query optimization
   - Image CDN integration

3. **User Experience**
   - Navigation should be intuitive
   - Easy transition from landing to marketplace
   - Mobile-first responsive design

4. **Maintenance**
   - Admin dashboard should be user-friendly
   - Clear documentation
   - Automated backups

---

## ✅ Success Criteria

- [ ] Landing page fully functional
- [ ] All SEO pages indexed by search engines
- [ ] Lighthouse score 90+
- [ ] Admin dashboard fully functional
- [ ] Marketplace working under /marketplace
- [ ] No broken links
- [ ] Performance metrics met
- [ ] Zero manual content management needed

---

## 📆 Timeline

- **Week 1:** Planning, database design, API development
- **Week 2:** Backend implementation, database migrations
- **Week 3:** Frontend landing page, admin dashboard start
- **Week 4:** Admin dashboard completion, marketplace integration
- **Week 5:** Testing, SEO optimization, deployment

**Total:** 4-5 weeks for complete implementation

---

## 🤝 Next Steps

1. **Confirm project scope** with client
2. **Prepare content** (services, blog posts, portfolio items)
3. **Design mockups** for admin dashboard
4. **Set up development environment**
5. **Begin Phase 1 implementation**

---

**Document Version:** 1.0  
**Last Updated:** December 11, 2025  
**Status:** Ready for Implementation
