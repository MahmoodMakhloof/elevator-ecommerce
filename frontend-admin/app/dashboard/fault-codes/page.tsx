"use client";

/**
 * GROWTH ITEM 3 — fault-code library (docs/FAULT_CODES.md).
 * Each code belongs to one control/inverter model and carries its source (the
 * manufacturer's manual, or the verified technician who checked it). Nothing is
 * public until it is marked reviewed here, and editing a reviewed code's content
 * sends it back to draft. Never paste generic code tables or AI-written meanings:
 * the same code means different things on different boards.
 * API: /admin/fault-codes/*.
 */

import { useMemo, useState } from "react";
import { CheckCircle2, Download, FileSpreadsheet, Pencil, Plus, Trash2, Undo2, Upload } from "lucide-react";
import { toast } from "react-hot-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { DateText, EmptyState, ErrorState, FilterTabs, LoadingState, PageHeader, Pagination, SearchInput, Section, useConfirm } from "@/components/admin";
import { SegmentDisplay, SegmentTile } from "@/components/fault-codes/SegmentDisplay";
import { apiClient } from "@/lib/api/client";
import {
  errorText,
  faultCodesApi,
  KIND_AR,
  linesToText,
  PROBLEM_AR,
  SOURCE_AR,
  STATUS_AR,
  textToLines,
  type FaultBrand,
  type FaultBrandKind,
  type FaultCode,
  type FaultCodeInput,
  type FaultSource,
  type FaultStatus,
  type ImportReport,
} from "@/lib/fault-codes";
import { TOPICS, toggleBar } from "@/lib/fault-codes-reader";
import { siteOrigin } from "@/lib/site-origin";
import { useAsync } from "@/lib/use-async";

const n = (v: number) => v.toLocaleString("ar-EG-u-nu-latn");
function saveBlob(name: string, blob: Blob) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export default function FaultCodesPage() {
  const brands = useAsync(() => faultCodesApi.brands(), []);
  const [tab, setTab] = useState("queue");
  const [editing, setEditing] = useState<FaultCode | "new" | null>(null);
  const [listVersion, setListVersion] = useState(0);
  const refresh = () => {
    setListVersion((v) => v + 1);
    brands.reload?.();
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="أكواد الأعطال"
        description="مكتبة أكواد أعطال الكنترول والانفرتر، كل كود مربوط بطراز محدد وله مصدر. مفيش كود بيظهر في الموقع قبل ما يتعمله «تمت المراجعة»، وأي تعديل في محتوى كود منشور بيرجّعه مسودة. ممنوع نسخ جداول عامة أو كتابة معاني بالذكاء الاصطناعي."
        actions={
          <Button onClick={() => setEditing("new")} disabled={!brands.data?.some((b) => b.models.length)}>
            <Plus className="size-4" /> كود جديد
          </Button>
        }
      />

      <Tabs value={tab} onValueChange={setTab} dir="rtl">
        <TabsList>
          <TabsTrigger value="queue">قائمة المراجعة</TabsTrigger>
          <TabsTrigger value="all">كل الأكواد</TabsTrigger>
          <TabsTrigger value="brands">الماركات والطرازات</TabsTrigger>
          <TabsTrigger value="import">استيراد Excel</TabsTrigger>
        </TabsList>
        <TabsContent value="queue">
          <CodesList key={`q${listVersion}`} fixedStatus="DRAFT" brands={brands.data ?? []} onEdit={setEditing} onChanged={refresh} />
        </TabsContent>
        <TabsContent value="all">
          <CodesList key={`a${listVersion}`} brands={brands.data ?? []} onEdit={setEditing} onChanged={refresh} />
        </TabsContent>
        <TabsContent value="brands">
          {brands.loading ? <LoadingState /> : brands.error ? <ErrorState error={brands.error} onRetry={brands.reload} /> : <BrandsPanel brands={brands.data ?? []} onChanged={refresh} />}
        </TabsContent>
        <TabsContent value="import">
          <ImportPanel onDone={refresh} />
        </TabsContent>
      </Tabs>

      {editing ? (
        <CodeDialog
          brands={brands.data ?? []}
          codeId={editing === "new" ? null : editing.id}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            refresh();
          }}
        />
      ) : null}
    </div>
  );
}

// ───────────────────────────────────────────────────────── codes list

