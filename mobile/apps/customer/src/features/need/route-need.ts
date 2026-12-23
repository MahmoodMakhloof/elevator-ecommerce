/**
 * «ماذا تحتاج؟» routing (docs/WHAT_DO_YOU_NEED.md). Pure: no React, no I/O.
 * The same table lives in frontend-client/lib/needs/route-need.ts (apps cannot share
 * code yet); keep the two in sync. Only the paths differ (Expo Router).
 *
 * One screen, one tap: every choice opens the form it needs.
 *   PARTS                                              → open-market quote request
 *   REPAIR · MAINTENANCE · INSTALLATION · MODERNIZATION → «اطلب فني», that service picked
 *   PROJECT                                            → tender (sealed offers from companies)
 */

export type NeedChoice = 'PARTS' | 'REPAIR' | 'MAINTENANCE' | 'INSTALLATION' | 'MODERNIZATION' | 'PROJECT';
export type NeedDestination = 'PARTS' | 'TECHNICIAN' | 'TENDER';

export interface NeedGroup {
  key: 'parts' | 'work' | 'project';
  choices: readonly NeedChoice[];
}

export const NEED_GROUPS: readonly NeedGroup[] = [
  { key: 'parts', choices: ['PARTS'] },
  { key: 'work', choices: ['REPAIR', 'MAINTENANCE', 'INSTALLATION', 'MODERNIZATION'] },
  { key: 'project', choices: ['PROJECT'] },
];

/** The existing create flows. */
export const NEED_ROUTES = {
  PARTS: '/request/new',
  TECHNICIAN: '/technicians/request',
  TENDER: '/tender/new',
} as const satisfies Record<NeedDestination, string>;

export function needDestination(choice: NeedChoice): NeedDestination {
  if (choice === 'PARTS') return 'PARTS';
  return choice === 'PROJECT' ? 'TENDER' : 'TECHNICIAN';
}

/** Where a choice leads; a service arrives already picked (its category slug). */
export function needHref(choice: NeedChoice): { pathname: string; params?: Record<string, string> } {
  const destination = needDestination(choice);
  const pathname = NEED_ROUTES[destination];
  return destination === 'TECHNICIAN' ? { pathname, params: { service: choice.toLowerCase() } } : { pathname };
}

/**
 * The analytics answers one tap stands for (docs/ANALYTICS.md, needs.answered): the funnel
 * still counts KIND (parts or work) and SCOPE (a single job or a project).
 */
export function needAnswers(choice: NeedChoice): Array<{ step: 'KIND' | 'SCOPE'; answer: 'PARTS' | 'WORK' | 'SINGLE' | 'PROJECT' }> {
  const destination = needDestination(choice);
  if (destination === 'PARTS') return [{ step: 'KIND', answer: 'PARTS' }];
  return [
    { step: 'KIND', answer: 'WORK' },
    { step: 'SCOPE', answer: destination === 'TENDER' ? 'PROJECT' : 'SINGLE' },
  ];
}
