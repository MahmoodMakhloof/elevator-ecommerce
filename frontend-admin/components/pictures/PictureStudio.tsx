"use client";

/**
 * «توليد صورة احترافية»: pick the photo to work from, wait, compare, accept.
 * The server makes the picture (OpenRouter, Muse) on a transparent background;
 * this window frames it, stamps the watermark (lib/pictures/compose.ts) and
 * saves it only when the admin accepts it.
 */
import * as React from "react";
import { Check, CircleAlert, ImageOff, Loader2, RotateCcw, Sparkles, Upload } from "lucide-react";
import { toast } from "react-hot-toast";

import { SegmentedControl } from "@/components/admin";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { apiClient } from "@/lib/api/client";
import { formatNumber } from "@/lib/format/format";
import { apiErrorText } from "@/lib/i18n";
import { pictureStudio, type PictureKind, type PictureMode, type StudioStatus } from "@/lib/pictures/api";
import { composePicture, EmptyPictureError, type ComposedPicture } from "@/lib/pictures/compose";
import { cn } from "@/lib/utils";

const NO_PHOTO = "";
const MAX_NOTE = 300;

type Step = "DRAWING" | "CUTTING" | "FRAMING";
type View =
  | { at: "setup" }
  | { at: "working"; step: Step }
  | { at: "review"; picture: ComposedPicture; preview: string; costUsd: number; saving: boolean };

const MODES: Array<{ value: PictureMode; label: string }> = [
  { value: "STUDIO", label: "تصوير استوديو" },
  { value: "CUTOUT", label: "إزالة الخلفية فقط" },
];
const STEPS: Record<PictureMode, Array<{ key: Step; label: string }>> = {
  STUDIO: [
    { key: "DRAWING", label: "تصوير القطعة في الاستوديو" },
    { key: "CUTTING", label: "إزالة الخلفية" },
    { key: "FRAMING", label: "ضبط الإطار ووضع العلامة المائية" },
  ],
  CUTOUT: [
    { key: "CUTTING", label: "إزالة الخلفية" },
    { key: "FRAMING", label: "ضبط الإطار ووضع العلامة المائية" },
  ],
};
/** Dollars as OpenRouter charges them. */
const usd = (v: number) => `${v.toFixed(v < 0.1 ? 3 : 2).replace(/0$/, "")}$`;

/** Give it a new `key` for every opening: it then starts clean, on the picture there is now. */
export interface PictureStudioProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kind: PictureKind;
  id: string;
  name: string;
  /** Current pictures, the main one first. */
  pictures: string[];
  /** The pictures after saving. */
  onSaved: (pictures: string[]) => void;
}

