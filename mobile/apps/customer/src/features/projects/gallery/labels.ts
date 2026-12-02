import type { Locale, projectsApi } from '@montra/core';

/** Arabic title when the UI is Arabic and one exists (titles are written in Arabic first). */
export function galleryTitle(p: Pick<projectsApi.CompletedProject, 'title' | 'titleAr'>, locale: Locale): string {
  return locale === 'ar' ? p.titleAr || p.title : p.title || p.titleAr || '';
}
