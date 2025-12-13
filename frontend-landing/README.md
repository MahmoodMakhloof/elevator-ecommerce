# Frontend Landing Page

Dynamic landing page for Montra Lifts built with Next.js 16, consuming CMS data from the backend API.

## Features

- **Dynamic Sections**: Hero, Services, Lift Types, Portfolio, Blog, Testimonials
- **CMS Integration**: Fetches all content from backend API endpoints
- **SEO Optimized**: Dynamic metadata, Open Graph support
- **Responsive Design**: Mobile-first approach with Tailwind CSS
- **TypeScript**: Fully typed React components

## Getting Started

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to view the landing page.

## Environment Variables

```env
NEXT_PUBLIC_API_URL=https://api.montralifts.com/api/v1
```

## Structure

- `/app` - Next.js app router pages
- `/components/sections` - Page sections (Hero, Services, etc.)
- `/lib/api.ts` - CMS API client
- `/public` - Static assets

## API Endpoints

- `GET /api/v1/cms/services` - Services list
- `GET /api/v1/cms/lift-types` - Lift types list
- `GET /api/v1/cms/portfolio` - Portfolio projects
- `GET /api/v1/cms/blog` - Blog posts
- `GET /api/v1/cms/clients` - Client testimonials
- `GET /api/v1/cms/settings/hero/section` - Hero section config
