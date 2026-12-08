"use client";

/**
 * «أعمال سابقة» review (v11 roles): a technician's / company's proof photos per
 * service. Shown on the verification detail and the provider page; an admin hides
 * an inappropriate photo (never public again until shown) or shows it back.
 */

import { useState } from "react";
import { toast } from "react-hot-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ErrorState, LoadingState, Section, usePrompt } from "@/components/admin";
import { apiErrorText } from "@/lib/i18n";
import { providersAdmin } from "@/lib/providers";
import { useAsync } from "@/lib/use-async";

export function ProviderWorksReview({ userId }: { userId: string }) {
  const works = useAsync(() => providersAdmin.works(userId), [userId]);
  const { prompt, dialog } = usePrompt();
  const [busy, setBusy] = useState<string | null>(null);

  const toggle = async (photoId: string, hidden: boolean) => {
    let reason: string | null | undefined;
    if (!hidden) {
      reason = await prompt({ title: "إخفاء الصورة", label: "السبب (يراه مقدّم الخدمة، اختياري)", placeholder: "مثال: صورة غير لائقة أو لا تخص العمل", multiline: true, required: false, confirmLabel: "إخفاء" });
      if (reason === null) return;
    }
    setBusy(photoId);
    try {
      if (hidden) await providersAdmin.unhideWorkPhoto(photoId);
      else await providersAdmin.hideWorkPhoto(photoId, reason || undefined);
      toast.success(hidden ? "ظهرت الصورة" : "أُخفيت الصورة");
      works.reload();
    } catch (e) {
      toast.error(apiErrorText(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Section title="أعمال سابقة">
      {dialog}
      {works.error ? (
        <ErrorState error={works.error} onRetry={works.reload} />
      ) : !works.data ? (
        <LoadingState />
      ) : !works.data.length ? (
        <p className="text-sm text-muted-foreground">لم يضف صورًا لأعماله بعد.</p>
      ) : (
        <div className="space-y-5">
          {works.data.map((w) => (
            <div key={w.id} className="space-y-2">
              <p className="text-sm font-semibold">{w.category.nameAr}</p>
              {w.caption && <p className="text-sm text-muted-foreground">{w.caption}</p>}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {w.photos.map((p) => (
                  <div key={p.id} className="space-y-1 rounded-md border p-1">
                    <a href={p.url} target="_blank" rel="noreferrer">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={p.url} alt={w.category.nameAr} className={`aspect-square w-full rounded object-cover ${p.hidden ? "opacity-40" : ""}`} />
                    </a>
                    {p.hidden && <Badge variant="destructive">مخفية{p.hiddenReason ? `: ${p.hiddenReason}` : ""}</Badge>}
                    <Button size="sm" variant="outline" className="w-full" disabled={busy === p.id} onClick={() => void toggle(p.id, p.hidden)}>
                      {p.hidden ? "إظهار" : "إخفاء"}
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </Section>
  );
}
