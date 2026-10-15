/**
 * The design-control v2 layout keys, apart from layout.ts and layout-pro.ts
 * (which import each other): layout.ts builds its key lists from these while
 * it loads, so they must not wait on either module.
 */
export const PRO_DESIGN_KEYS = ["mirrorStyle", "handrailStyle", "ceiling", "floor", "carDoor", "corners", "landing"] as const;
export const PRO_PLACEMENT_KEYS = ["featurePanels", "extraMirrors"] as const;
