import { GoneException } from '@nestjs/common';

/**
 * The storefront's manual quote requests (a cart with unpriced items sent to
 * the Montra team, who priced it by hand) are removed; their rows are in
 * archive_quote_requests / archive_quote_request_items (docs/ARCHIVE.md).
 * Unpriced items go to the open market (POST /quote-requests/to-market).
 * Old routes answer 410 Gone, code QUOTE_REQUESTS_RETIRED, for one release.
 */
export const QUOTE_REQUESTS_RETIRED_CODE = 'QUOTE_REQUESTS_RETIRED';

export function quoteRequestsGone(): GoneException {
  return new GoneException({
    statusCode: 410,
    error: 'Gone',
    code: QUOTE_REQUESTS_RETIRED_CODE,
    message:
      'Montra no longer prices carts by hand. Items without a price are posted to the open market (POST /quote-requests/to-market) so traders send offers.',
  });
}
