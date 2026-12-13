/**
 * Scopes an integration client can be granted (docs/INTEGRATION_API.md).
 * Least privilege: a client gets only the ones its journey needs.
 */
export const INTEGRATION_SCOPES = {
  /** POST /integration/catalog/match */
  CATALOG_MATCH: 'catalog.match',
  /** POST /integration/rfq-drafts */
  RFQ_DRAFT: 'rfq.draft',
  /** GET /integration/rfq-drafts/:id */
  RFQ_READ: 'rfq.read',
  /** POST /integration/link/start|confirm|revoke */
  LINK_MANAGE: 'link.manage',
} as const;

export type IntegrationScope = (typeof INTEGRATION_SCOPES)[keyof typeof INTEGRATION_SCOPES];

export const ALL_INTEGRATION_SCOPES: IntegrationScope[] = Object.values(INTEGRATION_SCOPES);

export function isIntegrationScope(value: unknown): value is IntegrationScope {
  return typeof value === 'string' && (ALL_INTEGRATION_SCOPES as string[]).includes(value);
}

/** Events a client can receive on its webhook. */
export const INTEGRATION_EVENTS = ['rfq.published', 'rfq.offer_received', 'rfq.closed', 'deal.confirmed'] as const;
export type IntegrationEventType = (typeof INTEGRATION_EVENTS)[number];
