"use client";

import { useState } from "react";
import { Check, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Sends the code's page to a colleague: the phone's own share sheet, or the link copied where there is none. */
export function ShareCode({ url, title, label, copied }: { url: string; title: string; label: string; copied: string }) {
  const [done, setDone] = useState(false);
  const share = async () => {
    try {
      if (navigator.share) return await navigator.share({ title, url });
      await navigator.clipboard.writeText(url);
      setDone(true);
      setTimeout(() => setDone(false), 2500);
    } catch {
      /* closed without sending */
    }
  };
  return (
    <Button type="button" size="lg" variant="ghost" onClick={() => void share()}>
      {done ? <Check className="size-4" /> : <Share2 className="size-4" />}
      <span aria-live="polite">{done ? copied : label}</span>
    </Button>
  );
}
