import type { BlogCategorySlug } from './types';

export const CATEGORIES: Array<{
  slug: BlogCategorySlug;
  name: string;
  nameAr: string;
  order: number;
}> = [
  { slug: 'اسعار-المصاعد', name: 'Price Guides', nameAr: 'أدلة الأسعار', order: 1 },
  { slug: 'ادلة-الشراء', name: 'Buying Guides', nameAr: 'أدلة الشراء', order: 2 },
  { slug: 'صيانة-المصاعد', name: 'Maintenance', nameAr: 'الصيانة والأعطال', order: 3 },
];
