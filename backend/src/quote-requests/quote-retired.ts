import { GoneException } from '@nestjs/common';

/**
 * The storefront's manual quote-request flow (a cart with unpriced items sent
 * to the Montra team, who priced it by hand) is retired for NEW use
 * (docs/STORE.md "Unpriced items"). A cart with unpriced items now posts an
 * open-market multi-line request (QuoteToMarketService → OpenMarketService.createRequest)
 * so traders answer it; the priced items stay in the cart.
 *
 * Retired (410 Gone, code QUOTE_REQUESTS_RETIRED): POST /quote-requests.
 * Still served (history): POST /quote-requests/access (+ accept / decline of an
 * existing quote), GET /quote-requests/mine and every admin route. No table is dropped.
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
