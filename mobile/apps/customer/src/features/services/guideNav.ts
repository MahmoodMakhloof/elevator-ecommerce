/** Where «دليل الصيانة» goes in this app (its screens are shared: packages/core/src/guides). */

import type { ComponentType } from 'react';
import { router } from 'expo-router';
import { WebView } from 'react-native-webview';
import { getT, type GuideNav, type GuideWebProps, type HomeGuideLinks } from '@montra/core';
import { technicianRequestHref } from './technicianRequest';

export const guideNav: GuideNav = {
  webView: WebView as unknown as ComponentType<GuideWebProps>,
  openGuide: (slug, tab) => router.push({ pathname: '/guides/[slug]', params: { slug, ...(tab ? { tab } : {}) } }),
  swapGuide: (slug) => router.replace({ pathname: '/guides/[slug]', params: { slug } }),
  openHub: () => router.replace('/guides'),
  openFaults: (q) => router.push(q ? { pathname: '/fault-codes', params: { q } } : '/fault-codes'),
  openCode: (x) => router.push({ pathname: '/fault-codes/[brand]/[model]/[code]', params: { brand: x.brand, model: x.model, code: x.code } }),
  requestPart: (term, guide) =>
    router.push({
      pathname: '/request/new',
      // `from: 'fault'` is the existing «title + brand + note» prefill of /request/new.
      params: { from: 'fault', title: term.slice(0, 200), note: getT()('common.guides.article.quick.partNote', { guide }).slice(0, 500) },
    }),
  openItem: (id) => router.push({ pathname: '/shop/item/[id]', params: { id } }),
  openShelf: (idOrSlug) => router.push({ pathname: '/shop/category/[id]', params: { id: idOrSlug } }),
  hireTechnician: (title) => router.push(technicianRequestHref({ service: 'repair', ...(title ? { title } : {}) })),
};

/** The block on the home screens (HomeGuide). */
export const homeGuide: HomeGuideLinks = {
  hub: (way) => router.push(way ? { pathname: '/guides', params: { way } } : '/guides'),
  guide: (slug) => guideNav.openGuide(slug),
};
