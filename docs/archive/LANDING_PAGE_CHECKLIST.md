# ✅ MONTRA Landing Page - Quick Start Checklist

## 🎯 Project Summary

Transform `montralifts.com` from a marketplace into a professional landing page with:
- Hero section with dynamic slogan
- 5+ content sections (services, lift types, portfolio, blog, clients)
- Full CMS admin dashboard for content management
- Move existing marketplace to `/marketplace`
- Complete SEO optimization
- 20+ dynamic pages for SEO

---

## 📋 Pre-Implementation Checklist

### Client Approval
- [ ] Client confirmed project scope
- [ ] Client prepared initial content (optional)
- [ ] Design/color scheme approved
- [ ] Timeline agreed (4-5 weeks)

### Team & Environment
- [ ] Development environment ready
- [ ] All tools installed
- [ ] Database backup taken
- [ ] Current marketplace tested & working

### Content Preparation
- [ ] Services descriptions (4-5)
- [ ] Lift types information (6-8)
- [ ] Portfolio projects (8-10 with images)
- [ ] Blog articles (5-10)
- [ ] Client logos (6-8)
- [ ] Company information (phone, email, address, social)
- [ ] Hero slogan & banner image

---

## 🗓️ Week-by-Week Plan

### Week 1: Backend Foundation
- [ ] **Day 1-2:** Database schema + migrations
  - [ ] Create Prisma models for all entities
  - [ ] Run migrations
  - [ ] Test database structure

- [ ] **Day 3:** API Implementation (Services)
  - [ ] Create services module
  - [ ] CRUD endpoints
  - [ ] Slug generation
  - [ ] Image upload

- [ ] **Day 4-5:** Complete API Modules
  - [ ] Lift Types API
  - [ ] Portfolio API
  - [ ] Blog API
  - [ ] Clients API
  - [ ] Settings APIs (Hero, Company, Marketplace, SEO)
  - [ ] Upload service
  - [ ] SEO service (sitemap, robots)

### Week 2: Frontend Landing Page
- [ ] **Day 1:** Project Setup
  - [ ] Create new Next.js project (or clone existing)
  - [ ] Install dependencies
  - [ ] Configure environment variables
  - [ ] Setup API client

- [ ] **Day 2-3:** Build Components
  - [ ] Header with navigation
  - [ ] Footer with links
  - [ ] HeroSection (dynamic)
  - [ ] ServicesSection (fetches from API)
  - [ ] LiftTypesSection
  - [ ] PortfolioSection
  - [ ] BlogSection
  - [ ] ClientsSection
  - [ ] MarketplacePreview

- [ ] **Day 4-5:** Dynamic Pages & SEO
  - [ ] /services/[slug] page with SSG
  - [ ] /lift-types/[slug] page
  - [ ] /portfolio/[slug] page
  - [ ] /blog/[slug] page
  - [ ] /about page (static)
  - [ ] Add meta tags to all pages
  - [ ] Add schema markup
  - [ ] Generate sitemap
  - [ ] Add robots.txt

### Week 3: Admin Dashboard
- [ ] **Day 1:** Setup & Auth
  - [ ] Create new Next.js project for admin
  - [ ] Setup authentication
  - [ ] Create layout & navigation

- [ ] **Day 2:** Services Module
  - [ ] Services list page (table)
  - [ ] Create/edit service forms
  - [ ] Image upload
  - [ ] Slug generation
  - [ ] SEO fields
  - [ ] Publish/draft status

- [ ] **Day 3-4:** Complete Modules
  - [ ] Lift Types management
  - [ ] Portfolio management
  - [ ] Blog management (with rich text editor)
  - [ ] Clients management
  - [ ] Settings pages (Hero, Company, Marketplace)

- [ ] **Day 5:** Polish & Testing
  - [ ] Form validation
  - [ ] Error handling
  - [ ] Loading states
  - [ ] Preview functionality
  - [ ] Delete confirmation

### Week 4: Integration & Testing
- [ ] **Day 1-2:** Marketplace Migration
  - [ ] Update Nginx configuration
  - [ ] Update next.config for basePath
  - [ ] Test marketplace at /marketplace
  - [ ] Update internal links
  - [ ] Update sitemap for marketplace

