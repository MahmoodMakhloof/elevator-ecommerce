/**
 * Lets any button on the site open the floating assistant without wiring a
 * store or props through the layout. `openChat()` dispatches a window event;
 * `ChatWidget` listens for it. `openChat(message)` also sends that message as
 * the visitor's first question (the home hero's «اسأل مساعد مونترا» field). The widget is loaded lazily, so a click that
 * lands before it mounted is remembered and picked up on mount.
 */
export const OPEN_CHAT_EVENT = "montra:open-chat";

type OpenChatWindow = Window & { __montraOpenChat?: boolean; __montraChatMessage?: string };

export function openChat(message?: string) {
  if (typeof window === "undefined") return;
  const text = message?.trim();
  if (text) (window as OpenChatWindow).__montraChatMessage = text.slice(0, 1000);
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

/** The message passed to `openChat(message)`, once; undefined when none is waiting. */
export function takePendingMessage(): string | undefined {
  if (typeof window === "undefined") return undefined;
  const w = window as OpenChatWindow;
  const text = w.__montraChatMessage;
  w.__montraChatMessage = undefined;
  return text;
}
