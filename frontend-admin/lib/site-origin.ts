/** The storefront's origin, from the API's (api.<host> → <host>), for "open it on the site" links. */
export function siteOrigin(): string {
  try {
    const u = new URL(process.env.NEXT_PUBLIC_API_URL ?? "");
    if (u.hostname.startsWith("api.")) return `${u.protocol}//${u.hostname.slice(4)}`;
    if (u.hostname === "localhost" || u.hostname === "127.0.0.1") return `${u.protocol}//${u.hostname}:3004`;
    return u.origin;
  } catch {
    return "https://montralift.com";
  }
}
