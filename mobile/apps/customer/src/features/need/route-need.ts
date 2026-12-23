/**
 * «ماذا تحتاج؟» routing (docs/WHAT_DO_YOU_NEED.md). Pure: no React, no I/O.
 * The same table lives in frontend-client/lib/needs/route-need.ts (apps cannot share
 * code yet); keep the two in sync. Only the paths differ (Expo Router).
 *
 * One screen, one tap: every choice opens the form it needs.
 *   PARTS                                              → open-market quote request
 *   REPAIR · MAINTENANCE · INSTALLATION · MODERNIZATION → «اطلب فني», that service picked
 *   PROJECT                                            → tender (sealed offers from companies)
 *   CABIN                                              → the cabin studio (a factory makes the design)
 */

export type NeedChoice = 'PARTS' | 'REPAIR' | 'MAINTENANCE' | 'INSTALLATION' | 'MODERNIZATION' | 'PROJECT' | 'CABIN';
export type NeedDestination = 'PARTS' | 'TECHNICIAN' | 'TENDER' | 'CABIN';

export interface NeedGroup {
  key: 'parts' | 'work' | 'project';
  choices: readonly NeedChoice[];
}

export const NEED_GROUPS: readonly NeedGroup[] = [
  { key: 'parts', choices: ['PARTS'] },
  { key: 'work', choices: ['REPAIR', 'MAINTENANCE', 'INSTALLATION', 'MODERNIZATION'] },
  { key: 'project', choices: ['PROJECT', 'CABIN'] },
];

/** A technician or a company asks for parts, tenders and cabins; for another technician last. */
export function needGroups(trade: boolean): readonly NeedGroup[] {
  if (!trade) return NEED_GROUPS;
  return [...NEED_GROUPS.filter((g) => g.key !== 'work'), ...NEED_GROUPS.filter((g) => g.key === 'work')];
}

/** The existing create flows. */
export const NEED_ROUTES = {
  PARTS: '/request/new',
  TECHNICIAN: '/technicians/request',
  TENDER: '/tender/new',
  CABIN: '/project/studio',
} as const satisfies Record<NeedDestination, string>;

export function needDestination(choice: NeedChoice): NeedDestination {
  if (choice === 'PARTS') return 'PARTS';
  if (choice === 'CABIN') return 'CABIN';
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
 * still counts KIND (parts, work or a cabin) and SCOPE (a single job or a project).
 */
export function needAnswers(choice: NeedChoice): Array<{ step: 'KIND' | 'SCOPE'; answer: 'PARTS' | 'WORK' | 'CABIN' | 'SINGLE' | 'PROJECT' }> {
  const destination = needDestination(choice);
  if (destination === 'PARTS' || destination === 'CABIN') return [{ step: 'KIND', answer: destination }];
  return [
    { step: 'KIND', answer: 'WORK' },
    { step: 'SCOPE', answer: destination === 'TENDER' ? 'PROJECT' : 'SINGLE' },
  ];
}
