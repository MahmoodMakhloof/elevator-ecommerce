import { allGuideSlugs } from "../guides";
import { type CategoryContent, validateCategoryContent } from "./types";
import { gearedMachines } from "./geared-machines.data";
import { gearlessMachines } from "./gearless-machines.data";
import { contactors } from "./contactors.data";
import { circuitBreakers } from "./circuit-breakers.data";
import { semiAutomaticDoors } from "./semi-automatic-doors.data";
import { automaticDoors } from "./automatic-doors.data";
import { controlCards } from "./control-cards.data";
import { doorLocksAndCams } from "./door-locks-and-cams.data";
import { invertersAndDrives } from "./inverters-and-drives.data";
import { travellingCables } from "./travelling-cables.data";
import { steelWireRopes } from "./steel-wire-ropes.data";
import { guideRails } from "./guide-rails.data";
import { guideShoesAndLiners } from "./guide-shoes-and-liners.data";
import { callStationsAndCops } from "./call-stations-and-cops.data";
import { controlPanels } from "./control-panels.data";

/**
 * Buying-guide content per category, prioritised by Search Console demand
 * (machines, contactors/breakers, doors, control cards). Categories without an
 * entry keep the plain landing page — nothing is published below the quality
 * gate.
 */
export const ALL_CATEGORY_CONTENT: CategoryContent[] = [
  gearedMachines,
  gearlessMachines,
  contactors,
  circuitBreakers,
  semiAutomaticDoors,
  automaticDoors,
  controlCards,
  doorLocksAndCams,
  // Wave 2
  invertersAndDrives,
  travellingCables,
  steelWireRopes,
  guideRails,
  guideShoesAndLiners,
  callStationsAndCops,
  controlPanels,
];

validateCategoryContent(ALL_CATEGORY_CONTENT, allGuideSlugs());

export const categoryContentBySlug = (slug: string): CategoryContent | undefined =>
  ALL_CATEGORY_CONTENT.find((c) => c.slug === slug);
