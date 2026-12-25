/** Where «دليل الصيانة» goes in this app (its screens are shared: packages/core/src/guides). */

import { router } from 'expo-router';
import { getT, type GuideNav } from '@montra/core';
import { technicianRequestHref } from './technicianRequest';

export const guideNav: GuideNav = {
  openGuide: (slug) => router.push({ pathname: '/guides/[slug]', params: { slug } }),
  openHub: () => router.replace('/guides'),
  openFaults: () => router.push('/fault-codes'),
  openCode: (x) => router.push({ pathname: '/fault-codes/[brand]/[model]/[code]', params: { brand: x.brand, model: x.model, code: x.code } }),
  requestPart: (term, guide) =>
    router.push({
      pathname: '/request/new',
      // `from: 'fault'` is the existing «title + brand + note» prefill of /request/new.
      params: { from: 'fault', title: term.slice(0, 200), note: getT()('common.guides.article.quick.partNote', { guide }).slice(0, 500) },
    }),
  searchPart: (term) => router.push({ pathname: '/shop/search', params: { q: term } }),
  hireTechnician: (title) => router.push(technicianRequestHref({ service: 'repair', ...(title ? { title } : {}) })),
};