- [ ] **Day 3:** SEO & Performance
  - [ ] Run Lighthouse audit
  - [ ] Optimize images
  - [ ] Enable caching
  - [ ] Test SEO pages
  - [ ] Verify sitemap
  - [ ] Check robots.txt

- [ ] **Day 4-5:** Comprehensive Testing
  - [ ] Test all pages on mobile
  - [ ] Test all admin functions
  - [ ] Test API endpoints
  - [ ] Test image upload
  - [ ] Test SEO pages
  - [ ] Test marketplace integration
  - [ ] Performance testing

### Week 5: Launch & Handover
- [ ] **Day 1-2:** Deployment
  - [ ] Deploy to VPS
  - [ ] Update Nginx/PM2
  - [ ] Run database migrations
  - [ ] Verify SSL certificates
  - [ ] Test production environment

- [ ] **Day 3:** Content Upload
  - [ ] Upload all services
  - [ ] Upload all lift types
  - [ ] Upload portfolio items
  - [ ] Upload blog posts
  - [ ] Upload client logos
  - [ ] Update company info

- [ ] **Day 4-5:** Final Testing & Handover
  - [ ] Full site testing
  - [ ] SEO verification
  - [ ] Performance metrics
  - [ ] Create documentation
  - [ ] Train client on admin dashboard
  - [ ] Handover

---

## 🔧 Technical Stack

### Backend
- NestJS 10+
- PostgreSQL/MySQL
- Prisma ORM
- JWT Authentication

### Frontend (Landing)
- Next.js 14+
- React 18+
- TypeScript
- Tailwind CSS
- ISR/SSG

### Admin Dashboard
- Next.js 14+
- React Hook Form
- Zod validation
- Rich text editor

### Infrastructure
- Docker & Docker Compose
- Nginx
- PM2
- PostgreSQL

---

## 📊 Database Models Summary

```
Service (title, slug, description, icon, image, seo_fields)
LiftType (title, slug, description, image, seo_fields)
Portfolio (title, slug, location, images, liftTypeId, seo_fields)
BlogPost (title, slug, content, tags, featureImage, seo_fields)
Client (name, logo, description)
HeroSettings (slogan, bannerImage, cta_buttons)
CompanyInfo (phone, email, address, social)
MarketplaceSettings (featuredItemIds, bestSellerIds, newArrivalIds)
SEOSettings (siteName, description, keywords, robots)
```

---

## 📁 Project Structure

```
elevator-ecommerce/
├── backend/
│   ├── src/
│   │   ├── services/
│   │   ├── lift-types/
│   │   ├── portfolio/
│   │   ├── blog/
│   │   ├── clients/
│   │   ├── settings/
│   │   └── seo/
│   └── prisma/
│       └── schema.prisma
├── landing-page/ (NEW)
│   ├── app/
│   ├── components/
│   └── lib/
├── admin-cms/ (NEW)
│   ├── app/
│   ├── components/
│   └── lib/
├── frontend-client/
│   └── (moved to /marketplace routing)
└── nginx/
    └── conf.d/elevator.conf (UPDATED)
```

---

## 🎨 Key Features Checklist

### Landing Page
- [ ] Hero section with dynamic slogan
- [ ] Services section (6+ items)
- [ ] Lift types section (8+ items)
- [ ] Portfolio section (10+ projects)
- [ ] Blog preview (5+ articles)
- [ ] Clients/logos carousel
- [ ] Marketplace preview
- [ ] CTA buttons
- [ ] Professional footer
- [ ] Responsive design
- [ ] Mobile-optimized

### Admin Dashboard
- [ ] Services CRUD
- [ ] Lift types CRUD
- [ ] Portfolio CRUD
- [ ] Blog CRUD (rich text)
- [ ] Clients CRUD
- [ ] Hero settings
- [ ] Company info settings
- [ ] Marketplace settings
- [ ] SEO settings
- [ ] Image upload
- [ ] Slug auto-generation
- [ ] Publish/draft toggle
- [ ] Preview functionality

### SEO
- [ ] Dynamic meta tags
- [ ] Open Graph tags
- [ ] JSON-LD schema
- [ ] Breadcrumb navigation
- [ ] Sitemap generation
- [ ] Robots.txt
- [ ] Canonical URLs
- [ ] 404 error page
- [ ] 301 redirects (if needed)

---

## 📊 Content Requirements

