/**
 * In-process "a notification row was just created" signal.
 *
 * Side channels (WhatsApp today) subscribe here instead of being injected into
 * NotificationsService, which keeps NotificationsModule free of a circular
 * import and lets the few services that write `prisma.notification.create`
 * directly announce their rows too, without constructor changes.
 *
 * Emitting is fire-and-forget and can never fail the caller: listener
 * exceptions and rejections are swallowed here.
 */
export interface CreatedNotification {
  id: string;
  userId?: string | null;
  traderId?: string | null;
  type?: string;
  title: string;
  message: string;
  link?: string | null;
  /** The stored metadata JSON (ids the app push deep-links with). */
  metadata?: unknown;
}

export type NotificationListener = (n: CreatedNotification) => unknown;

const listeners = new Set<NotificationListener>();

/** Subscribe; returns the unsubscribe function. */
export function onNotificationCreated(listener: NotificationListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function emitNotificationCreated(n: unknown): void {
  if (!n || typeof n !== 'object') return;
  for (const listener of Array.from(listeners)) {
    try {
      const r = listener(n as CreatedNotification) as any;
      if (r && typeof r.then === 'function') r.then(undefined, () => undefined);
    } catch {
      // A side channel must never break the write that triggered it.
    }
  }
}
