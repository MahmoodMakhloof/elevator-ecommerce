# 🗺️ MONTRA Landing Page - Implementation Roadmap

## Quick Start Guide

This document provides step-by-step instructions for building the Landing Page + CMS system.

---

## 📋 Phase 1: Database Setup (Day 1-2)

### Step 1.1: Update Prisma Schema

Add these models to `backend/prisma/schema.prisma`:

```prisma
// Services Model
model Service {
  id            String   @id @default(cuid())
  title         String
  slug          String   @unique
  description   String   @db.Text
  icon          String?
  image         String?
  order         Int      @default(0)
  
  // SEO Fields
  seoTitle      String?
  seoDescription String?
  seoKeywords   String?
  
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt
}

// Lift Types Model
model LiftType {
  id            String   @id @default(cuid())
  title         String
  slug          String   @unique
  description   String   @db.Text
  image         String?
  order         Int      @default(0)
  
  // SEO Fields
  seoTitle      String?
  seoDescription String?
  seoKeywords   String?
  
  portfolioItems Portfolio[] @relation("PortfolioToLiftType")
  
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt
}

// Portfolio Model
model Portfolio {
  id            String   @id @default(cuid())
  title         String
  slug          String   @unique
  location      String?
  description   String   @db.Text
  images        String   @default("[]") // JSON array
  order         Int      @default(0)
  
  liftTypeId    String?
  liftType      LiftType? @relation("PortfolioToLiftType", fields: [liftTypeId], references: [id])
  
  // SEO Fields
  seoTitle      String?
  seoDescription String?
  seoKeywords   String?
  
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt
}

// Blog Model
model BlogPost {
  id            String   @id @default(cuid())
  title         String
  slug          String   @unique
  content       String   @db.Text // HTML/Rich text
  tags          String   @default("[]") // JSON array
  featureImage  String?
  published     Boolean  @default(false)
  order         Int      @default(0)
  
  // SEO Fields
  seoTitle      String?
  seoDescription String?
  seoKeywords   String?
  
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt
}

// Clients Model
model Client {
  id            String   @id @default(cuid())
  name          String
  logo          String?
  description   String?
  order         Int      @default(0)
  
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt
}

// Hero Settings
model HeroSettings {
  id            String   @id @default(cuid())
  slogan        String
  bannerImage   String?
  cta1Text      String   @default("Explore Products")
  cta1Link      String   @default("/marketplace")
  cta2Text      String   @default("Learn More")
  cta2Link      String   @default("/about")
  
  updatedAt     DateTime @updatedAt
}

// Company Info
model CompanyInfo {
  id            String   @id @default(cuid())
  phone         String?
  email         String?
  address       String?
  instagram     String?
  facebook      String?
  linkedin      String?
  
  updatedAt     DateTime @updatedAt
}

// Marketplace Settings
model MarketplaceSettings {
  id            String   @id @default(cuid())
  featuredItemIds String @default("[]") // JSON array
  bestSellerIds String   @default("[]") // JSON array
  newArrivalIds String   @default("[]") // JSON array
  
  updatedAt     DateTime @updatedAt
}

// SEO Settings
model SEOSettings {
  id            String   @id @default(cuid())
  siteName      String   @default("MONTRA Lifts")
  siteDescription String?
  globalKeywords String?
  robotsText    String?
  
  updatedAt     DateTime @updatedAt
}
```

### Step 1.2: Create Migration

```bash
cd backend
npm run prisma:migrate dev -- --name "add_landing_page_models"
```

### Step 1.3: Generate Prisma Client

```bash
npm run prisma:generate
```

---

## 🔌 Phase 2: Backend API Implementation (Day 2-3)

### Step 2.1: Create Services Module

```bash
cd backend/src
nest g mo services
nest g co services
nest g s services
```

### Step 2.2: Create Service Files

**services.dto.ts:**
- CreateServiceDto
- UpdateServiceDto
- ServiceResponseDto

**services.service.ts:**
- CRUD operations
- Slug generation
- Validation

**services.controller.ts:**
- REST endpoints
- Auth guards
- Response formatting

### Step 2.3: Repeat for Other Modules

```
lift-types/
portfolio/
blog/
clients/
settings/
```

### Step 2.4: Create Upload Service

```typescript
// upload.service.ts
export class UploadService {
  async uploadImage(file: Express.Multer.File): Promise<string> {
    // Use Cloudinary or local storage
    // Return image URL
  }
  
  async generateSlug(title: string): Promise<string> {
    // Convert "My Service" → "my-service"
    // Check uniqueness
  }
}
```

### Step 2.5: Create SEO Service

