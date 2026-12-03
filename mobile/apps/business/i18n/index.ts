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
import { provider as providerAr } from './ar/provider';
import { tenders as tendersAr } from './ar/tenders';
import { used as usedAr } from './ar/used';
import { contracts as contractsAr } from './ar/contracts';
import { business as businessAr } from './ar/business';

import { factory as factoryEn } from './en/factory';
import { nav as navEn } from './en/nav';
import { shared as sharedEn } from './en/shared';
import { trader as traderEn } from './en/trader';
import { provider as providerEn } from './en/provider';
import { tenders as tendersEn } from './en/tenders';
import { used as usedEn } from './en/used';
import { contracts as contractsEn } from './en/contracts';
import { business as businessEn } from './en/business';

export const catalogs: Catalogs = {
  ar: { nav: navAr, trader: traderAr, factory: factoryAr, shared: sharedAr, provider: providerAr, tenders: tendersAr, used: usedAr, contracts: contractsAr, business: businessAr },
  en: { nav: navEn, trader: traderEn, factory: factoryEn, shared: sharedEn, provider: providerEn, tenders: tendersEn, used: usedEn, contracts: contractsEn, business: businessEn },
};
