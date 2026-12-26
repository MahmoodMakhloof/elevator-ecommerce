// Source of truth: packages/guides (synced to the website and the customer app
// by scripts/sync-shared.mjs). Pure TS data: no React, DOM, Next or RN imports.
import { type MaintenanceGuide, type GuideCategory, validateGuides } from './types'
// Electrical
import { overload } from './overload.data'
import { contactor } from './contactor.data'
import { controlCard } from './control-card.data'
import { bridge } from './bridge.data'
import { transformer } from './transformer.data'
import { breaker } from './breaker.data'
import { phaseSequence } from './phase-sequence.data'
import { relay } from './relay.data'
import { inverter } from './inverter.data'
import { motor } from './motor.data'
import { callBox } from './call-box.data'
import { sensors } from './sensors.data'
import { safetyChain } from './safety-chain.data'
// Mechanical
import { brake } from './brake.data'
import { gearbox } from './gearbox.data'
import { governor } from './governor.data'
import { cam } from './cam.data'
import { doorLock } from './door-lock.data'
import { doors } from './doors.data'
import { ropes } from './ropes.data'
import { rails } from './rails.data'
import { counterweight } from './counterweight.data'
import { safetyGear } from './safety-gear.data'
import { pit } from './pit.data'
import { hydraulic } from './hydraulic.data'
// Foundational / appendices
import { voltageCircuits } from './voltage-circuits.data'
import { userGuidelines } from './user-guidelines.data'
import { maintenanceRequirements } from './maintenance-requirements.data'
import { visitChecklist } from './visit-checklist.data'
// Symptom (SEO routing)
import { symNotMoving } from './sym-not-moving.data'
import { symLoudNoise } from './sym-loud-noise.data'
import { symDoors } from './sym-doors.data'
import { symVibration } from './sym-vibration.data'
import { symStopsBetween } from './sym-stops-between.data'

export const ALL_GUIDES: MaintenanceGuide[] = [
  // electrical
  overload, contactor, controlCard, bridge, transformer, breaker,
  phaseSequence, relay, inverter, motor, callBox, sensors, safetyChain,
  // mechanical
  brake, gearbox, ropes, governor, safetyGear, cam, doorLock, doors, rails, counterweight, pit, hydraulic,
  // foundational
  voltageCircuits, userGuidelines, maintenanceRequirements, visitChecklist,
  // symptom
  symNotMoving, symLoudNoise, symDoors, symVibration, symStopsBetween,
]

validateGuides(ALL_GUIDES)

export const guideBySlug = (slug: string): MaintenanceGuide | undefined =>
  ALL_GUIDES.find((g) => g.slug === slug)

export const guidesByCategory = (cat: GuideCategory): MaintenanceGuide[] =>
  ALL_GUIDES.filter((g) => g.category === cat)

export const allGuideSlugs = (): string[] => ALL_GUIDES.map((g) => g.slug)
