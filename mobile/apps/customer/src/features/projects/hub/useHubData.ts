/**
 * Loads the four previews of the Projects tab in one go. allSettled keeps a
 * failing module (say, maintenance) from blanking the whole tab: each section
 * shows its own data or nothing, and pull-to-refresh retries all.
 */
import { projectsApi, useApi } from '@montra/core';

export interface HubData {
  projects: projectsApi.ProjectSummary[] | null;
  quotes: projectsApi.MyQuoteRequest[] | null;
  cabinOrders: projectsApi.CabinOrder[] | null;
  services: projectsApi.ServiceRequest[] | null;
  contracts: projectsApi.MaintenanceContract[] | null;
  failed: boolean;
}

const ok = <T,>(r: PromiseSettledResult<T>): T | null => (r.status === 'fulfilled' ? r.value : null);

export function useHubData(enabled: boolean) {
  return useApi<HubData>(
    async (signal) => {
      const [p, q, c, s, m] = await Promise.allSettled([
        projectsApi.listProjects(signal),
        projectsApi.myQuoteRequests(signal),
        projectsApi.cabinOrders(signal),
        projectsApi.serviceRequests(signal),
        projectsApi.maintenanceContracts(signal),
      ]);
      const all = [p, q, c, s, m];
      // Everything failing at once is a connectivity problem: surface it as the screen error.
      if (all.every((r) => r.status === 'rejected')) throw (p as PromiseRejectedResult).reason;
      return {
        projects: ok(p),
        quotes: ok(q),
        cabinOrders: ok(c),
        services: ok(s),
        contracts: ok(m),
        failed: all.some((r) => r.status === 'rejected'),
      };
    },
    [],
    { enabled },
  );
}