function CodesList({
  fixedStatus,
  brands,
  onEdit,
  onChanged,
}: {
  fixedStatus?: FaultStatus;
  brands: FaultBrand[];
  onEdit: (c: FaultCode) => void;
  onChanged: () => void;
}) {
  const [status, setStatus] = useState<"ALL" | FaultStatus>(fixedStatus ?? "ALL");
  const [brandId, setBrandId] = useState("ALL");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const { confirm, confirmDialog } = useConfirm();
  const list = useAsync(
    () =>
      faultCodesApi.codes({
        status: status === "ALL" ? undefined : status,
        brandId: brandId === "ALL" ? undefined : brandId,
        q: q.trim() || undefined,
        page,
        limit: 30,
      }),
    [status, brandId, q, page],
  );

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      toast.success(ok);
      list.reload?.();
      onChanged();
    } catch (e) {
      toast.error(errorText(e, "مقدرناش نكمّل"));
    }
  };

  const review = async (c: FaultCode) => {
    const r = await confirm({
      title: `نشر الكود ${c.code} (${c.model.brand.name} ${c.model.name})؟`,
      description: `اتأكد إن المعنى مطابق للمصدر: ${SOURCE_AR[c.sourceType]} — ${c.sourceNote}. بعد النشر هيظهر في الموقع ومحركات البحث.`,
      confirmLabel: "تمت المراجعة، انشر",
    });
    if (r.confirmed) await act(() => faultCodesApi.review(c.id), "اتنشر");
  };

  return (
    <Section title={fixedStatus ? "أكواد مستنية مراجعة" : "الأكواد"}>
      {confirmDialog}
      <div className="mb-3 flex flex-wrap items-center gap-3">
        {!fixedStatus ? (
          <FilterTabs
            variant="segmented"
            value={status}
            onChange={(v) => {
              setStatus(v);
              setPage(1);
            }}
            options={[
              { value: "ALL", label: "الكل" },
              { value: "DRAFT", label: "مسودة", count: list.data?.drafts },
              { value: "REVIEWED", label: "منشور" },
            ]}
          />
        ) : null}
        <Select
          value={brandId}
          onValueChange={(v) => {
            setBrandId(v);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">كل الماركات</SelectItem>
            {brands.map((b) => (
              <SelectItem key={b.id} value={b.id}>
                {b.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <SearchInput
          value={q}
          onChange={(v) => {
            setQ(v);
            setPage(1);
          }}
          placeholder="ابحث بالكود أو المعنى"
          debounceMs={300}
        />
      </div>
      {list.loading && !list.data ? (
        <LoadingState />
      ) : list.error ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : !list.data?.data.length ? (
        <EmptyState title={fixedStatus ? "مفيش أكواد مستنية مراجعة" : "لسه مفيش أكواد"} description="ضيف كود من «كود جديد» أو ارفع ملف Excel من تبويب الاستيراد." />
      ) : (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>الكود</TableHead>
                <TableHead>الماركة / الطراز</TableHead>
                <TableHead>المعنى</TableHead>
                <TableHead>المصدر</TableHead>
                <TableHead>الحالة</TableHead>
                <TableHead>آخر تعديل</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.data.data.map((c) => (
                <TableRow key={c.id}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      {c.segments || c.displayNoteAr ? <SegmentTile lit={c.segments ?? ""} flashing={!c.segments} label={`شكل الكود ${c.code} على الشاشة`} /> : null}
                      <span dir="ltr" className="font-mono font-semibold">
                        {c.code}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="font-semibold">{c.model.brand.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {c.model.name}
                      {c.model.version ? ` · ${c.model.version}` : ""}
                    </div>
                  </TableCell>
                  <TableCell className="max-w-xs">
                    <div className="line-clamp-2 text-sm">{c.meaningAr}</div>
                  </TableCell>
                  <TableCell className="max-w-[14rem] text-xs">
                    <div className="font-semibold">{SOURCE_AR[c.sourceType]}</div>
                    <div className="line-clamp-2 text-muted-foreground">{c.sourceNote}</div>
                  </TableCell>
                  <TableCell>
                    <Badge variant={c.status === "REVIEWED" ? "success" : "warning"}>{STATUS_AR[c.status]}</Badge>
                  </TableCell>
                  <TableCell>
                    <DateText value={c.updatedAt} />
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" variant="outline" onClick={() => onEdit(c)}>
                        <Pencil className="size-4" /> تعديل
                      </Button>
                      {c.status === "DRAFT" ? (
                        <>
                          <Button size="sm" onClick={() => void review(c)}>
                            <CheckCircle2 className="size-4" /> تمت المراجعة
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={async () => {
                              const r = await confirm({ title: `حذف المسودة ${c.code}؟`, tone: "destructive", confirmLabel: "حذف" });
                              if (r.confirmed) await act(() => faultCodesApi.deleteCode(c.id), "اتحذف");
                            }}
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        </>
                      ) : (
                        <>
                          <Button size="sm" variant="outline" asChild>
                            <a href={`${siteOrigin()}/fault-codes/${c.model.brand.slug}/${c.model.slug}/${c.codeSlug}`} target="_blank" rel="noreferrer">
                              عرض
                            </a>
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={async () => {
                              const r = await confirm({ title: `إخفاء ${c.code} من الموقع ورجوعه مسودة؟` });
                              if (r.confirmed) await act(() => faultCodesApi.unpublish(c.id), "رجع مسودة");
                            }}
                          >
                            <Undo2 className="size-4" /> إلغاء النشر
                          </Button>
                        </>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pagination page={page} pageSize={30} total={list.data.total} onPageChange={setPage} className="mt-3" />
        </>
      )}
    </Section>
  );
}

// ───────────────────────────────────────────────────────── code form

function CodeDialog({ brands, codeId, onClose, onSaved }: { brands: FaultBrand[]; codeId: string | null; onClose: () => void; onSaved: () => void }) {
  const existing = useAsync(() => (codeId ? faultCodesApi.code(codeId) : Promise.resolve(null)), [codeId]);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl" dir="rtl">
        <DialogHeader>
          <DialogTitle>{codeId ? "تعديل كود" : "كود جديد"}</DialogTitle>
        </DialogHeader>
        {existing.loading ? (
          <LoadingState />
        ) : existing.error ? (
          <ErrorState error={existing.error} onRetry={existing.reload} />
        ) : (
          <CodeForm brands={brands} initial={existing.data ?? null} onCancel={onClose} onSaved={onSaved} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function CodeForm({ brands, initial, onCancel, onSaved }: { brands: FaultBrand[]; initial: FaultCode | null; onCancel: () => void; onSaved: () => void }) {
  const models = useMemo(() => brands.flatMap((b) => b.models.map((m) => ({ ...m, label: `${b.name} · ${m.name}${m.version ? ` (${m.version})` : ""}` }))), [brands]);
  const [modelId, setModelId] = useState(initial?.modelId ?? models[0]?.id ?? "");
  const [code, setCode] = useState(initial?.code ?? "");
  const [meaningAr, setMeaningAr] = useState(initial?.meaningAr ?? "");
  const [meaningEn, setMeaningEn] = useState(initial?.meaningEn ?? "");
  const [causesAr, setCausesAr] = useState(linesToText(initial?.causesAr));
  const [causesEn, setCausesEn] = useState(linesToText(initial?.causesEn));
  const [stepsAr, setStepsAr] = useState(linesToText(initial?.checkStepsAr));
  const [stepsEn, setStepsEn] = useState(linesToText(initial?.checkStepsEn));
  const [sourceType, setSourceType] = useState<FaultSource>(initial?.sourceType ?? "MANUFACTURER_MANUAL");
  const [sourceNote, setSourceNote] = useState(initial?.sourceNote ?? "");
  const [sourceUrl, setSourceUrl] = useState(initial?.sourceUrl ?? "");
  const [segments, setSegments] = useState(initial?.segments ?? "");
  const [noteAr, setNoteAr] = useState(initial?.displayNoteAr ?? "");
  const [noteEn, setNoteEn] = useState(initial?.displayNoteEn ?? "");
  const [topic, setTopic] = useState(initial?.topic ?? "");
  const [guides, setGuides] = useState<string[]>(initial?.guideSlugs ?? []);
  const [items, setItems] = useState<Rel[]>(initial?.relatedItems ?? []);
  const [cats, setCats] = useState<Rel[]>(initial?.relatedCategories ?? []);
  const [busy, setBusy] = useState(false);

  const valid = modelId && code.trim() && meaningAr.trim() && sourceNote.trim();

  const save = async () => {
    setBusy(true);
    const body: FaultCodeInput = {
      modelId,
      code: code.trim(),
      meaningAr: meaningAr.trim(),
      meaningEn: meaningEn.trim(),
      causesAr: textToLines(causesAr),
      causesEn: textToLines(causesEn),
      checkStepsAr: textToLines(stepsAr),
      checkStepsEn: textToLines(stepsEn),
      relatedItemIds: items.map((i) => i.id),
      relatedCategoryIds: cats.map((c) => c.id),
      segments,
      displayNoteAr: noteAr.trim(),
      displayNoteEn: noteEn.trim(),
      topic,
      guideSlugs: guides,
      sourceType,
      sourceNote: sourceNote.trim(),
      sourceUrl: sourceUrl.trim(),
    };
    try {
      if (initial) {
        const r = await faultCodesApi.updateCode(initial.id, body);
        toast.success(r.reviewReset ? "اتحفظ، والكود رجع مسودة لأن محتواه اتغيّر" : "اتحفظ");
      } else {
        await faultCodesApi.createCode(body);
        toast.success("اتحفظ كمسودة");
      }
      onSaved();
    } catch (e) {
      toast.error(errorText(e, "مقدرناش نحفظ"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {initial?.status === "REVIEWED" ? (
        <p className="rounded-md bg-warning-soft p-3 text-sm text-warning-text">الكود ده منشور. لو غيّرت المحتوى هيرجع مسودة ويختفي من الموقع لحد ما يتراجع تاني.</p>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label>الطراز</Label>
          <Select value={modelId} onValueChange={setModelId}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="اختار الطراز" />
            </SelectTrigger>
            <SelectContent>
              {models.map((m) => (
                <SelectItem key={m.id} value={m.id}>
                  {m.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="fc-code">رقم الكود أو اسمه</Label>
          <Input id="fc-code" dir="ltr" value={code} maxLength={40} onChange={(e) => setCode(e.target.value)} />
        </div>
      </div>
      <DisplayPicker lit={segments} setLit={setSegments} noteAr={noteAr} setNoteAr={setNoteAr} noteEn={noteEn} setNoteEn={setNoteEn} topic={topic} setTopic={setTopic} />
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="fc-mar">المعنى (عربي، إلزامي)</Label>
          <Textarea id="fc-mar" rows={3} value={meaningAr} onChange={(e) => setMeaningAr(e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="fc-men">Meaning (English)</Label>
          <Textarea id="fc-men" dir="ltr" rows={3} value={meaningEn} onChange={(e) => setMeaningEn(e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="fc-car">الأسباب المحتملة (سطر لكل سبب)</Label>
          <Textarea id="fc-car" rows={4} value={causesAr} onChange={(e) => setCausesAr(e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="fc-cen">Probable causes (one per line)</Label>
          <Textarea id="fc-cen" dir="ltr" rows={4} value={causesEn} onChange={(e) => setCausesEn(e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="fc-sar">خطوات فحص آمنة (سطر لكل خطوة)</Label>
          <Textarea id="fc-sar" rows={4} value={stepsAr} onChange={(e) => setStepsAr(e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="fc-sen">Safe check steps (one per line)</Label>
          <Textarea id="fc-sen" dir="ltr" rows={4} value={stepsEn} onChange={(e) => setStepsEn(e.target.value)} />
        </div>
      </div>

      <RelatedPicker items={items} setItems={setItems} cats={cats} setCats={setCats} />
      <GuidesPicker guides={guides} setGuides={setGuides} />

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1">
          <Label>نوع المصدر</Label>
          <Select value={sourceType} onValueChange={(v) => setSourceType(v as FaultSource)}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(SOURCE_AR) as FaultSource[]).map((s) => (
                <SelectItem key={s} value={s}>
                  {SOURCE_AR[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1 sm:col-span-2">
          <Label htmlFor="fc-src">المصدر (إلزامي): اسم الدليل وإصداره ورقم الصفحة، أو الفني الموثّق اللي راجع</Label>
          <Input id="fc-src" value={sourceNote} maxLength={500} onChange={(e) => setSourceNote(e.target.value)} />
        </div>
        <div className="space-y-1 sm:col-span-3">
          <Label htmlFor="fc-url">رابط المصدر (اختياري)</Label>
          <Input id="fc-url" dir="ltr" value={sourceUrl} maxLength={500} onChange={(e) => setSourceUrl(e.target.value)} />
        </div>
      </div>

      <DialogFooter className="gap-2">
        <Button variant="outline" onClick={onCancel}>
          إلغاء
        </Button>
        <Button disabled={!valid || busy} onClick={() => void save()}>
          حفظ كمسودة
        </Button>
      </DialogFooter>
    </div>
  );
}

const NO_TOPIC = "NONE";

/** What the card's display shows for this code: press the lit bars, exactly as the technician will on the site and in the app. */
function DisplayPicker({
  lit,
  setLit,
  noteAr,
  setNoteAr,
  noteEn,
  setNoteEn,
  topic,
  setTopic,
}: {
  lit: string;
  setLit: (v: string) => void;
  noteAr: string;
  setNoteAr: (v: string) => void;
  noteEn: string;
  setNoteEn: (v: string) => void;
  topic: string;
  setTopic: (v: string) => void;
}) {
  return (
    <div className="flex flex-col gap-4 rounded-lg border border-border p-4 sm:flex-row">
      <div className="flex shrink-0 flex-col items-center gap-2 rounded-md bg-ink p-3 text-ink-foreground">
        <SegmentDisplay lit={lit} onToggle={(b) => setLit(toggleBar(lit, b))} label="شكل الكود على الشاشة" barName={(b) => `الخط ${b.ar}`} className="h-40 w-auto" />
        <button type="button" onClick={() => setLit("")} disabled={!lit} className="focus-ring min-h-9 rounded-md px-3 text-sm font-semibold text-on-ink-muted hover:bg-ink-2 disabled:invisible">
          مسح
        </button>
      </div>
      <div className="grid flex-1 content-start gap-3 sm:grid-cols-2">
        <p className="text-sm text-muted-foreground sm:col-span-2">اضغط الخطوط المضيئة كما تظهر على شاشة الكارت. اتركها فارغة إذا كانت الشاشة تعرض الكود نفسه مكتوبًا.</p>
        <div className="space-y-1">
          <Label htmlFor="fc-nar">وصف لما يظهر، إن لم يكن شكلًا ثابتًا</Label>
          <Input id="fc-nar" value={noteAr} maxLength={160} placeholder="مثال: رقم الدور يظهر ويختفي" onChange={(e) => setNoteAr(e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="fc-nen">What it shows (English)</Label>
          <Input id="fc-nen" dir="ltr" value={noteEn} maxLength={160} onChange={(e) => setNoteEn(e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label>نوع الكود</Label>
          <Select value={topic || NO_TOPIC} onValueChange={(v) => setTopic(v === NO_TOPIC ? "" : v)}>
            <SelectTrigger className="w-full" aria-label="نوع الكود">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_TOPIC}>بدون تصنيف</SelectItem>
              {TOPICS.map((x) => (
                <SelectItem key={x.id} value={x.id}>
                  {x.ar}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
    </div>
  );
}

const MAX_GUIDES = 4;

/** Reviewed maintenance guides on the part the code names; the code's page links to them. */
function GuidesPicker({ guides, setGuides }: { guides: string[]; setGuides: (v: string[]) => void }) {
  const [q, setQ] = useState("");
  const options = useAsync(() => faultCodesApi.options(), []);
  const all = options.data?.guides ?? [];
  const title = (slug: string) => all.find((g) => g.slug === slug)?.titleAr ?? slug;
  const matches = all.filter((g) => !guides.includes(g.slug) && q.trim() && g.titleAr.includes(q.trim())).slice(0, 8);
  return (
    <div className="space-y-1">
      <Label htmlFor="fc-guides">أدلة صيانة مرتبطة (حتى {MAX_GUIDES})</Label>
      <Input id="fc-guides" value={q} placeholder="ابحث باسم الدليل، مثال: الأبواب" onChange={(e) => setQ(e.target.value)} />
      {matches.length && guides.length < MAX_GUIDES ? (
        <div className="flex flex-wrap gap-1">
          {matches.map((g) => (
            <Button
              key={g.slug}
              size="sm"
              variant="outline"
              onClick={() => {
                setGuides([...guides, g.slug]);
                setQ("");
              }}
            >
              + {g.titleAr}
            </Button>
          ))}
        </div>
      ) : null}
      <div className="flex flex-wrap gap-1">
        {guides.map((slug) => (
          <Badge key={slug} variant="outline" className="gap-1">
            {title(slug)}
            <button type="button" aria-label={`إزالة ${title(slug)}`} className="ms-1" onClick={() => setGuides(guides.filter((x) => x !== slug))}>
              ×
            </button>
          </Badge>
        ))}
      </div>
    </div>
  );
}

type Rel = { id: string; name: string; nameAr: string | null; slug: string | null };

function RelatedPicker({ items, setItems, cats, setCats }: { items: Rel[]; setItems: (v: Rel[]) => void; cats: Rel[]; setCats: (v: Rel[]) => void }) {
  const [q, setQ] = useState("");
  const [catQ, setCatQ] = useState("");
  const results = useAsync(
    () => (q.trim().length >= 2 ? apiClient.searchItems({ search: q.trim(), limit: 8 }).then((r) => r.data) : Promise.resolve([])),
    [q],
  );
  const allCats = useAsync(() => apiClient.getCategories(false) as Promise<Rel[]>, []);
  const catMatches = (allCats.data ?? [])
    .filter((c) => catQ.trim().length >= 1 && `${c.name} ${c.nameAr ?? ""}`.toLowerCase().includes(catQ.trim().toLowerCase()))
    .slice(0, 8);
  const chip = (r: Rel, remove: () => void) => (
    <Badge key={r.id} variant="outline" className="gap-1">
      {r.nameAr || r.name}
      <button type="button" aria-label="إزالة" className="ms-1" onClick={remove}>
        ×
      </button>
    </Badge>
  );
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="space-y-1">
        <Label>منتجات مرتبطة (زر «اطلب القطعة» بيملاها)</Label>
        <Input value={q} placeholder="ابحث باسم المنتج" onChange={(e) => setQ(e.target.value)} />
        {results.data?.length ? (
          <div className="flex flex-wrap gap-1">
            {results.data
              .filter((r) => !items.some((i) => i.id === r.id))
              .map((r) => (
                <Button
                  key={r.id}
                  size="sm"
                  variant="outline"
                  onClick={() => setItems([...items, { id: r.id, name: r.name, nameAr: r.nameAr ?? null, slug: (r as { slug?: string }).slug ?? null }].slice(0, 12))}
                >
                  + {r.nameAr || r.name}
                </Button>
              ))}
          </div>
        ) : null}
        <div className="flex flex-wrap gap-1">{items.map((i) => chip(i, () => setItems(items.filter((x) => x.id !== i.id))))}</div>
      </div>
      <div className="space-y-1">
        <Label>أقسام مرتبطة</Label>
        <Input value={catQ} placeholder="ابحث باسم القسم" onChange={(e) => setCatQ(e.target.value)} />
        {catMatches.length ? (
          <div className="flex flex-wrap gap-1">
            {catMatches
              .filter((c) => !cats.some((x) => x.id === c.id))
              .map((c) => (
                <Button key={c.id} size="sm" variant="outline" onClick={() => setCats([...cats, c].slice(0, 12))}>
                  + {c.nameAr || c.name}
                </Button>
              ))}
          </div>
        ) : null}
        <div className="flex flex-wrap gap-1">{cats.map((c) => chip(c, () => setCats(cats.filter((x) => x.id !== c.id))))}</div>
      </div>
    </div>
  );
}

// ───────────────────────────────────────────────────────── brands & models

const NEW_MODEL: { id: string | null; name: string; nameAr: string; version: string } = { id: null, name: "", nameAr: "", version: "" };

function BrandsPanel({ brands, onChanged }: { brands: FaultBrand[]; onChanged: () => void }) {
  const { confirm, confirmDialog } = useConfirm();
  const [name, setName] = useState("");
  const [nameAr, setNameAr] = useState("");
  const [kind, setKind] = useState<FaultBrandKind>("CONTROL");
  const [modelFor, setModelFor] = useState<string | null>(null);
  const [model, setModel] = useState(NEW_MODEL);

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      toast.success(ok);
      onChanged();
      return true;
    } catch (e) {
      toast.error(errorText(e, "مقدرناش نكمّل"));
      return false;
    }
  };

  return (
    <div className="space-y-4">
      {confirmDialog}
      <Section title="ماركة جديدة">
        <div className="grid gap-3 sm:grid-cols-4">
          <div className="space-y-1">
            <Label htmlFor="fb-name">الاسم (إنجليزي كما على الكارت)</Label>
            <Input id="fb-name" dir="ltr" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="fb-ar">الاسم بالعربي (اختياري)</Label>
            <Input id="fb-ar" value={nameAr} maxLength={120} onChange={(e) => setNameAr(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>النوع</Label>
            <Select value={kind} onValueChange={(v) => setKind(v as FaultBrandKind)}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(KIND_AR) as FaultBrandKind[]).map((k) => (
                  <SelectItem key={k} value={k}>
                    {KIND_AR[k]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-end">
            <Button
              disabled={!name.trim()}
              onClick={async () => {
                if (await act(() => faultCodesApi.createBrand({ name: name.trim(), nameAr: nameAr.trim() || undefined, kind }), "اتضافت الماركة")) {
                  setName("");
                  setNameAr("");
                }
              }}
            >
              <Plus className="size-4" /> إضافة
            </Button>
          </div>
        </div>
      </Section>

      {!brands.length ? (
        <EmptyState title="لسه مفيش ماركات" />
      ) : (
        brands.map((b) => (
          <Section
            key={b.id}
            title={`${b.name}${b.nameAr ? ` · ${b.nameAr}` : ""}`}
            description={`${KIND_AR[b.kind]} · /fault-codes/${b.slug}`}
            actions={
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setModel(NEW_MODEL);
                    setModelFor(modelFor === b.id ? null : b.id);
                  }}
                >
                  <Plus className="size-4" /> طراز
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={b.models.length > 0}
                  onClick={async () => {
                    const r = await confirm({ title: `حذف الماركة ${b.name}؟`, tone: "destructive", confirmLabel: "حذف" });
                    if (r.confirmed) await act(() => faultCodesApi.deleteBrand(b.id), "اتحذفت");
                  }}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            }
          >
            {modelFor === b.id ? (
              <div className="mb-3 grid gap-3 sm:grid-cols-4">
                <Input dir="ltr" aria-label="اسم الطراز" placeholder="اسم الطراز" value={model.name} maxLength={120} onChange={(e) => setModel({ ...model, name: e.target.value })} />
                <Input aria-label="الاسم الدارج بالعربي" placeholder="الاسم الدارج، مثال: كارت كاس" value={model.nameAr} maxLength={120} onChange={(e) => setModel({ ...model, nameAr: e.target.value })} />
                <Input dir="ltr" aria-label="الإصدار" placeholder="الإصدار (اختياري)" value={model.version} maxLength={60} onChange={(e) => setModel({ ...model, version: e.target.value })} />
                <Button
                  disabled={!model.name.trim()}
                  onClick={async () => {
                    const body = { name: model.name.trim(), nameAr: model.nameAr.trim(), version: model.version.trim() };
                    const id = model.id;
                    if (await act(() => (id ? faultCodesApi.updateModel(id, body) : faultCodesApi.createModel({ brandId: b.id, ...body })), "حُفظ الطراز")) {
                      setModel(NEW_MODEL);
                      setModelFor(null);
                    }
                  }}
                >
                  حفظ الطراز
                </Button>
              </div>
            ) : null}
            {b.models.length ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>الطراز</TableHead>
                    <TableHead>الإصدار</TableHead>
                    <TableHead>الأكواد</TableHead>
                    <TableHead>الرابط</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {b.models.map((m) => (
                    <TableRow key={m.id}>
                      <TableCell>
                        <bdi>{m.name}</bdi>
                        {m.nameAr ? <div className="text-xs text-muted-foreground">{m.nameAr}</div> : null}
                      </TableCell>
                      <TableCell dir="ltr">{m.version ?? "—"}</TableCell>
                      <TableCell>{n(m._count?.codes ?? 0)}</TableCell>
                      <TableCell dir="ltr" className="text-xs text-muted-foreground">
                        /fault-codes/{b.slug}/{m.slug}
                      </TableCell>
                      <TableCell className="flex gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          aria-label={`تعديل ${m.name}`}
                          onClick={() => {
                            setModel({ id: m.id, name: m.name, nameAr: m.nameAr ?? "", version: m.version ?? "" });
                            setModelFor(b.id);
                          }}
                        >
                          <Pencil className="size-4" />
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          aria-label={`حذف ${m.name}`}
                          disabled={(m._count?.codes ?? 0) > 0}
                          onClick={async () => {
                            const r = await confirm({ title: `حذف الطراز ${m.name}؟`, tone: "destructive", confirmLabel: "حذف" });
                            if (r.confirmed) await act(() => faultCodesApi.deleteModel(m.id), "اتحذف");
                          }}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <p className="text-sm text-muted-foreground">مفيش طرازات لسه.</p>
            )}
          </Section>
        ))
      )}
    </div>
  );
}

// ───────────────────────────────────────────────────────── Excel import

const ACTION_AR: Record<ImportReport["rows"][number]["action"], string> = {
  CREATE: "جديد (مسودة)",
  UPDATE: "تحديث مسودة",
  SKIP_REVIEWED: "متخطّى: منشور بالفعل",
  ERROR: "خطأ",
};

function ImportPanel({ onDone }: { onDone: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [report, setReport] = useState<ImportReport | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (dryRun: boolean) => {
    if (!file) return;
    setBusy(true);
    try {
      const r = await faultCodesApi.importFile(file, dryRun);
      setReport(r);
      if (!dryRun) {
        toast.success(`اتحفظ ${n(r.created + r.updated)} كود كمسودة`);
        onDone();
      }
    } catch (e) {
      toast.error(errorText(e, "مقدرناش نقرا الملف"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section
      title="استيراد من Excel"
      description="كل الأكواد المستوردة بتدخل مسودة، والمنشور مش بيتغيّر بالاستيراد. اعرض المعاينة الأول، وبعدها احفظ."
    >
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="outline"
          onClick={async () => {
            try {
              saveBlob("fault-codes-template.xlsx", await faultCodesApi.template());
            } catch (e) {
              toast.error(errorText(e, "مقدرناش ننزّل القالب"));
            }
          }}
        >
          <Download className="size-4" /> تنزيل القالب
        </Button>
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-border px-3 py-2 text-sm">
          <FileSpreadsheet className="size-4" />
          {file ? file.name : "اختار ملف .xlsx"}
          <input
            type="file"
            accept=".xlsx,.xls,.csv"
            className="sr-only"
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              setReport(null);
            }}
          />
        </label>
        <Button variant="outline" disabled={!file || busy} onClick={() => void run(true)}>
          معاينة
        </Button>
        <Button disabled={!file || busy || !report?.dryRun || report.created + report.updated === 0} onClick={() => void run(false)}>
          <Upload className="size-4" /> حفظ الصفوف السليمة كمسودات
        </Button>
      </div>
      {report ? (
        <div className="mt-4 space-y-2">
          <p className="text-sm">
            {report.dryRun ? "معاينة" : "اتحفظ"}: {n(report.total)} صف · جديد {n(report.created)} · تحديث {n(report.updated)} · متخطّى {n(report.skipped)} · أخطاء {n(report.errors)}
          </p>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>الصف</TableHead>
                <TableHead>الماركة</TableHead>
                <TableHead>الطراز</TableHead>
                <TableHead>الكود</TableHead>
                <TableHead>النتيجة</TableHead>
                <TableHead>المشاكل</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {report.rows.map((r) => (
                <TableRow key={r.row} className={r.action === "ERROR" ? "bg-destructive-soft/40" : ""}>
                  <TableCell>{n(r.row)}</TableCell>
                  <TableCell dir="ltr">
                    {r.brand}
                    {r.newBrand ? <Badge className="ms-1">جديدة</Badge> : null}
                  </TableCell>
                  <TableCell dir="ltr">
                    {r.model}
                    {r.newModel ? <Badge className="ms-1">جديد</Badge> : null}
                  </TableCell>
                  <TableCell dir="ltr" className="font-mono">
                    {r.code}
                  </TableCell>
                  <TableCell>{ACTION_AR[r.action]}</TableCell>
                  <TableCell className="text-sm text-destructive">{r.problems.map((p) => PROBLEM_AR[p] ?? p).join("، ")}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : null}
    </Section>
  );
}
