/**
 * Pilot scope for the customer app (docs/PILOT.md): sections the owner hid
 * disappear from the home. Cached for the session; open while loading or when
 * the API cannot be reached, so nothing ever vanishes by accident.
 */
import { useEffect, useState } from 'react';
import { pilotApi, type PilotScope } from '@montra/core';

let cached: { at: number; value: PilotScope } | null = null;
const TTL_MS = 5 * 60_000;

export function usePilot(): PilotScope {
  const [scope, setScope] = useState<PilotScope>(cached?.value ?? pilotApi.OPEN_PILOT);
  useEffect(() => {
    if (cached && Date.now() - cached.at < TTL_MS) return;
    const ac = new AbortController();
    void pilotApi.scope(ac.signal).then((value) => {
      cached = { at: Date.now(), value };
      setScope(value);
    });
    return () => ac.abort();
  }, []);
  return scope;
}
