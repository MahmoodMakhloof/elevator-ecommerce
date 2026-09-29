import type { SeoArticle } from '../types';
// Revised originals (2026-07) — slugs are live URLs, never rename.
import sparePartsPrices from './spare-parts-prices';
import sparePartsTypes from './spare-parts-types';
import genuineParts from './genuine-parts';
import brands from './brands';
import whenToReplace from './when-to-replace';
// Wave 2026-09 — the highest-demand elevator queries in Egypt
// (see docs/seo/blog-content-plan-2026-09.md).
import elevatorPrices from './elevator-prices';
import installationCost from './installation-cost';
import elevatorTypes from './elevator-types';
import elevatorMachine from './elevator-machine';
import faultCodes from './fault-codes';
import maintenance from './maintenance';
import license from './license';
import shaftDimensions from './shaft-dimensions';
import doors from './doors';
import homeElevator from './home-elevator';
// Wave 3 (2026-09-29) — autocomplete-demand ranked, see the plan's section ج.
import cabinDecor from './cabin-decor';
import externalPanoramic from './external-panoramic';
import controlCard from './control-card';
import accessControl from './access-control';
import chooseCompany from './choose-company';
import emergency from './emergency';
import hydraulic from './hydraulic';
import usedElevator from './used-elevator';
import freightCarLifts from './freight-car-lifts';
import machineOil from './machine-oil';
import renovation from './renovation';
import elderlyLift from './elderly-lift';
import electricity from './electricity';
import oldBuilding from './old-building';
import dumbwaiter from './dumbwaiter';

export const ARTICLES: SeoArticle[] = [
  sparePartsPrices,
  sparePartsTypes,
  genuineParts,
  brands,
  whenToReplace,
  elevatorPrices,
  installationCost,
  elevatorTypes,
  elevatorMachine,
  faultCodes,
  maintenance,
  license,
  shaftDimensions,
  doors,
  homeElevator,
  cabinDecor,
  externalPanoramic,
  controlCard,
  accessControl,
  chooseCompany,
  emergency,
  hydraulic,
  usedElevator,
  freightCarLifts,
  machineOil,
  renovation,
  elderlyLift,
  electricity,
  oldBuilding,
  dumbwaiter,
];
