/**
 * Mode-neutral entry to a tab, for app links (+native-intent) that cannot know the mode:
 * `/account/open/finance` → `/(trader)/finance` or `/(factory)/finance`. Every tab name
 * exists in both groups (mobile/AGENTS.md §2); an unknown name opens the mode's home.
 * The group layouts still apply the team-role and mode guards.
 */

import { Redirect, useLocalSearchParams, type Href } from 'expo-router';
import { Loading, useSession } from '@montra/core';
import { MODE_HOME, SIGN_IN_ROUTE, useBusinessMode } from '../../../src/lib/mode';

const TABS = ['inbox', 'products', 'catalog', 'finance', 'team', 'account'] as const;
type Tab = (typeof TABS)[number];

export default function OpenTabRoute() {
  const { tab } = useLocalSearchParams<{ tab: string }>();
  const status = useSession((s) => s.status);
  const mode = useBusinessMode();
  if (status === 'loading') return <Loading />;
  if (status === 'signedOut') return <Redirect href={SIGN_IN_ROUTE} />;
  if (!mode) return <Redirect href="/" />;
  if (mode === 'unsupported') return <Redirect href={MODE_HOME.unsupported} />;
  const name = TABS.includes(tab as Tab) ? (tab as Tab) : 'inbox';
  // products is the trader tab, catalog the factory one.
  const target = mode === 'trader' && name === 'catalog' ? 'products' : mode === 'factory' && name === 'products' ? 'catalog' : name;
  return <Redirect href={`/(${mode})/${target}` as Href} />;
}
