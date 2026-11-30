/**
 * OWNER: agent "customer-store".
 * Which price list the signed-in account sees: 'TECHNICIAN' / 'COMPANY' for a
 * verified pro (User.proType is set only once verified), 'regular' for
 * everyone else. Catalogue lists and the item screen put it in their reload
 * keys, so signing in/out or getting verified refetches the prices instead of
 * keeping another account's (or the guest) prices on screen.
 */

import { useSession } from '@montra/core';

export type PriceScope = 'TECHNICIAN' | 'COMPANY' | 'regular';

export function usePriceScope(): PriceScope {
  return useSession((s) => {
    const type = s.status === 'signedIn' ? s.user?.proType : null;
    return type === 'TECHNICIAN' || type === 'COMPANY' ? type : 'regular';
  });
}
