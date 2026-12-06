/**
 * Links into the «اطلب فني» request (ServiceJob, POST /service-jobs) with the
 * service pre-selected. Owner decision 2026-12-06: Montra does not install or
 * maintain elevators itself; installation, maintenance, repair and
 * modernization are an open market (technicians and companies send offers,
 * each with its own visit fee and price; the customer deals with them directly).
 * Every former entry to the managed booking (/project/services/new) opens this
 * request instead.
 */

import type { servicesApi } from '@montra/core';

/** Seeded admin-managed category slugs (service_categories) for the managed booking's types. */
export const SERVICE_SLUG_BY_TYPE: Record<string, string> = {
  NEW_INSTALLATION: 'installation',
  MAINTENANCE_CONTRACT: 'maintenance',
  REPAIR: 'repair',
  MODERNIZATION: 'modernization',
};

/** Slugs with a fallback title (`services.request.preset.<slug>`) when the country lacks the category. */
export const PRESET_TITLES: ReadonlySet<string> = new Set(Object.values(SERVICE_SLUG_BY_TYPE));

/** The category slug for a legacy service type (`NEW_INSTALLATION`…), or undefined. */
export function serviceSlugForType(type: unknown): string | undefined {
  return typeof type === 'string' ? SERVICE_SLUG_BY_TYPE[type] : undefined;
}

/** A slug is safe to pass in a URL and to compare (lower-case words joined by hyphens). */
export function cleanServiceSlug(value: unknown): string | undefined {
  const v = Array.isArray(value) ? value[0] : value;
  return typeof v === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v) ? v : undefined;
}

/** The category whose slug matches, if the country offers it. */
export function findCategoryBySlug(list: readonly servicesApi.ServiceCategory[] | null | undefined, slug: string | undefined) {
  if (!slug || !list) return undefined;
  return list.find((c) => c.slug === slug);
}

export interface TechnicianRequestOptions {
  /** Category slug to pre-select (`installation`, `maintenance`…). */
  service?: string;
  /** A one-line title to prefill (used when no category matches, or to add context). */
  title?: string;
}

/** Href of the technician request with the given service pre-selected. */
export function technicianRequestHref(opts: TechnicianRequestOptions = {}) {
  const params: Record<string, string> = {};
  if (opts.service) params.service = opts.service;
  if (opts.title) params.title = opts.title;
  return { pathname: '/technicians/request' as const, params };
}
