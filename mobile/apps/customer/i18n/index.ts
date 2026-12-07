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
import { need as needAr } from './ar/need';
import { projects as projectsAr } from './ar/projects';
import { store as storeAr } from './ar/store';
import { growth as growthAr } from './ar/growth';
import { services as servicesAr } from './ar/services';
import { tenders as tendersAr } from './ar/tenders';
import { used as usedAr } from './ar/used';
import { contracts as contractsAr } from './ar/contracts';
import { provider as providerAr } from './ar/provider';
import { bids as bidsAr } from './ar/bids';
import { onboarding as onboardingAr } from './ar/onboarding';
import { roleHome as roleHomeAr } from './ar/roleHome';
import { journey as journeyAr } from './ar/journey';
import { flows as flowsAr } from './ar/flows';
import { guides as guidesAr } from './ar/guides';
import { buyer as buyerAr } from './ar/buyer';

import { account as accountEn } from './en/account';
import { home as homeEn } from './en/home';
import { market as marketEn } from './en/market';
import { nav as navEn } from './en/nav';
import { need as needEn } from './en/need';
import { projects as projectsEn } from './en/projects';
import { store as storeEn } from './en/store';
import { growth as growthEn } from './en/growth';
import { services as servicesEn } from './en/services';
import { tenders as tendersEn } from './en/tenders';
import { used as usedEn } from './en/used';
import { contracts as contractsEn } from './en/contracts';
import { provider as providerEn } from './en/provider';
import { bids as bidsEn } from './en/bids';
import { onboarding as onboardingEn } from './en/onboarding';
import { roleHome as roleHomeEn } from './en/roleHome';
import { journey as journeyEn } from './en/journey';
import { flows as flowsEn } from './en/flows';
import { guides as guidesEn } from './en/guides';
import { buyer as buyerEn } from './en/buyer';

export const catalogs: Catalogs = {
  ar: { nav: navAr, need: needAr, home: homeAr, market: marketAr, account: accountAr, store: storeAr, projects: projectsAr, growth: growthAr, services: servicesAr, tenders: tendersAr, used: usedAr, contracts: contractsAr, provider: providerAr, bids: bidsAr, onboarding: onboardingAr, roleHome: roleHomeAr, journey: journeyAr, flows: flowsAr, guides: guidesAr, buyer: buyerAr },
  en: { nav: navEn, need: needEn, home: homeEn, market: marketEn, account: accountEn, store: storeEn, projects: projectsEn, growth: growthEn, services: servicesEn, tenders: tendersEn, used: usedEn, contracts: contractsEn, provider: providerEn, bids: bidsEn, onboarding: onboardingEn, roleHome: roleHomeEn, journey: journeyEn, flows: flowsEn, guides: guidesEn, buyer: buyerEn },
};