### Services (Create 4-5)
Example:
- **Elevator Supply** - Description, icon, image
- **Installation & Commissioning** - Description, icon, image
- **Maintenance & Support** - Description, icon, image
- **Modernization** - Description, icon, image
- **Spare Parts** - Description, icon, image

### Lift Types (Create 6-8)
Example:
- **Passenger Elevators** - Description, image
- **Freight Elevators** - Description, image
- **Gearless Elevators** - Description, image
- **Hydraulic Elevators** - Description, image
- **Machine Room-less** - Description, image
- **Fast Speed** - Description, image

### Portfolio (Create 8-10)
Each needs:
- Project title
- Location
- Images (2-5 per project)
- Description
- Lift type used

### Blog (Create 5-10)
Each needs:
- Title
- Content (HTML/rich text)
- Feature image
- Tags

### Clients (Add 6-8)
- Company name
- Logo image

### Company Info
- Phone
- Email
- Address
- Instagram URL
- Facebook URL
- LinkedIn URL

---

## 🚀 Deployment Checklist

### Pre-Deployment
- [ ] All code tested locally
- [ ] Database migrated
- [ ] Environment variables set
- [ ] SSL certificates valid
- [ ] Backups taken

### Deployment Steps
- [ ] Build all services
- [ ] Update Docker Compose
- [ ] Pull/push to VPS
- [ ] Run migrations
- [ ] Update Nginx config
- [ ] Restart services
- [ ] Verify all endpoints
- [ ] Test SSL

### Post-Deployment
- [ ] Test all pages
- [ ] Verify sitemap
- [ ] Check robots.txt
- [ ] Test admin login
- [ ] Test CRUD operations
- [ ] Verify marketplace routing
- [ ] Check performance
- [ ] Monitor logs

---

## 📞 Handover to Client

Provide client with:
1. **Admin Dashboard URL** - How to access
2. **Admin Credentials** - Username/password
3. **Admin User Guide** - Screenshots & instructions
4. **Content Management Guide** - How to add/edit content
5. **FAQ Document** - Common questions
6. **Support Contact** - For technical issues

Admin User Guide should include:
- [ ] How to create a service
- [ ] How to upload images
- [ ] How to write a blog post
- [ ] How to add a portfolio project
- [ ] How to update company info
- [ ] How to set hero section
- [ ] How to feature marketplace items
- [ ] How to publish/unpublish content

---

## ✅ Final Verification

Before declaring project complete:

### Functionality
- [ ] All CRUD operations work
- [ ] All pages load correctly
- [ ] All links work
- [ ] All images display
- [ ] Forms validate correctly
- [ ] Admin functions work

### Performance
- [ ] Lighthouse score 90+
- [ ] Load time < 3s
- [ ] Mobile responsive
- [ ] No broken images
- [ ] No console errors

### SEO
- [ ] Sitemap generated
- [ ] Robots.txt created
- [ ] Meta tags correct
- [ ] Schema markup valid
- [ ] Canonical URLs set

### Security
- [ ] Admin protected
- [ ] Input validation
- [ ] XSS prevention
- [ ] CSRF protection
- [ ] SSL working

---

## 📈 Success Metrics

Target metrics post-launch:
- **Lighthouse:** 90+ score
- **Page Load:** < 3 seconds
- **Uptime:** 99.9%
- **Responsiveness:** All devices
- **SEO:** All pages indexed within 4 weeks
- **Admin:** 0 bugs reported in first 30 days

---

## 📝 Documentation

Create & provide:
1. Technical Documentation
2. Admin User Guide
3. API Documentation
4. Database Schema Diagram
5. Architecture Overview
6. Deployment Guide
7. Troubleshooting Guide

---

## 🎯 Go-Live Criteria

Project is ready to go live when:
- ✅ All tests pass
- ✅ Admin dashboard fully functional
- ✅ Content uploaded & verified
- ✅ Performance optimized
- ✅ SEO implemented
- ✅ Client trained
- ✅ Documentation complete
- ✅ Monitoring in place

---

## 📞 Support Phase

After launch:
- Monitor for errors
- Fix critical bugs immediately
- Performance monitoring
- Security updates
- Content support

---

**Document Version:** 1.0  
**Created:** December 11, 2025  
**Project Status:** Ready to Begin Implementation  

**Next Action:** Start Week 1 - Backend Foundation
