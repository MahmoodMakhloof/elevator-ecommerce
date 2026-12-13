/**
 * One open conversation: REST history first, then a socket.io connection for live messages (Bearer token in the
 * handshake). While the socket is down (weak network, proxy) the hook polls the history, and a return to the
 * foreground reconnects and re-reads, so a chat always works. Messages are de-duplicated by id.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { io, type Socket } from 'socket.io-client';
import { config } from '../config';
import { getClientName } from '../api/http';
import { useSession } from '../auth/session';
import { chatHistory, chatRead, chatSend, chatThread, type ChatMessage, type ChatThreadMeta } from './api';

export const MARKET_CHAT_SOCKET_PATH = '/api/v1/market-chat/ws';
const POLL_MS = 6_000;

function originOf(url: string): string {
  const m = /^(https?:\/\/[^/]+)/i.exec(url);
  return m ? m[1] : url;
}

function merge(a: ChatMessage[], b: ChatMessage[]): ChatMessage[] {
  const byId = new Map<string, ChatMessage>();
  for (const m of [...a, ...b]) byId.set(m.id, m);
  return [...byId.values()].sort((x, y) => (x.createdAt === y.createdAt ? x.id.localeCompare(y.id) : x.createdAt < y.createdAt ? -1 : 1));
}

export type SendResult = { ok: true; masked: boolean } | { ok: false; code: string; message: string };

export interface ThreadChat {
  meta: ChatThreadMeta | null;
  messages: ChatMessage[];
  loading: boolean;
  error: string | null;
  live: boolean;
  hasMore: boolean;
  loadMore: () => Promise<void>;
  send: (input: { text?: string; attachments?: string[] }) => Promise<SendResult>;
}

export function useThreadChat(threadId: string): ThreadChat {
  const token = useSession((s) => s.token);
  const [meta, setMeta] = useState<ChatThreadMeta | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const cursor = useRef<string | null>(null);
  const socketRef = useRef<Socket | null>(null);

  const markRead = useCallback(() => {
    if (AppState.currentState !== 'active') return;
    void chatRead(threadId).catch(() => undefined);
  }, [threadId]);

  const refresh = useCallback(() => {
    void chatHistory(threadId)
      .then((h) => setMessages((cur) => merge(cur, h.items)))
      .catch(() => undefined);
  }, [threadId]);

  useEffect(() => {
    let off = false;
    setLoading(true);
    setError(null);
    setMessages([]);
    Promise.all([chatThread(threadId), chatHistory(threadId)])
      .then(([m, h]) => {
        if (off) return;
        setMeta(m);
        setMessages(h.items);
        setHasMore(h.hasMore);
        cursor.current = h.nextBefore;
        setLoading(false);
        markRead();
      })
      .catch((e: { message?: string }) => {
        if (off) return;
        setError(e?.message ?? 'error');
        setLoading(false);
      });
    return () => {
      off = true;
    };
  }, [threadId, markRead]);

  useEffect(() => {
    if (!token) return;
    const socket = io(originOf(config.apiUrl), {
      path: MARKET_CHAT_SOCKET_PATH,
      auth: { token, client: getClientName() },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 1_000,
      reconnectionDelayMax: 15_000,
    });
    socketRef.current = socket;
    socket.on('connect', () => {
      socket.emit('thread:join', { threadId }, (ack: { ok?: boolean }) => {
        setLive(!!ack?.ok);
        refresh();
      });
    });
    socket.on('disconnect', () => setLive(false));
    socket.on('connect_error', () => setLive(false));
    socket.on('message:new', (e: { threadId: string; message: ChatMessage }) => {
      if (e.threadId !== threadId) return;
      setMessages((cur) => merge(cur, [e.message]));
      if (e.message.senderRole !== 'SYSTEM') markRead();
    });
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        if (!socket.connected) socket.connect();
        refresh();
        markRead();
      }
    });
    return () => {
      sub.remove();
      socket.emit('thread:leave', { threadId });
      socket.close();
      socketRef.current = null;
      setLive(false);
    };
  }, [threadId, token, refresh, markRead]);

  useEffect(() => {
    if (live) return;
    const t = setInterval(() => {
      if (AppState.currentState === 'active') refresh();
    }, POLL_MS);
    return () => clearInterval(t);
  }, [live, refresh]);

  const loadMore = useCallback(async () => {
    if (!cursor.current) return;
    const h = await chatHistory(threadId, cursor.current);
    setMessages((cur) => merge(h.items, cur));
    setHasMore(h.hasMore);
    cursor.current = h.nextBefore;
  }, [threadId]);

  const send = useCallback<ThreadChat['send']>(
    async (input) => {
      try {
        const r = await chatSend(threadId, input);
        setMessages((cur) => merge(cur, [r.message, ...(r.notice ? [r.notice] : [])]));
        return { ok: true, masked: r.masked };
      } catch (err) {
        const e = err as { body?: { code?: string; message?: string }; message?: string };
        return { ok: false, code: e.body?.code ?? 'ERROR', message: e.body?.message ?? e.message ?? 'error' };
      }
    },
    [threadId],
  );

  return { meta, messages, loading, error, live, hasMore, loadMore, send };
}
