/**
 * Old route kept for links and pushes that still say `/notifications`:
 * the notifications now live in the «الرسائل» tab (docs/UX_IA.md §1).
 */
import { Redirect } from 'expo-router';

export default function NotificationsRedirect() {
  return <Redirect href="/inbox" />;
}
