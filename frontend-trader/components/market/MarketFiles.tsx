"use client";

import * as React from "react";
import { toast } from "react-hot-toast";
import { FileText, Loader2, Paperclip, X } from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { getErrorMessage } from "@/lib/api/errors";
import { useI18n } from "@/lib/i18n";
import { MARKET_FILE_ACCEPT, type MarketFileRef } from "@/lib/market";

/** Private market files: each opens through a short-lived link. */
export function MarketFileList({ files, onRemove }: { files: MarketFileRef[]; onRemove?: (url: string) => void }) {
  const { t } = useI18n();
  if (!files.length) return null;
  return (
    <ul className="space-y-1.5">
      {files.map((f) => (
        <li key={f.url} className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm">
          <FileText className="size-4 shrink-0 text-muted-foreground" />
          <button
            type="button"
            className="min-w-0 flex-1 truncate text-start text-primary hover:underline"
            onClick={() => apiClient.openMarketFile(f.url).catch(() => toast.error(t.market.fileFailed))}
          >
            {f.name}
          </button>
          <span className="text-xs text-muted-foreground" dir="ltr">
            {Math.max(1, Math.round(f.size / 1024))} KB
          </span>
          {onRemove && (
            <button type="button" aria-label={f.name} className="rounded p-1 hover:bg-muted" onClick={() => onRemove(f.url)}>
              <X className="size-3.5" />
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

/** One optional file with the offer (e.g. the customer's sheet filled with prices). */
export function OfferFilePicker({ file, onChange }: { file: MarketFileRef | null; onChange: (f: MarketFileRef | null) => void }) {
  const { t } = useI18n();
  const input = React.useRef<HTMLInputElement>(null);
  const [busy, setBusy] = React.useState(false);
  const pick = async (list: FileList | null) => {
    const f = list?.[0];
    if (!f) return;
    // Same limit as the server (open-market/market-files.ts): fail fast before uploading.
    if (f.size > 10 * 1024 * 1024) {
      toast.error(t.market.fileTooLarge);
      if (input.current) input.current.value = "";
      return;
    }
    setBusy(true);
    try {
      onChange(await apiClient.uploadMarketFile(f));
    } catch (err) {
      toast.error(getErrorMessage(err, t) || t.market.uploadFailed);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{t.market.offerFile}</p>
      {file ? (
        <MarketFileList files={[file]} onRemove={() => onChange(null)} />
      ) : (
        <button type="button" onClick={() => input.current?.click()} className="flex items-center gap-1.5 rounded-md border border-dashed px-3 py-2 text-sm hover:bg-muted">
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Paperclip className="size-4" />}
          {t.market.attachFile}
        </button>
      )}
      <p className="text-xs text-muted-foreground">{t.market.offerFileHint}</p>
      <input ref={input} type="file" accept={MARKET_FILE_ACCEPT} hidden onChange={(e) => void pick(e.target.files)} />
    </div>
  );
}
