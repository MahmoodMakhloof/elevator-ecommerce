/** Design styles used to group reference designs (CabinModel.styleCode). */
export const CABIN_STYLES = [
  { code: 'MODERN', name: 'Modern', nameAr: 'عصري', accent: '#3b4a6b' },
  { code: 'CLASSIC', name: 'Classic', nameAr: 'كلاسيكي', accent: '#7a5a3a' },
  { code: 'LUXURY', name: 'Luxury', nameAr: 'فاخر', accent: '#b08d3c' },
  { code: 'MINIMAL', name: 'Minimal', nameAr: 'بسيط', accent: '#9aa0a6' },
  { code: 'NATURE', name: 'Nature', nameAr: 'طبيعي', accent: '#6d7f4e' },
  { code: 'HEALTHCARE', name: 'Healthcare', nameAr: 'رعاية صحية', accent: '#4f8a8b' },
  { code: 'INDUSTRIAL', name: 'Industrial', nameAr: 'صناعي', accent: '#5a5f66' },
] as const;
export type CabinStyleCode = (typeof CABIN_STYLES)[number]['code'];
