// Art direction for the customer-site photo set + hero video (redesign Wave 0, Task 11).
// Every still is generated as `${STYLE} ${shot.prompt}` by scripts/media/generate.ts.

export type Aspect = '16:9' | '4:3' | '1:1' | '3:4'

export const STYLE = 'Photorealistic architectural photography, 35mm, late-afternoon warm sunlight against cool deep-navy shadows, brushed stainless steel and glass, premium and calm, Egyptian/Gulf modern architecture, natural colour grade with navy (#0B1B33) shadows and subtle blue (#0A7BE8) accents, no text, no logos, no watermarks, no faces looking at the camera.'

export const SHOTS: { id: string; aspect: Aspect; prompt: string }[] = [
  { id: 'hero', aspect: '16:9', prompt: 'Inside a luxurious modern elevator cabin with brushed stainless walls, mirror back wall and warm cove lighting, doors half-open onto a marble lobby of a Cairo residential tower' },
  { id: 'intent-parts', aspect: '3:4', prompt: 'Close-up of new elevator spare parts arranged on a clean steel workbench: traction sheave, door operator, control board, guide shoes' },
  { id: 'intent-install', aspect: '3:4', prompt: 'Elevator shaft under construction in a new Egyptian residential building, technician in navy uniform aligning guide rails, seen from behind' },
  { id: 'intent-maintenance', aspect: '3:4', prompt: 'Elevator technician in navy uniform inspecting an open landing door with a flashlight, seen from the side' },
  { id: 'intent-cabin', aspect: '3:4', prompt: 'Premium elevator cabin interior with wood-effect HPL panels, stainless handrail and ceiling LED panel' },
  { id: 'install-site', aspect: '4:3', prompt: 'Modern mid-rise building under construction in New Cairo at golden hour, elevator core visible' },
  { id: 'install-lobby', aspect: '4:3', prompt: 'Finished elegant residential lobby with two stainless elevator doors and marble floor' },
  { id: 'maint-technician', aspect: '4:3', prompt: 'Technician in navy uniform with tablet checking an elevator control cabinet, seen from behind' },
  { id: 'maint-machine-room', aspect: '4:3', prompt: 'Clean modern elevator machine room with gearless traction machine and controller cabinet' },
  { id: 'maint-control', aspect: '4:3', prompt: 'Macro of an elevator controller board with neat cabling, shallow depth of field' },
  { id: 'cabin-luxury', aspect: '4:3', prompt: 'Luxury elevator cabin with gold mirror stainless panels and stone floor' },
  { id: 'cabin-residential', aspect: '4:3', prompt: 'Bright residential elevator cabin with hairline stainless and soft ceiling light' },
  { id: 'cabin-panoramic', aspect: '4:3', prompt: 'Panoramic glass elevator on a modern office atrium, city view' },
  { id: 'about-team', aspect: '16:9', prompt: 'Team of engineers in navy uniforms reviewing elevator drawings around a table, seen from behind and side, modern office' },
  { id: 'about-hq', aspect: '16:9', prompt: 'Modern glass office building facade in the New Administrative Capital at dusk' },
  { id: 'contractors-site', aspect: '16:9', prompt: 'Construction site of a high-rise with cranes, engineers with hard hats reviewing plans, seen from behind' },
  { id: 'help', aspect: '16:9', prompt: 'Calm customer-support desk with headset and laptop in a bright modern office, no visible faces' },
  { id: 'empty-state', aspect: '1:1', prompt: 'Minimal empty elevator cabin with doors open, soft light, lots of negative space' },
]

export const VIDEO_PROMPT = 'Slow cinematic dolly-in toward modern elevator doors opening onto a luxurious stainless cabin with warm cove lighting, marble lobby, calm, 8 seconds, no people, no text'
