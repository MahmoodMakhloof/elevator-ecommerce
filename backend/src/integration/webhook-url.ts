import { isIP } from 'net';
import { promises as dns } from 'dns';

/** Private, loopback, link-local and metadata addresses a webhook must never reach in production (SSRF). */
export function isPrivateAddress(address: string): boolean {
  const a = address.toLowerCase();
  if (isIP(a) === 6) {
    if (a === '::1' || a === '::' || a.startsWith('fe80:') || a.startsWith('fc') || a.startsWith('fd')) return true;
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(a);
    return mapped ? isPrivateAddress(mapped[1]) : false;
  }
  const parts = a.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n))) return false;
  const [p, q] = parts;
  return (
    p === 10 ||
    p === 127 ||
    p === 0 ||
    (p === 169 && q === 254) ||
    (p === 172 && q >= 16 && q <= 31) ||
    (p === 192 && q === 168) ||
    (p === 100 && q >= 64 && q <= 127)
  );
}

const strict = () => process.env.NODE_ENV === 'production' && process.env.INTEGRATION_ALLOW_PRIVATE_WEBHOOKS !== 'true';

/** Returns an error message when the URL cannot be a webhook target, else null. Literal checks only (no DNS). */
export function webhookUrlProblem(raw: string): string | null {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return 'Not a valid URL';
  }
  if (u.username || u.password) return 'Credentials in the URL are not allowed';
  if (strict()) {
    if (u.protocol !== 'https:') return 'Webhook URLs must use https';
    const host = u.hostname.replace(/^\[|\]$/g, '').toLowerCase();
    if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.internal') || host.endsWith('.local')) return 'Webhook host is not public';
    if (isIP(host) && isPrivateAddress(host)) return 'Webhook host is not public';
  } else if (u.protocol !== 'https:' && u.protocol !== 'http:') {
    return 'Webhook URLs must be http(s)';
  }
  return null;
}

/** At delivery time: resolve the host and refuse private answers (DNS pointing inward). */
export async function assertPublicHost(raw: string): Promise<void> {
  if (!strict()) return;
  const host = new URL(raw).hostname.replace(/^\[|\]$/g, '');
  const addresses = isIP(host) ? [{ address: host }] : await dns.lookup(host, { all: true });
  if (!addresses.length || addresses.some((x) => isPrivateAddress(x.address))) throw new Error('Webhook host resolves to a non-public address');
}
