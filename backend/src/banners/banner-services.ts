/**
 * Entry cards an admin can put on a home hero banner. Only the key is
 * stored — each client maps it to its own route, icon and copy, so a banner
 * can never point at a broken link.
 */
export const BANNER_SERVICES = [
  'PARTS',
  'PROJECT',
  'CABIN',
  'INSTALLATION',
  'MAINTENANCE',
] as const;

export type BannerService = (typeof BANNER_SERVICES)[number];
