/** Where «دليل الصيانة» goes in this app (its screens are shared: packages/core/src/guides). No request buttons: a trader reads. */

import type { ComponentType } from 'react';
import { TurboModuleRegistry } from 'react-native';
import { router } from 'expo-router';
import type { GuideNav, GuideWebProps, HomeGuideLinks } from '@montra/core';

/**
 * The WebView joined this app after its first installs, and those still take updates over the air: there the native half
 * is missing and even loading the library throws, so the guide keeps to its pictures until the app is installed again.
 */
function builtInWebView(): ComponentType<GuideWebProps> | null {
  try {
    if (!TurboModuleRegistry.get('RNCWebViewModule')) return null;
    return (require('react-native-webview') as { WebView: ComponentType<GuideWebProps> }).WebView;
  } catch {
    return null;
  }
}

export const guideNav: GuideNav = {
  webView: builtInWebView(),
  openGuide: (slug, tab) => router.push({ pathname: '/guides/[slug]', params: { slug, ...(tab ? { tab } : {}) } }),
  swapGuide: (slug) => router.replace({ pathname: '/guides/[slug]', params: { slug } }),
  openHub: () => router.replace('/guides'),
  openFaults: (q) => router.push(q ? { pathname: '/fault-codes', params: { q } } : '/fault-codes'),
  openCode: (x) => router.push({ pathname: '/fault-codes/[brand]/[model]/[code]', params: { brand: x.brand, model: x.model, code: x.code } }),
};

/** The block on the home screens (HomeGuide). */
export const homeGuide: HomeGuideLinks = {
  hub: (way) => router.push(way ? { pathname: '/guides', params: { way } } : '/guides'),
  guide: (slug) => guideNav.openGuide(slug),
};
