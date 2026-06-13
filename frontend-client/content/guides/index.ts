import { MaintenanceGuide, GuideCategory, validateGuides } from './types'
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
// Mechanical
import { brake } from './brake.data'
import { gearbox } from './gearbox.data'
import { governor } from './governor.data'
import { cam } from './cam.data'
import { doorLock } from './door-lock.data'
import { doors } from './doors.data'

export const ALL_GUIDES: MaintenanceGuide[] = [
  overload, contactor, controlCard, bridge, transformer, breaker,
  phaseSequence, relay, inverter, motor, callBox, sensors,
  brake, gearbox, governor, cam, doorLock, doors,
]

validateGuides(ALL_GUIDES)

export const guideBySlug = (slug: string): MaintenanceGuide | undefined =>
  ALL_GUIDES.find((g) => g.slug === slug)

export const guidesByCategory = (cat: GuideCategory): MaintenanceGuide[] =>
  ALL_GUIDES.filter((g) => g.category === cat)

export const allGuideSlugs = (): string[] => ALL_GUIDES.map((g) => g.slug)
