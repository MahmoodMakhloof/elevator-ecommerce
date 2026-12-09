/**
 * Pilot scope for the business app (docs/PILOT.md): sections the owner hid
 * leave the showcase and shortcuts. Open while loading or offline.
 */
import { useEffect, useState } from 'react';
import { pilotApi, type PilotScope } from '@montra/core';

let cached: { at: number; value: PilotScope } | null = null;
const TTL_MS = 5 * 60_000;

export function usePilot(): PilotScope {
  const [scope, setScope] = useState<PilotScope>(cached?.value ?? pilotApi.OPEN_PILOT);
  useEffect(() => {
    if (cached && Date.now() - cached.at < TTL_MS) return undefined;
    const ac = new AbortController();
    void pilotApi.scope(ac.signal).then((value) => {
      cached = { at: Date.now(), value };
      setScope(value);
    });
    return () => ac.abort();
  }, []);
  return scope;
}
