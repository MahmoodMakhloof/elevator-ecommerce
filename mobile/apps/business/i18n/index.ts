/**
 * OWNER: foundation. Registers every namespace per language.
 * Feature agents edit only their own namespace files (ar/<ns>.ts, en/<ns>.ts).
 *
 * Adding a language: create i18n/<code>/ with the same files (missing keys
 * fall back to Arabic), import them here and add one `<code>: {...}` entry.
 */
import type { Catalogs } from '@montra/core';

import { factory as factoryAr } from './ar/factory';
import { nav as navAr } from './ar/nav';
import { shared as sharedAr } from './ar/shared';
import { trader as traderAr } from './ar/trader';
import { tenders as tendersAr } from './ar/tenders';
import { used as usedAr } from './ar/used';
import { contracts as contractsAr } from './ar/contracts';
import { business as businessAr } from './ar/business';
import { flows as flowsAr } from './ar/flows';

import { factory as factoryEn } from './en/factory';
import { nav as navEn } from './en/nav';
import { shared as sharedEn } from './en/shared';
import { trader as traderEn } from './en/trader';
import { tenders as tendersEn } from './en/tenders';
import { used as usedEn } from './en/used';
import { contracts as contractsEn } from './en/contracts';
import { business as businessEn } from './en/business';
import { flows as flowsEn } from './en/flows';
import { seller as sellerAr } from './ar/seller';
import { seller as sellerEn } from './en/seller';

export const catalogs: Catalogs = {
  ar: { nav: navAr, trader: traderAr, factory: factoryAr, shared: sharedAr, tenders: tendersAr, used: usedAr, contracts: contractsAr, business: businessAr, flows: flowsAr, seller: sellerAr },
  en: { nav: navEn, trader: traderEn, factory: factoryEn, shared: sharedEn, tenders: tendersEn, used: usedEn, contracts: contractsEn, business: businessEn, flows: flowsEn, seller: sellerEn },
};
