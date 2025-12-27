import axios from 'axios';

// Use API_URL for server-side (Docker internal), NEXT_PUBLIC_API_URL for client-side
const API_BASE_URL = 
  process.env.API_URL || 
  process.env.NEXT_PUBLIC_API_URL || 
  'https://api.montralifts.com/api/v1';

export const cmsClient = axios.create({
  baseURL: API_BASE_URL,
});

// CMS Services
export async function getServices() {
  const res = await cmsClient.get('/cms/services');
  return res.data;
}

// CMS Lift Types
export async function getLiftTypes() {
  const res = await cmsClient.get('/cms/lift-types');
  return res.data;
}

// CMS Portfolio
export async function getPortfolio() {
  const res = await cmsClient.get('/cms/portfolio');
  return res.data;
}

export async function getPortfolioBySlug(slug: string) {
  const res = await cmsClient.get(`/cms/portfolio/slug/${slug}`);
  return res.data;
}

// CMS Blog
export async function getBlogPosts() {
  const res = await cmsClient.get('/cms/blog');
  return res.data;
}

export async function getBlogBySlug(slug: string) {
  const res = await cmsClient.get(`/cms/blog/slug/${slug}`);
  return res.data;
}

// CMS Clients/Testimonials
export async function getClients() {
  const res = await cmsClient.get('/cms/clients');
  return res.data;
}

// CMS Settings
export async function getSettings() {
  const res = await cmsClient.get('/cms/settings/all');
  return res.data;
}

export async function getCompanySettingsByKeys(keys: string[]) {
  const query = encodeURIComponent(keys.join(','));
  const res = await cmsClient.get(`/cms/settings/keys?keys=${query}`);
  return res.data as Array<{ key: string; value: string }>;
}

export async function getHeroSection() {
  const res = await cmsClient.get('/cms/settings/hero/section');
  return res.data;
}

export async function getMarketplaceSettings() {
  const res = await cmsClient.get('/cms/settings/marketplace/settings');
  return res.data;
}