export function PictureStudio({ open, onOpenChange, kind, id, name, pictures, onSaved }: PictureStudioProps) {
  const [status, setStatus] = React.useState<StudioStatus | null>(null);
  const [view, setView] = React.useState<View>({ at: "setup" });
  const [mode, setMode] = React.useState<PictureMode>("STUDIO");
  const [uploads, setUploads] = React.useState<string[]>([]);
  const [source, setSource] = React.useState<string>(pictures[0] ?? NO_PHOTO);
  const [uploading, setUploading] = React.useState(false);
  const [note, setNote] = React.useState("");
  const [keepOld, setKeepOld] = React.useState(true);
  const [applyToSame, setApplyToSame] = React.useState(true);
  const [problem, setProblem] = React.useState<{ text: string; detail?: string | null } | null>(null);
  const work = React.useRef<AbortController | null>(null);

  const sharedWith = status?.sharedWith ?? 0;
  const choices = [...uploads, ...pictures.filter((p) => !uploads.includes(p))];

  React.useEffect(() => {
    if (!open) return;
    let live = true;
    pictureStudio
      .status(kind, id)
      .then((s) => live && setStatus(s))
      .catch((e) => live && setProblem({ text: apiErrorText(e) }));
    return () => {
      live = false;
      work.current?.abort();
    };
  }, [open, kind, id]);

  const preview = view.at === "review" ? view.preview : null;
  React.useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    setProblem(null);
    try {
      const { url } = await apiClient.uploadImage(file);
      setUploads((u) => [url, ...u]);
      setSource(url);
    } catch (e) {
      setProblem({ text: apiErrorText(e) });
    } finally {
      setUploading(false);
    }
  };

  const generate = async () => {
    setProblem(null);
    const controller = new AbortController();
    work.current?.abort();
    work.current = controller;
    setView({ at: "working", step: mode === "STUDIO" ? "DRAWING" : "CUTTING" });
    try {
      const jobId = await pictureStudio.start({ kind, id, mode, referenceUrl: source || undefined, note: (mode === "STUDIO" && note.trim()) || undefined });
      const job = await pictureStudio.wait(jobId, (step) => setView({ at: "working", step }), controller.signal);
      if (job.status === "FAILED" || !job.picture) {
        setProblem({ text: job.error ?? "تعذّر توليد الصورة. أعد المحاولة.", detail: job.detail });
        setView({ at: "setup" });
        return;
      }
      setView({ at: "working", step: "FRAMING" });
      const picture = await composePicture(`data:${job.picture.mime};base64,${job.picture.base64}`);
      if (controller.signal.aborted) return;
      setView({ at: "review", picture, preview: URL.createObjectURL(picture.file), costUsd: job.costUsd, saving: false });
    } catch (e) {
      if (controller.signal.aborted) return;
      setProblem({ text: e instanceof EmptyPictureError ? "لم يظهر المنتج في الصورة الناتجة. جرّب صورة مصدر أوضح." : apiErrorText(e) });
      setView({ at: "setup" });
    }
  };

  const accept = async () => {
    if (view.at !== "review") return;
    setView({ ...view, saving: true });
    setProblem(null);
    try {
      const saved = await pictureStudio.save({ kind, id, keepOld: keepOld && pictures.length > 0, applyToSame: applyToSame && sharedWith > 0 }, view.picture);
      toast.success(saved.updated > 1 ? `تم اعتماد الصورة لعدد ${formatNumber(saved.updated)} من المنتجات` : "تم اعتماد الصورة");
      onSaved(saved.pictures);
      onOpenChange(false);
    } catch (e) {
      setProblem({ text: apiErrorText(e) });
      setView({ ...view, saving: false });
    }
  };

  const noPhotoForCutout = mode === "CUTOUT" && !source;
  const blocked = !status?.ready || status.leftToday === 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl" onInteractOutside={(e) => view.at !== "setup" && e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{view.at === "review" ? "مراجعة الصورة" : "توليد صورة احترافية"}</DialogTitle>
          <DialogDescription>{name}</DialogDescription>
        </DialogHeader>

        {problem ? <Problem {...problem} /> : null}
        {status && !status.ready ? <Problem text="توليد الصور يحتاج مفتاح OpenRouter في أسرار GitHub (LLM_API_KEY)." /> : null}
        {status?.ready && status.leftToday === 0 ? <Problem text="وصلت إلى الحد اليومي من الصور. يتجدد خلال 24 ساعة." /> : null}

        {view.at === "setup" ? (
          <>
            <div className="space-y-5">
              <div className="space-y-2">
                <SegmentedControl value={mode} onChange={setMode} options={MODES} ariaLabel="طريقة العمل" />
                <p className="text-sm text-muted-foreground">
                  {mode === "STUDIO"
                    ? "تُصوَّر القطعة نفسها من جديد بإضاءة استوديو وبدون خلفية."
                    : "تبقى الصورة كما هي، وتُزال خلفيتها فقط. الأدق إذا كانت صورتك جيدة."}
                </p>
              </div>

              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">صورة المصدر</legend>
                <div className="flex flex-wrap gap-2">
                  {choices.map((url, i) => (
                    <SourceTile key={url} selected={source === url} onSelect={() => setSource(url)} label={uploads.includes(url) ? "الصورة المرفوعة" : `الصورة ${formatNumber(i + 1 - uploads.length)}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={url} alt="" className="size-full object-contain" />
                    </SourceTile>
                  ))}
                  {mode === "STUDIO" ? (
                    <SourceTile selected={source === NO_PHOTO} onSelect={() => setSource(NO_PHOTO)} label="بدون صورة، من الاسم فقط">
                      <span className="flex size-full flex-col items-center justify-center gap-1 bg-muted text-xs text-muted-foreground">
                        <ImageOff className="size-5" aria-hidden="true" />
                        من الاسم
                      </span>
                    </SourceTile>
                  ) : null}
                  <label className="flex size-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-md border-2 border-dashed border-border text-xs text-muted-foreground transition-colors focus-within:ring-2 focus-within:ring-ring hover:bg-muted">
                    <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={uploading} onChange={(e) => void upload(e.target.files?.[0])} />
                    {uploading ? <Loader2 className="size-5 animate-spin" aria-hidden="true" /> : <Upload className="size-5" aria-hidden="true" />}
                    {uploading ? "جارٍ الرفع" : "ارفع صورة"}
                  </label>
                </div>
                <p className="text-xs text-muted-foreground">
                  {source || mode === "CUTOUT"
                    ? "صورة حقيقية وواضحة للقطعة نفسها تعطي أدق نتيجة."
                    : "بدون صورة يرسم الموديل شكلًا عامًا قد يختلف عن القطعة التي تبيعها."}
                </p>
              </fieldset>

              {mode === "STUDIO" ? (
                <div className="space-y-2">
                  <Label htmlFor="picture-note">ملاحظات (اختياري)</Label>
                  <Textarea id="picture-note" rows={2} maxLength={MAX_NOTE} value={note} onChange={(e) => setNote(e.target.value)} placeholder="مثال: أظهر الكابل كاملًا، واحذف الشعار الموجود أعلى الصورة" />
                </div>
              ) : null}
            </div>

            <DialogFooter className="items-center gap-3 sm:justify-between">
              <p className="text-xs text-muted-foreground">
                {status?.ready ? `حوالي ${usd(mode === "STUDIO" ? status.estimatedCostUsd : status.estimatedCostUsd / 2)} من رصيد OpenRouter` : ""}
              </p>
              <Button onClick={() => void generate()} disabled={blocked || uploading || noPhotoForCutout} className="w-full sm:w-auto">
                <Sparkles aria-hidden="true" />
                توليد الصورة
              </Button>
            </DialogFooter>
          </>
        ) : null}

        {view.at === "working" ? (
          <div className="flex flex-col gap-5 py-2 sm:flex-row sm:items-center">
            <Frame>
              {source ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={source} alt="" className="size-full animate-pulse object-contain" />
              ) : (
                <Sparkles className="m-auto size-8 animate-pulse text-muted-foreground" aria-hidden="true" />
              )}
            </Frame>
            <div className="min-w-0 flex-1 space-y-4" role="status" aria-live="polite">
              <ol className="space-y-3">
                {STEPS[mode].map(({ key, label }, i, all) => {
                  const now = all.findIndex((s) => s.key === view.step);
                  return (
                    <li key={key} className={cn("flex items-center gap-3 text-sm", i > now && "text-muted-foreground", i === now && "font-medium")}>
                      <span className="flex size-5 shrink-0 items-center justify-center" aria-hidden="true">
                        {i < now ? <Check className="size-4 text-success" /> : i === now ? <Loader2 className="size-4 animate-spin text-primary" /> : <span className="size-2 rounded-full bg-border" />}
                      </span>
                      {label}
                    </li>
                  );
                })}
              </ol>
              <p className="text-sm text-muted-foreground">يستغرق عادة أقل من دقيقة. اترك هذه النافذة مفتوحة.</p>
            </div>
          </div>
        ) : null}

        {view.at === "review" ? (
          <Review
            view={view}
            source={source}
            check={mode === "STUDIO" && !!source}
            onAgain={() => void generate()}
            onBack={() => setView({ at: "setup" })}
            onAccept={() => void accept()}
          >
            {kind === "ITEM" && pictures.length > 0 ? <Option checked={keepOld} onChange={setKeepOld} label="احتفظ بالصورة الحالية بعد الصورة الجديدة" /> : null}
            {kind === "ITEM" && sharedWith > 0 ? (
              <Option checked={applyToSame} onChange={setApplyToSame} label={`طبّقها أيضًا على المنتجات التي تستخدم الصورة الحالية نفسها (${formatNumber(sharedWith)})`} />
            ) : null}
          </Review>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

const GROUNDS = [
  { value: "light", label: "فاتحة", className: "bg-photo" },
  { value: "dark", label: "داكنة", className: "bg-foreground" },
] as const;

function Review({
  view, source, check, onAgain, onBack, onAccept, children,
}: {
  view: Extract<View, { at: "review" }>;
  source: string;
  /** The model redrew the part: it has to be compared with the photo. */
  check: boolean;
  onAgain: () => void;
  onBack: () => void;
  onAccept: () => void;
  children?: React.ReactNode;
}) {
  const [ground, setGround] = React.useState<(typeof GROUNDS)[number]["value"]>("light");
  return (
    <>
      <div className="space-y-4">
        <div className={cn("grid gap-3", source && "grid-cols-2")}>
          {source ? (
            <figure className="space-y-2">
              <Frame full>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={source} alt="صورة المصدر" className="size-full object-contain" />
              </Frame>
              <figcaption className="text-center text-xs text-muted-foreground">المصدر</figcaption>
            </figure>
          ) : null}
          <figure className={cn("space-y-2", !source && "mx-auto w-full max-w-sm")}>
            <Frame full className={GROUNDS.find((g) => g.value === ground)!.className}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={view.preview} alt="الصورة الجديدة" className="size-full object-contain" />
            </Frame>
            <figcaption className="text-center text-xs font-medium">الجديدة</figcaption>
          </figure>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SegmentedControl value={ground} onChange={setGround} options={GROUNDS.map(({ value, label }) => ({ value, label }))} ariaLabel="خلفية المعاينة" />
          {view.costUsd > 0 ? <span className="numeric text-xs text-muted-foreground">{`التكلفة ${usd(view.costUsd)}`}</span> : null}
        </div>
        {view.picture.backgroundLeft ? <Problem text="بقي جزء من الخلفية. جرّب التوليد مرة أخرى أو صورة مصدر أوضح." /> : null}
        {check ? (
          <p className="rounded-md bg-info-soft px-4 py-3 text-sm text-info">
            قارنها بصورة المصدر قبل الاعتماد: الشكل، وعدد الفتحات والأزرار، والكتابة المطبوعة على القطعة.
          </p>
        ) : null}
        <div>{children}</div>
      </div>
      <DialogFooter className="gap-2">
        <Button variant="ghost" onClick={onBack} disabled={view.saving}>
          تغيير المصدر
        </Button>
        <Button variant="outline" onClick={onAgain} disabled={view.saving}>
          <RotateCcw aria-hidden="true" />
          توليد مرة أخرى
        </Button>
        <Button onClick={onAccept} disabled={view.saving}>
          {view.saving ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Check aria-hidden="true" />}
          اعتماد الصورة
        </Button>
      </DialogFooter>
    </>
  );
}

function Frame({ full = false, className, children }: { full?: boolean; className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("flex aspect-square overflow-hidden rounded-md border border-border bg-photo p-2", full ? "w-full" : "w-40 shrink-0", className)}>{children}</div>
  );
}

function SourceTile({ selected, onSelect, label, children }: { selected: boolean; onSelect: () => void; label: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      aria-label={label}
      className={cn(
        "size-20 overflow-hidden rounded-md border-2 bg-photo p-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        selected ? "border-primary" : "border-border hover:border-muted-foreground",
      )}
    >
      {children}
    </button>
  );
}

function Option({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
      <Switch checked={checked} onCheckedChange={onChange} />
      {label}
    </label>
  );
}

function Problem({ text, detail }: { text: string; detail?: string | null }) {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-md bg-destructive-soft px-4 py-3 text-sm text-destructive">
      <CircleAlert className="mt-1 size-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0">
        {text}
        {detail ? <bdi dir="ltr" className="mt-1 block text-xs opacity-80">{detail}</bdi> : null}
      </span>
    </div>
  );
}
