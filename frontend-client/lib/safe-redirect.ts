/**
 * Resolve a user-supplied post-login target (`?redirect=`) to a same-origin
 * path, or `null` when it must not be followed.
 *
 * A prefix check such as `/^\/(?![/\\])/` is not enough: URL parsers strip
 * tab/newline characters, so "/\t/evil.com" passes the check and still
 * navigates to //evil.com. Instead, refuse any control character or
 * whitespace outright, let the platform URL parser resolve the target against
 * our own origin, and accept it only if the origin is unchanged. The returned
 * value is rebuilt from the parsed URL, so what we navigate to is exactly what
 * we validated.
 */
export function safeRedirectPath(
  target: string | null | undefined,
  origin: string,
): string | null {
  if (!target) return null;
  // Control characters (C0, DEL, C1) and any Unicode whitespace.
  if (/[\u0000-\u001F\u007F-\u009F\s]/.test(target)) return null;
  // Only accept paths; an absolute URL to our own origin gains nothing.
  if (!target.startsWith("/")) return null;

  let url: URL;
  try {
    url = new URL(target, origin);
  } catch {
    return null;
  }
  if (url.origin !== origin) return null;

  return url.pathname + url.search + url.hash;
}

/** Where signing in or up leads back to. */
export interface AuthTarget {
  /** Same-origin path, or null: the person's own home. */
  path: string | null;
  /** `?redirect=`: a members' page sent the visitor here, so leaving without signing in must not go back to it. */
  required: boolean;
  /** The same target as a query string, for the link between sign-in and sign-up. */
  query: string;
}

/** `?redirect=` comes from a page that needs an account; `?next=` from the header, on a page open to everyone. */
export function readAuthTarget(search: string, origin: string): AuthTarget {
  const q = new URLSearchParams(search);
  const required = safeRedirectPath(q.get("redirect"), origin);
  const path = required ?? safeRedirectPath(q.get("next"), origin);
  return { path, required: !!required, query: path ? `?${required ? "redirect" : "next"}=${encodeURIComponent(path)}` : "" };
}
