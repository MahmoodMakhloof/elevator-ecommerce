"use client";

/**
 * Live "refetch this job" signal for instant technician jobs. The backend emits `job.updated {jobId, version}` to the
 * caller's own `user:<id>` room on the same socket the managed-market chat uses; the page refetches over REST.
 * `live` is true while the socket is connected: pages keep their polling as the fallback but slow it to
 * `LIVE_POLL_MS` (30 s) then, and use their original (fast) interval when the socket is down.
 */
import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import { API_BASE_URL } from "@/lib/api/client";
import { apiOrigin } from "./use-thread-chat";
import { MARKET_CHAT_SOCKET_PATH } from "./types";

export const LIVE_POLL_MS = 30_000;

/** Polling interval to use: the slow one while the socket is live, otherwise the page's own. */
export function pollMs(live: boolean, fallbackMs: number): number {
  return live ? Math.max(LIVE_POLL_MS, fallbackMs) : fallbackMs;
}

export function useJobEvents(enabled: boolean, onUpdated: (jobId: string) => void): { live: boolean } {
  const [live, setLive] = useState(false);
  const cb = useRef(onUpdated);
  cb.current = onUpdated;

  useEffect(() => {
    if (!enabled) return;
    const socket = io(apiOrigin(API_BASE_URL), {
      path: MARKET_CHAT_SOCKET_PATH,
      withCredentials: true,
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionDelay: 1_000,
      reconnectionDelayMax: 15_000,
    });
    socket.on("connect", () => {
      setLive(true);
      // Anything that happened while we were away.
      cb.current("");
    });
    socket.on("disconnect", () => setLive(false));
    socket.on("connect_error", () => setLive(false));
    socket.on("job.updated", (e: { jobId?: string }) => cb.current(String(e?.jobId ?? "")));
    return () => {
      socket.close();
      setLive(false);
    };
  }, [enabled]);

  return { live };
}
