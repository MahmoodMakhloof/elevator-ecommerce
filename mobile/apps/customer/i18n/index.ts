/**
 * OWNER: foundation. Registers every namespace per language.
 * Feature agents edit only their own namespace files (ar/<ns>.ts, en/<ns>.ts).
 *
 * Adding a language: create i18n/<code>/ with the same files (missing keys
 * fall back to Arabic), import them here and add one `<code>: {...}` entry.
 * Direction (RTL/LTR) is derived automatically from the language code.
 */
import type { Catalogs } from '@montra/core';

import { account as accountAr } from './ar/account';
import { home as homeAr } from './ar/home';
import { market as marketAr } from './ar/market';
import { nav as navAr } from './ar/nav';
import { projects as projectsAr } from './ar/projects';
import { store as storeAr } from './ar/store';
import { growth as growthAr } from './ar/growth';

import { account as accountEn } from './en/account';
import { home as homeEn } from './en/home';
import { market as marketEn } from './en/market';
import { nav as navEn } from './en/nav';
import { projects as projectsEn } from './en/projects';
import { store as storeEn } from './en/store';
import { growth as growthEn } from './en/growth';

export const catalogs: Catalogs = {
  ar: { nav: navAr, home: homeAr, market: marketAr, account: accountAr, store: storeAr, projects: projectsAr, growth: growthAr },
  en: { nav: navEn, home: homeEn, market: marketEn, account: accountEn, store: storeEn, projects: projectsEn, growth: growthEn },
};
