/**
 * Lets any button on the site open the floating assistant without wiring a
 * store or props through the layout. `openChat()` dispatches a window event;
 * `ChatWidget` listens for it. The widget is loaded lazily, so a click that
 * lands before it mounted is remembered and picked up on mount.
 */
export const OPEN_CHAT_EVENT = "montra:open-chat";

type OpenChatWindow = Window & { __montraOpenChat?: boolean };

export function openChat() {
  if (typeof window === "undefined") return;
  (window as OpenChatWindow).__montraOpenChat = true;
  window.dispatchEvent(new Event(OPEN_CHAT_EVENT));
}

/** Returns true once if an open was requested before the widget mounted. */
export function takePendingOpen(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as OpenChatWindow;
  const pending = w.__montraOpenChat === true;
  w.__montraOpenChat = false;
  return pending;
}