```typescript
// seo.service.ts
export class SEOService {
  async generateSitemap(): Promise<string> {
    // Fetch all pages
    // Generate XML sitemap
  }
  
  async generateRobots(): Promise<string> {
    // Generate robots.txt
  }
  
  getMetaTags(page: any): MetaTags {
    // Return dynamic meta tags
  }
}
```

---

## 🎨 Phase 3: Frontend Landing Page (Day 3-4)

### Step 3.1: Create New Landing Frontend Project

```bash
# At workspace root
npx create-next-app@latest landing-page \
  --typescript \
  --tailwind \
  --app-router \
  --no-eslint
```

Or copy from existing client frontend and modify.

### Step 3.2: Create Main Layout

**app/layout.tsx:**
```typescript
import Header from '@/components/shared/Header'
import Footer from '@/components/shared/Footer'

export const metadata = {
  title: 'MONTRA Lifts - Elevator Solutions',
  description: 'Professional elevator supply, installation, and maintenance services',
  openGraph: {
    title: 'MONTRA Lifts',
    description: 'Professional elevator solutions',
    url: 'https://montralifts.com',
    type: 'website',
  },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Header />
        {children}
        <Footer />
      </body>
    </html>
  )
}
```

### Step 3.3: Create Home Page

**app/page.tsx:**
```typescript
import HeroSection from '@/components/landing/HeroSection'
import ServicesSection from '@/components/landing/ServicesSection'
import LiftTypesSection from '@/components/landing/LiftTypesSection'
import PortfolioSection from '@/components/landing/PortfolioSection'
import BlogSection from '@/components/landing/BlogSection'
import ClientsSection from '@/components/landing/ClientsSection'
import MarketplacePreview from '@/components/landing/MarketplacePreview'

export default function Home() {
  return (
    <main>
      <HeroSection />
      <ServicesSection />
      <LiftTypesSection />
      <PortfolioSection />
      <BlogSection />
      <ClientsSection />
      <MarketplacePreview />
    </main>
  )
}
```

### Step 3.4: Create Dynamic Routes

**app/(pages)/services/[slug]/page.tsx:**
```typescript
export async function generateStaticParams() {
  const services = await fetch('http://backend:4422/api/v1/services')
  return services.map(s => ({ slug: s.slug }))
}

export async function generateMetadata({ params }) {
  const service = await fetch(`http://backend:4422/api/v1/services/${params.slug}`)
  return {
    title: service.seoTitle,
    description: service.seoDescription,
  }
}

export default async function ServicePage({ params }) {
  const service = await fetch(`http://backend:4422/api/v1/services/${params.slug}`)
  
  return (
    <div>
      <h1>{service.title}</h1>
      <p>{service.description}</p>
      {/* Render service details */}
    </div>
  )
}
```

### Step 3.5: Create Components

Key components to build:
- HeroSection (with slogan from settings)
- ServicesSection (fetches services)
- LiftTypesSection (fetches lift types)
- PortfolioSection (fetches portfolio)
- BlogSection (fetches recent blogs)
- ClientsSection (fetches clients)
- MarketplacePreview (fetches featured products)

---

## 🛠️ Phase 4: Admin Dashboard (Day 4-5)

### Step 4.1: Create Admin Frontend

Use the existing admin frontend or create new one:

```bash
npx create-next-app@latest admin-cms \
  --typescript \
  --tailwind \
  --app-router
```

### Step 4.2: Authentication

```typescript
// lib/auth.ts
export function useAuth() {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  
  useEffect(() => {
    // Verify admin token
    // Redirect if not admin
  }, [])
  
  return { user, loading }
}
```

### Step 4.3: Create Admin Pages

Structure:
```
admin/
├── dashboard/page.tsx (overview)
├── services/
│   ├── page.tsx (list)
│   ├── [id]/edit/page.tsx
│   └── create/page.tsx
├── lift-types/
├── portfolio/
├── blog/
├── clients/
└── settings/
```

### Step 4.4: Create Forms & Tables

Use react-hook-form + components:

```typescript
// app/(dashboard)/services/page.tsx
export default function ServicesPage() {
  const [services, setServices] = useState([])
  const [loading, setLoading] = useState(true)
  
  useEffect(() => {
    fetchServices()
  }, [])
  
  const fetchServices = async () => {
    const res = await fetch('/api/services')
    const data = await res.json()
    setServices(data)
    setLoading(false)
  }
  
  return (
    <div>
      <h1>Services Management</h1>
      <button>+ Create Service</button>
      
      <table>
        {/* Services table with edit/delete */}
      </table>
    </div>
  )
}
```

---

## 🔗 Phase 5: Marketplace Integration (Day 5)

### Step 5.1: Update Nginx Configuration

**nginx/conf.d/elevator.conf:**
```nginx
# Landing Page (Root)
server {
    listen 443 ssl http2;
    server_name montralifts.com www.montralifts.com;
    
    location / {
        proxy_pass http://landing-page:3000;
        # ... headers ...
    }
}

