"use client";

/**
 * One open conversation: REST history first, then the socket for live messages. If the socket is down
 * (blocked proxy, offline) the hook polls the history every few seconds, so a chat always works.
 * Messages are de-duplicated by id (the socket echo and the REST reply can both carry the same one).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { MARKET_CHAT_SOCKET_PATH, type ChatApi, type ChatMessage, type ChatThreadMeta } from "./types";

const POLL_MS = 6_000;

/** The API's origin (the socket path is absolute, so the /api/v1 part of NEXT_PUBLIC_API_URL is dropped). */
export function apiOrigin(apiUrl: string): string {
  try {
    return new URL(apiUrl).origin;
  } catch {
    return typeof window !== "undefined" ? window.location.origin : "";
  }
}

const merge = (a: ChatMessage[], b: ChatMessage[]): ChatMessage[] => {
  const byId = new Map<string, ChatMessage>();
  for (const m of [...a, ...b]) byId.set(m.id, m);
  return [...byId.values()].sort((x, y) => (x.createdAt === y.createdAt ? x.id.localeCompare(y.id) : x.createdAt < y.createdAt ? -1 : 1));
};

export interface UseThreadChat {
  meta: ChatThreadMeta | null;
  messages: ChatMessage[];
  loading: boolean;
  error: string | null;
  live: boolean;
  hasMore: boolean;
  loadMore: () => Promise<void>;
  send: (input: { text?: string; attachments?: string[] }) => Promise<{ ok: true; masked: boolean } | { ok: false; code: string; message: string }>;
}

export function useThreadChat(api: ChatApi, threadId: string, opts: { apiUrl: string; app: string }): UseThreadChat {
  const [meta, setMeta] = useState<ChatThreadMeta | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const cursor = useRef<string | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const apiRef = useRef(api);
  apiRef.current = api;

  const markRead = useCallback(() => {
    if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
    void apiRef.current.read(threadId).catch(() => undefined);
  }, [threadId]);

  // History + meta.
  useEffect(() => {
    let off = false;
    setLoading(true);
    setError(null);
    setMessages([]);
    Promise.all([apiRef.current.thread(threadId), apiRef.current.history(threadId)])
      .then(([m, h]) => {
        if (off) return;
        setMeta(m);
        setMessages(h.items);
        setHasMore(h.hasMore);
        cursor.current = h.nextBefore;
        setLoading(false);
        markRead();
      })
      .catch((e: { response?: { data?: { message?: string } }; message?: string }) => {
        if (off) return;
        setError(e?.response?.data?.message ?? e?.message ?? "تعذّر فتح المحادثة");
        setLoading(false);
      });
    return () => {
      off = true;
    };
  }, [threadId, markRead]);

  // Socket (live) + REST polling while it is down.
  useEffect(() => {
    const socket = io(apiOrigin(opts.apiUrl), {
      path: MARKET_CHAT_SOCKET_PATH,
      withCredentials: true,
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionDelay: 1_000,
      reconnectionDelayMax: 15_000,
    });
    socketRef.current = socket;
    const join = () => {
      socket.emit("thread:join", { threadId }, (ack: { ok?: boolean }) => {
        setLive(!!ack?.ok);
        // Anything sent while we were away.
        void apiRef.current.history(threadId).then((h) => setMessages((cur) => merge(cur, h.items))).catch(() => undefined);
      });
    };
    socket.on("connect", join);
    socket.on("disconnect", () => setLive(false));
    socket.on("connect_error", () => setLive(false));
    socket.on("message:new", (e: { threadId: string; message: ChatMessage }) => {
      if (e.threadId !== threadId) return;
      setMessages((cur) => merge(cur, [e.message]));
      if (e.message.senderRole !== "SYSTEM") markRead();
    });
    return () => {
      socket.emit("thread:leave", { threadId });
      socket.close();
      socketRef.current = null;
      setLive(false);
    };
  }, [threadId, opts.apiUrl, markRead]);

  useEffect(() => {
    if (live) return;
    const t = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      void apiRef.current.history(threadId).then((h) => setMessages((cur) => merge(cur, h.items))).catch(() => undefined);
    }, POLL_MS);
    return () => clearInterval(t);
  }, [live, threadId]);

  const loadMore = useCallback(async () => {
    if (!cursor.current) return;
    const h = await apiRef.current.history(threadId, cursor.current);
    setMessages((cur) => merge(h.items, cur));
    setHasMore(h.hasMore);
    cursor.current = h.nextBefore;
  }, [threadId]);

  const send = useCallback<UseThreadChat["send"]>(
    async (input) => {
      try {
        const r = await apiRef.current.send(threadId, input);
        setMessages((cur) => merge(cur, [r.message, ...(r.notice ? [r.notice] : [])]));
        return { ok: true, masked: r.masked };
      } catch (err) {
        const e = err as { response?: { data?: { code?: string; message?: string } }; message?: string };
        return { ok: false, code: e.response?.data?.code ?? "ERROR", message: e.response?.data?.message ?? e.message ?? "تعذّر الإرسال" };
      }
    },
    [threadId],
  );

  return { meta, messages, loading, error, live, hasMore, loadMore, send };
}
