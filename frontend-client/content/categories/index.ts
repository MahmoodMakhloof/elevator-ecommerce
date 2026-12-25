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
import { doors } from "./doors.data";
import { cabinsAndFixtures } from "./cabins-and-fixtures.data";
import { machinesAndTraction } from "./machines-and-traction.data";
import { controlSystems } from "./control-systems.data";
import { homeLifts } from "./home-lifts.data";
import { accessControl } from "./access-control.data";
import { doorParts } from "./door-parts.data";
import { foldingDoors } from "./folding-doors.data";
import { emergencyRescueDevices } from "./emergency-rescue-devices.data";
import { batteries } from "./batteries.data";
import { photocellsAndLightCurtains } from "./photocells-and-light-curtains.data";
import { governorsAndSafetyGear } from "./governors-and-safety-gear.data";
import { oilsAndLubricants } from "./oils-and-lubricants.data";
import { pushButtonsAndIndicators } from "./push-buttons-and-indicators.data";
import { sheavesAndPulleys } from "./sheaves-and-pulleys.data";
import { ropeAttachments } from "./rope-attachments.data";
import { hydraulicUnits } from "./hydraulic-units.data";
import { cabinAccessories } from "./cabin-accessories.data";
import { relays } from "./relays.data";
import { overloadRelays } from "./overload-relays.data";
import { railsAndFrame } from "./rails-and-frame.data";
import { railBracketsAndFishplates } from "./rail-brackets-and-fishplates.data";
import { counterweightParts } from "./counterweight-parts.data";
import { boltsBeamsAndFixings } from "./bolts-beams-and-fixings.data";
import { electricalComponents } from "./electrical-components.data";
import { transformersAndChargers } from "./transformers-and-chargers.data";
import { safetyComponents } from "./safety-components.data";
import { limitSwitches } from "./limit-switches.data";
import { magneticSwitches } from "./magnetic-switches.data";
import { cablesAndWiring } from "./cables-and-wiring.data";
import { wiresAndRolls } from "./wires-and-rolls.data";
import { terminalsAndTrunking } from "./terminals-and-trunking.data";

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
  // Wave 3 (2026-12-25): the sections people search by their everyday name —
  // «باب اسانسير»، «كابينة اسانسير»، «شفرة اسانسير»، «طرمبة باب»…
  doors,
  cabinsAndFixtures,
  machinesAndTraction,
  controlSystems,
  homeLifts,
  accessControl,
  doorParts,
  foldingDoors,
  emergencyRescueDevices,
  batteries,
  photocellsAndLightCurtains,
  governorsAndSafetyGear,
  oilsAndLubricants,
  pushButtonsAndIndicators,
  sheavesAndPulleys,
  ropeAttachments,
  hydraulicUnits,
  cabinAccessories,
  relays,
  overloadRelays,
  railsAndFrame,
  railBracketsAndFishplates,
  counterweightParts,
  boltsBeamsAndFixings,
  electricalComponents,
  transformersAndChargers,
  safetyComponents,
  limitSwitches,
  magneticSwitches,
  cablesAndWiring,
  wiresAndRolls,
  terminalsAndTrunking,
];

validateCategoryContent(ALL_CATEGORY_CONTENT, allGuideSlugs());

export const categoryContentBySlug = (slug: string): CategoryContent | undefined =>
  ALL_CATEGORY_CONTENT.find((c) => c.slug === slug);
