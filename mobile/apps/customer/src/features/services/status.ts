/** OWNER: agent "PROVIDERS". Badge tones for job statuses. */
import type { BadgeTone, servicesApi } from '@montra/core';

export function jobStatusTone(s: servicesApi.ServiceJobStatus): BadgeTone {
  return s === 'OPEN' ? 'success' : s === 'CLOSED' ? 'primary' : 'neutral';
}
