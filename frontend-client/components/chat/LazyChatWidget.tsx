"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";

const ChatWidget = dynamic(() => import("./ChatWidget").then((m) => m.ChatWidget), {
  ssr: false,
});

/**
 * The assistant bubble, loaded once the page is idle.
 *
 * It sat in the root layout's first bundle on every page, so a phone parsed
 * the whole chat client (memory, image downscaling, part cards) before the
 * page it was visiting became interactive. Nobody opens the chat in the
 * first second; it now arrives after the main content.
 */
export function LazyChatWidget() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    const show = () => setReady(true);
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(show, { timeout: 4000 });
      return () => w.cancelIdleCallback?.(id);
    }
    const id = window.setTimeout(show, 2500);
    return () => window.clearTimeout(id);
  }, []);

  return ready ? <ChatWidget /> : null;
}
