/** Where «دليل الصيانة» goes in this app (its screens are shared: packages/core/src/guides). No request buttons: a trader reads. */

import { router } from 'expo-router';
import type { GuideNav } from '@montra/core';

export const guideNav: GuideNav = {
  openGuide: (slug) => router.push({ pathname: '/guides/[slug]', params: { slug } }),
  openHub: () => router.replace('/guides'),
  openFaults: () => router.push('/fault-codes'),
  openCode: (x) => router.push({ pathname: '/fault-codes/[brand]/[model]/[code]', params: { brand: x.brand, model: x.model, code: x.code } }),
};
