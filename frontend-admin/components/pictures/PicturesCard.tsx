"use client";

/** The pictures of a product (several, the first is the main one) or of a category (one), and what can be done with them. */
import * as React from "react";
import { ImageIcon, Loader2, Sparkles, Star, Trash2, Upload } from "lucide-react";
import { toast } from "react-hot-toast";

import { Section, useConfirm } from "@/components/admin";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api/client";
import { formatNumber } from "@/lib/format/format";
import { apiErrorText } from "@/lib/i18n";
import type { PictureKind } from "@/lib/pictures/api";
import { cn } from "@/lib/utils";
import { PictureStudio } from "./PictureStudio";

export interface PicturesCardProps {
  kind: PictureKind;
  id: string;
  name: string;
  pictures: string[];
  /** The one made in the studio, if any. */
  studioPicture?: string | null;
  /** Called with the new list after every change. */
  onChange: (pictures: string[]) => void;
}

export function PicturesCard({ kind, id, name, pictures, studioPicture, onChange }: PicturesCardProps) {
  const [shown, setShown] = React.useState(0);
  const [studio, setStudio] = React.useState({ open: false, session: 0 });
  const [busy, setBusy] = React.useState<"upload" | "change" | null>(null);
  const { confirm, confirmDialog } = useConfirm();
  const input = React.useRef<HTMLInputElement>(null);
  const many = kind === "ITEM";
  const index = Math.min(shown, Math.max(0, pictures.length - 1));
  const current = pictures[index];

  /** Saves the whole list; the first one is what customers see. */
  const save = async (next: string[], done: string) => {
    if (many) await apiClient.updateItem(id, { images: next });
    else await apiClient.updateCategory(id, { image: next[0] ?? null });
    onChange(next);
    toast.success(done);
  };

  const run = async (kindOfWork: "upload" | "change", work: () => Promise<void>) => {
    setBusy(kindOfWork);
    try {
      await work();
    } catch (e) {
      toast.error(apiErrorText(e));
    } finally {
      setBusy(null);
    }
  };

  const upload = (file: File | undefined) => {
    if (!file) return;
    void run("upload", async () => {
      const { url } = await apiClient.uploadImage(file);
      await save(many ? [...pictures, url] : [url], "تمت إضافة الصورة");
      setShown(many ? pictures.length : 0);
    });
  };

  const makeMain = () =>
    void run("change", async () => {
      await save([current, ...pictures.filter((p) => p !== current)], "أصبحت الصورة الأساسية");
      setShown(0);
    });

  const remove = async () => {
    const { confirmed } = await confirm({
      title: "حذف الصورة؟",
      description: pictures.length === 1 ? "لن تبقى صورة، وسيظهر رسم عام مكانها في الموقع." : "تُزال من الموقع والتطبيقين.",
      confirmLabel: "حذف الصورة",
      tone: "destructive",
    });
    if (confirmed) await run("change", () => save(pictures.filter((p) => p !== current), "تم حذف الصورة"));
  };

  return (
    <Section title={many ? "الصور" : "صورة التصنيف"} icon={<ImageIcon />} contentClassName="space-y-4">
      <div className="relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-md border border-border bg-photo">
        {current ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={current} alt={name} className="size-full object-contain p-4" />
        ) : (
          <span className="flex flex-col items-center gap-2 text-sm text-muted-foreground">
            <ImageIcon className="size-8" aria-hidden="true" />
            لا توجد صورة بعد
          </span>
        )}
        {current ? (
          <span className="absolute start-3 top-3 flex gap-2">
            {many && index === 0 && pictures.length > 1 ? <Badge variant="primary">الأساسية</Badge> : null}
            {studioPicture && current === studioPicture ? <Badge variant="success">صورة احترافية</Badge> : null}
          </span>
        ) : null}
      </div>

      {many && pictures.length > 1 ? (
        <div className="flex flex-wrap gap-2">
          {pictures.map((url, i) => (
            <button
              key={url}
              type="button"
              onClick={() => setShown(i)}
              aria-label={`الصورة ${formatNumber(i + 1)}`}
              aria-pressed={i === index}
              className={cn(
                "size-16 overflow-hidden rounded-md border-2 bg-photo p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                i === index ? "border-primary" : "border-border hover:border-muted-foreground",
              )}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt="" className="size-full object-contain" />
            </button>
          ))}
        </div>
      ) : null}

      <Button className="w-full" onClick={() => setStudio((s) => ({ open: true, session: s.session + 1 }))} disabled={!!busy}>
        <Sparkles aria-hidden="true" />
        توليد صورة احترافية
      </Button>
      <div className="flex flex-wrap gap-2">
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            upload(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <Button variant="outline" className="flex-1" onClick={() => input.current?.click()} disabled={!!busy}>
          {busy === "upload" ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Upload aria-hidden="true" />}
          {many || !current ? "رفع صورة" : "تغيير الصورة"}
        </Button>
        {many && index > 0 ? (
          <Button variant="outline" className="flex-1" onClick={makeMain} disabled={!!busy}>
            <Star aria-hidden="true" />
            اجعلها الأساسية
          </Button>
        ) : null}
        {current ? (
          <Button variant="ghost" onClick={() => void remove()} disabled={!!busy} className="text-destructive">
            <Trash2 aria-hidden="true" />
            حذف
          </Button>
        ) : null}
      </div>

      <PictureStudio
        key={studio.session}
        open={studio.open}
        onOpenChange={(open) => setStudio((s) => ({ ...s, open }))}
        kind={kind}
        id={id}
        name={name}
        pictures={current ? [current, ...pictures.filter((p) => p !== current)] : pictures}
        onSaved={(next) => {
          onChange(next);
          setShown(0);
        }}
      />
      {confirmDialog}
    </Section>
  );
}