# Marketplace under /marketplace
server {
    listen 443 ssl http2;
    server_name montralifts.com www.montralifts.com;
    
    location /marketplace {
        rewrite ^/marketplace/(.*)$ /$1 break;
        proxy_pass http://client:3000;
        # ... headers ...
    }
}
```

### Step 5.2: Update next.config.ts

**frontend-client/next.config.ts:**
```typescript
export default {
  basePath: '/marketplace',
  // ... other config ...
}
```

Or use Nginx rewrite instead.

### Step 5.3: Update Links in Marketplace

Search & replace:
- `/` → `/marketplace` (for internal marketplace links)
- Except API calls to backend

---

## 📊 Phase 6: SEO Implementation (Day 6)

### Step 6.1: Create Sitemap

**app/sitemap.ts:**
```typescript
export default async function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = 'https://montralifts.com'
  
  const services = await fetch(`${process.env.API_URL}/services`)
  const liftTypes = await fetch(`${process.env.API_URL}/lift-types`)
  const portfolio = await fetch(`${process.env.API_URL}/portfolio`)
  const blogs = await fetch(`${process.env.API_URL}/blogs`)
  
  return [
    {
      url: baseUrl,
      lastModified: new Date(),
      priority: 1,
    },
    ...services.map(s => ({
      url: `${baseUrl}/services/${s.slug}`,
      lastModified: s.updatedAt,
      priority: 0.8,
    })),
    ...liftTypes.map(l => ({
      url: `${baseUrl}/lift-types/${l.slug}`,
      lastModified: l.updatedAt,
      priority: 0.8,
    })),
    ...portfolio.map(p => ({
      url: `${baseUrl}/portfolio/${p.slug}`,
      lastModified: p.updatedAt,
      priority: 0.7,
    })),
    ...blogs.map(b => ({
      url: `${baseUrl}/blog/${b.slug}`,
      lastModified: b.updatedAt,
      priority: 0.7,
    })),
    {
      url: `${baseUrl}/marketplace`,
      lastModified: new Date(),
      priority: 0.9,
    },
  ]
}
```

### Step 6.2: Create Schema Markup

```typescript
// lib/schema.ts
export function getServiceSchema(service: any) {
  return {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    name: service.title,
    description: service.description,
    image: service.image,
    url: `https://montralifts.com/services/${service.slug}`,
  }
}
```

### Step 6.3: Add Meta Tags to Dynamic Pages

Use `generateMetadata` for each page type.

---

## 🚀 Phase 7: Deployment (Day 7)

### Step 7.1: Build & Test Locally

```bash
# Backend
cd backend
npm run build

# Landing page
cd landing-page
npm run build

# Admin dashboard
cd admin-cms
npm run build
```

### Step 7.2: Update Docker Compose

Add new services:
```yaml
landing-page:
  build: ./landing-page
  ports:
    - "3001:3000"

admin-cms:
  build: ./admin-cms
  ports:
    - "3004:3000"
```

### Step 7.3: Update Nginx

Route traffic appropriately.

### Step 7.4: Verify

- [ ] Landing page loads
- [ ] All sections visible
- [ ] Admin dashboard accessible
- [ ] API endpoints responding
- [ ] Marketplace works under /marketplace
- [ ] SSL certificate valid
- [ ] No broken links

---

## 📝 Content Checklist

Before launching, prepare:

### Services (4-5)
- [ ] Elevator Supply
- [ ] Installation
- [ ] Maintenance
- [ ] Modernization
- [ ] Spare Parts

### Lift Types (6-8)
- [ ] Passenger Elevators
- [ ] Freight Elevators
- [ ] Gearless Elevators
- [ ] Hydraulic Elevators
- [ ] Machine Room-less
- [ ] Fast Speed

### Portfolio (8-10)
- [ ] Project images
- [ ] Descriptions
- [ ] Locations
- [ ] Lift types used

### Blog (5-10)
- [ ] Articles with content
- [ ] Feature images
- [ ] Tags

### Clients (6-8)
- [ ] Company logos
- [ ] Names

---

## 🎯 Success Metrics

- ✅ Landing page responsive
- ✅ Admin dashboard fully functional
- ✅ Marketplace working at /marketplace
- ✅ SEO pages indexed
- ✅ Lighthouse score 90+
- ✅ All links working
- ✅ SSL certificate valid

---

## 📞 Support

For questions or issues:
1. Check documentation
2. Review error logs
3. Test API endpoints
4. Verify database connections

---

**Status:** Ready to Implement  
**Created:** December 11, 2025  
**Version:** 1.0
