/**
 * Old Store-tab route (`/store`), kept so existing links resolve: the Store is
 * now a section opened from Home, at `/shop` (docs/UX_IA.md §1).
 */
import { Redirect } from 'expo-router';

export default function StoreRedirect() {
  return <Redirect href="/shop" />;
}
