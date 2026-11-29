/**
 * OWNER: agent "business-trader" — Sub-order detail: accept, prepare, ship, delivery note.
 * Params: `id`
 *
 * A trader's order IS their sub-order, so the detail lives at /trader/orders/[id].
 * This route stays for old links / future pushes and simply forwards.
 */

import { Redirect, useLocalSearchParams } from 'expo-router';

export default function TraderSubOrderRedirect() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Redirect href={{ pathname: '/trader/orders/[id]', params: { id: String(id ?? '') } }} />;
}
