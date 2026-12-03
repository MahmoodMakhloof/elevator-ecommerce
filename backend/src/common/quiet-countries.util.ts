import { getQuietWindow, isQuietHours } from './quiet-hours';

/**
 * Countries where it is night now (the configured quiet hours, local time).
 * Scheduled customer/trader prompts (deal questions, reminders) leave their
 * rows out of the query (`countryCode: { notIn }`) instead of skipping after a
 * `take`, so one night-time country never starves the others; they go out in
 * the morning. A failed read means "nobody is quiet" (never blocks the sweep).
 */
export async function quietCountryCodes(
  prisma: { country: { findMany: (...args: any[]) => any }; systemSetting: { findMany: (...args: any[]) => any } },
  now: Date,
): Promise<string[]> {
  try {
    const window = await getQuietWindow(prisma);
    const all: Array<{ code: string; timezone: string | null }> = await prisma.country.findMany({ select: { code: true, timezone: true } });
    return all.filter((c) => isQuietHours(c.timezone, now, window)).map((c) => c.code);
  } catch {
    return [];
  }
}
