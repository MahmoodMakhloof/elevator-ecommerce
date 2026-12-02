"use client";

import { useRef, useState } from "react";
import { FileText, Loader2, Paperclip, X } from "lucide-react";
import { toast } from "sonner";
import { apiClient } from "@/lib/api/client";
import { MARKET_FILE_ACCEPT, MARKET_FILE_MAX_MB, type MarketFileRef } from "@/lib/market/types";
import { apiError, useMarket } from "./shared";

const kb = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/** A list of private files; each opens through a short-lived link. */
export function MarketFileList({ files, onRemove }: { files: MarketFileRef[]; onRemove?: (url: string) => void }) {
  const { L } = useMarket();
  if (!files.length) return null;
  return (
    <ul className="space-y-1.5">
      {files.map((f) => (
        <li key={f.url} className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm">
          <FileText className="size-4 shrink-0 text-muted-foreground" />
          <button
            type="button"
            className="min-w-0 flex-1 truncate text-start text-electric hover:underline"
            onClick={() => apiClient.openMarketFile(f.url).catch((err) => toast.error(apiError(err, L("تعذّر فتح الملف", "Could not open the file"))))}
          >
            {f.name}
          </button>
          <span className="text-xs text-muted-foreground" dir="ltr">
            {kb(f.size)}
          </span>
          {onRemove && (
            <button type="button" aria-label={L(`حذف ${f.name}`, `Remove ${f.name}`)} className="rounded p-1 hover:bg-muted" onClick={() => onRemove(f.url)}>
              <X className="size-3.5" />
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

/**
 * Attach files (Excel, CSV, PDF, Word, images; 10 MB each). Private: only the
 * request owner and the traders it is sent to can open them. The content of a
 * file cannot be masked like text, hence the warning.
 */
export function MarketFilePicker({
  files,
  onChange,
  max,
  onNeedLogin,
}: {
  files: MarketFileRef[];
  onChange: (files: MarketFileRef[]) => void;
  max: number;
  /** Uploading needs an account; called instead when signed out. */
  onNeedLogin?: () => boolean;
}) {
  const { L } = useMarket();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(0);

  const add = async (list: FileList | null) => {
    if (!list?.length) return;
    if (onNeedLogin && onNeedLogin()) return;
    let current = files;
    for (const file of Array.from(list).slice(0, Math.max(0, max - files.length))) {
      if (file.size > MARKET_FILE_MAX_MB * 1024 * 1024) {
        toast.error(L(`الملف ${file.name} أكبر من ${MARKET_FILE_MAX_MB} ميجابايت`, `${file.name} is larger than ${MARKET_FILE_MAX_MB} MB`));
        continue;
      }
      setBusy((n) => n + 1);
      try {
        const ref = await apiClient.uploadMarketFile(file);
        current = [...current, ref].slice(0, max);
        onChange(current);
      } catch (err) {
        toast.error(apiError(err, L("تعذّر رفع الملف", "Could not upload the file")));
      } finally {
        setBusy((n) => n - 1);
      }
    }
    if (input.current) input.current.value = "";
  };

  return (
    <div className="space-y-2">
      <MarketFileList files={files} onRemove={(url) => onChange(files.filter((f) => f.url !== url))} />
      {files.length < max && (
        <button
          type="button"
          onClick={() => input.current?.click()}
          className="flex items-center gap-1.5 rounded-md border border-dashed px-3 py-2 text-sm hover:bg-muted"
        >
          {busy > 0 ? <Loader2 className="size-4 animate-spin" /> : <Paperclip className="size-4" />}
          {L("إرفاق ملف (Excel أو PDF أو Word أو صورة)", "Attach a file (Excel, PDF, Word or image)")}
        </button>
      )}
      <p className="text-xs text-muted-foreground">
        {L(
          `حتى ${max} ملفات، ${MARKET_FILE_MAX_MB} ميجابايت لكل ملف. لا يمكن إخفاء أرقام الهاتف داخل الملفات، فلا تكتبها فيها.`,
          `Up to ${max} files, ${MARKET_FILE_MAX_MB} MB each. Phone numbers inside files cannot be hidden, so leave them out.`,
        )}
      </p>
      <input ref={input} type="file" accept={MARKET_FILE_ACCEPT} multiple={max > 1} hidden onChange={(e) => void add(e.target.files)} />
    </div>
  );
}
