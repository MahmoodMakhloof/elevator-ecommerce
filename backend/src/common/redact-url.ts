/**
 * URLs that carry a credential in the PATH (not the query): the trader's signed reply link
 * `/public/market/r/<token>`. The token is replaced before the URL reaches a log line, an error
 * response or the error monitor, so a leaked log never leaks a working link.
 */
const TOKEN_PATHS = [/(\/public\/market\/r\/)[^/?#\s]+/gi];

export function redactUrl(url: string | undefined | null): string {
  let out = String(url ?? '');
  for (const re of TOKEN_PATHS) out = out.replace(re, '$1[token]');
  return out;
}
