export const INTEGRATION_SCOPES_KEY = 'montra:integrationScopes';

/** What the guard attaches to `request.integrationClient`. */
export interface IntegrationPrincipal {
  id: string;
  name: string;
  scopes: string[];
  keyPrefix: string;
  webhookUrl: string | null;
}
