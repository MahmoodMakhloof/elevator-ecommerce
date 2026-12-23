/**
 * The pages of the provider area («عملي على مونترا» in the account tab, the strip on top of the
 * jobs), in the order they are used. Tenders and maintenance contracts are for verified companies.
 */

import type { Href } from 'expo-router';
import type { IconName, TFunction } from '@montra/core';

export interface WorkLink {
  key: string;
  icon: IconName;
  title: string;
  href: Href;
}

export function workLinks(t: TFunction, company: boolean): WorkLink[] {
  return [
    ...(company
      ? ([
          { key: 'tenders', icon: 'briefcase-outline', title: t('provider.hub.tenders'), href: '/provider/tenders' },
          { key: 'contracts', icon: 'document-text-outline', title: t('provider.hub.contracts'), href: '/provider/contracts' },
        ] as const)
      : []),
    { key: 'profile', icon: 'person-circle-outline', title: t('provider.hub.profile'), href: '/provider/profile' },
    { key: 'works', icon: 'images-outline', title: t('provider.hub.works'), href: '/provider/works' },
    { key: 'reviews', icon: 'star-outline', title: t('provider.profile.reviews'), href: '/provider/reviews' },
    { key: 'earnings', icon: 'cash-outline', title: t('provider.hub.earnings'), href: '/provider/earnings' },
    { key: 'subscription', icon: 'card-outline', title: t('provider.profile.subscription'), href: '/provider/subscription' },
  ];
}
