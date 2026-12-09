/** The public client site (where `/r/<token>` lives): FRONTEND_CLIENT_URL, no trailing slash. */
export function clientBaseUrl(env: Record<string, string | undefined> = process.env): string {
  return (env.FRONTEND_CLIENT_URL?.trim() || 'https://montralift.com').replace(/\/+$/, '');
}
