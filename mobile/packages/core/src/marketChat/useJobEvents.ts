/**
 * Live "refetch this job" signal for instant technician jobs. The backend emits `job.updated {jobId, version}` to the
 * user's own room on the managed-market socket; the screen refetches over REST. `live` is true while the socket is
 * connected: screens keep their polling as the fallback but slow it to 30 s then (`pollMs`).
 */
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { io } from 'socket.io-client';
import { config } from '../config';
import { getClientName } from '../api/http';
import { useSession } from '../auth/session';
import { MARKET_CHAT_SOCKET_PATH } from './useThreadChat';

export const LIVE_POLL_MS = 30_000;

/** Polling interval to use: the slow one while the socket is live, otherwise the screen's own. */
export function pollMs(live: boolean, fallbackMs: number): number {
  return live ? Math.max(LIVE_POLL_MS, fallbackMs) : fallbackMs;
}

function originOf(url: string): string {
  const m = /^(https?:\/\/[^/]+)/i.exec(url);
  return m ? m[1] : url;
}

export function useJobEvents(enabled: boolean, onUpdated: (jobId: string) => void): { live: boolean } {
  const token = useSession((s) => s.token);
  const [live, setLive] = useState(false);
  const cb = useRef(onUpdated);
  cb.current = onUpdated;

  useEffect(() => {
    if (!enabled || !token) return;
    const socket = io(originOf(config.apiUrl), {
      path: MARKET_CHAT_SOCKET_PATH,
      auth: { token, client: getClientName() },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 1_000,
      reconnectionDelayMax: 15_000,
    });
    socket.on('connect', () => {
      setLive(true);
      cb.current(''); // anything that happened while we were away
    });
    socket.on('disconnect', () => setLive(false));
    socket.on('connect_error', () => setLive(false));
    socket.on('job.updated', (e: { jobId?: string }) => cb.current(String(e?.jobId ?? '')));
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        if (!socket.connected) socket.connect();
        cb.current('');
      }
    });
    return () => {
      sub.remove();
      socket.close();
      setLive(false);
    };
  }, [enabled, token]);

  return { live };
}
