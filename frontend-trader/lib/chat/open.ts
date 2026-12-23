/**
 * Opens «مساعد مونترا» from anywhere in the portal without props through the layout:
 * `openAssistant()` dispatches a window event, `AssistantWidget` listens for it.
 * On phones the top bar's button uses it (no floating button over the rows' actions).
 */
const OPEN_EVENT = "montra:open-assistant";

export function openAssistant() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(OPEN_EVENT));
}

/** Runs `cb` on every `openAssistant()`; returns the unsubscribe. */
export function onOpenAssistant(cb: () => void): () => void {
  window.addEventListener(OPEN_EVENT, cb);
  return () => window.removeEventListener(OPEN_EVENT, cb);
}
