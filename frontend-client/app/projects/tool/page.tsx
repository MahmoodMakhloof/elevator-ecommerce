"use client";

/**
 * Free BOM tool for guests (docs/BOM_TOOL.md): specs → POST /projects/bom/preview
 * → lines kept in localStorage (lib/projects/bom-tool.ts) → edit → Excel via
 * POST /projects/bom/export-excel. Nothing is saved server-side. Signed-in
 * users are sent to /projects/new, which saves the project (same generator).
 * «حوّلها لمناقصة» stashes a pre-fill in sessionStorage and opens
 * /tenders/new?fromDraft=<token> (via sign-in when needed).
 */

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, RotateCcw, Trash2, Wrench } from "lucide-react";
import { ProjectForm } from "@/components/projects/ProjectForm";
import { BomOutputs } from "@/components/projects/BomOutputs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { FeatureScene } from "@/components/motion/FeatureScene";
import { apiClient } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n";
import { useAuthStore } from "@/lib/store/auth.store";
import { toast } from "react-hot-toast";
import {
  downloadBlobFile,
  formatEstimateMoney,
  guestEstimateKey,
  guestLinesToTenderItems,
  loadGuestDraft,
  previewToGuestLines,
  saveGuestDraft,
  stashTenderDraft,
  tenderFromDraftHref,
  type BomEstimate,
  type GuestBomDraft,
  type OutputLine,
} from "@/lib/projects/bom-tool";

const UNITS = ["PCS", "SET", "M", "KG"] as const;

export default function BomToolPage() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const b = t.bomTool;
  const [draft, setDraft] = useState<GuestBomDraft | null>(null);
  const [exporting, setExporting] = useState(false);
  const [newLine, setNewLine] = useState("");

  const [estimate, setEstimate] = useState<BomEstimate | null>(null);
  const [estimating, setEstimating] = useState(false);

  useEffect(() => {
    setDraft(loadGuestDraft());
  }, []);

  // «تقديري»: re-estimated (debounced) whenever the lines change.
  const estimateInput = useMemo(
    () => (draft?.lines ?? []).map((l, i) => ({ key: guestEstimateKey(i), itemId: l.itemId ?? null, quantity: l.quantity })),
    [draft?.lines],
  );
  useEffect(() => {
    if (!estimateInput.length) {
      setEstimate(null);
      return;
    }
    let off = false;
    setEstimating(true);
    const timer = setTimeout(() => {
      apiClient
        .estimateGuestBom(estimateInput)
        .then((res) => !off && setEstimate(res))
        .catch(() => !off && setEstimate(null))
        .finally(() => !off && setEstimating(false));
    }, 400);
    return () => {
      off = true;
      clearTimeout(timer);
    };
  }, [estimateInput]);

  const outputLines: OutputLine[] = useMemo(
    () =>
      (draft?.lines ?? []).map((l, i) => ({
        key: guestEstimateKey(i),
        name: l.itemName || l.productRole,
        quantity: l.quantity,
        unit: l.unit,
        specs: [l.itemName && l.productRole !== l.itemName ? l.productRole : "", l.specs ?? ""].filter(Boolean).join(" — "),
      })),
    [draft?.lines],
  );
  const lineTotal = (i: number) => estimate?.lines.find((e) => e.key === guestEstimateKey(i))?.total ?? null;

  const update = (next: GuestBomDraft | null) => {
    setDraft(next);
    saveGuestDraft(next);
  };

  const generate = async (form: Parameters<typeof apiClient.previewBom>[0]) => {
    try {
      const { lines } = await apiClient.previewBom(form);
      if (!lines.length) {
        toast.error(b.noLines);
        return;
      }
      update({ name: form.name || b.title, lines: previewToGuestLines(lines, locale === "ar" ? "ar" : "en"), updatedAt: new Date().toISOString() });
    } catch (err: any) {
      const raw = err?.response?.data?.message;
      toast.error((Array.isArray(raw) ? raw.join("، ") : raw) || b.generateFailed);
    }
  };

  const setLine = (index: number, patch: Partial<GuestBomDraft["lines"][number]>) => {
    if (!draft) return;
    update({ ...draft, lines: draft.lines.map((l, i) => (i === index ? { ...l, ...patch } : l)), updatedAt: new Date().toISOString() });
  };

  const removeLine = (index: number) => {
    if (!draft) return;
    update({ ...draft, lines: draft.lines.filter((_, i) => i !== index), updatedAt: new Date().toISOString() });
  };

  const addLine = () => {
    const name = newLine.trim();
    if (!draft || !name) return;
    update({ ...draft, lines: [...draft.lines, { productRole: name, quantity: 1, unit: "PCS" }], updatedAt: new Date().toISOString() });
    setNewLine("");
  };

  const exportExcel = async () => {
    if (!draft?.lines.length) return;
    setExporting(true);
    try {
      const blob = await apiClient.exportGuestBom({ name: draft.name, lang: locale, lines: draft.lines });
      downloadBlobFile("montra-bom.xlsx", blob);
    } catch {
      toast.error(b.exportFailed);
    } finally {
      setExporting(false);
    }
  };

  const convertToTender = () => {
    if (!draft?.lines.length) return;
    const token = stashTenderDraft({
      title: draft.name,
      description: "",
      services: ["SUPPLY"],
      items: guestLinesToTenderItems(draft.lines),
      attachments: [],
    });
    const target = tenderFromDraftHref(token);
    router.push(user ? target : `/login?redirect=${encodeURIComponent(target)}`);
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto max-w-5xl space-y-5 px-3 py-8 sm:px-5 lg:px-8 lg:py-14">
        <div className="grid items-center gap-6 md:grid-cols-[minmax(0,1fr)_340px]">
          <PageHeader
            className="mb-0"
            breadcrumb={
              <Badge variant="electric" className="uppercase tracking-wide">
                <Wrench className="size-3.5" />
                {b.badge}
              </Badge>
            }
            title={b.title}
            description={b.subtitle}
          />
          {/* Before a draft exists: floors → bill of materials → price range, in motion. */}
          {!draft ? <FeatureScene scene="bom" className="max-md:hidden" /> : null}
        </div>

        {user && (
          <Card className="border-dashed">
            <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
              <span className="text-muted-foreground">{t.projects.createNew}</span>
              <Button asChild size="sm" variant="electric">
                <Link href="/projects/new">{b.saveAsProject}</Link>
              </Button>
            </CardContent>
          </Card>
        )}

        {!draft ? (
          <ProjectForm onSubmitOverride={generate} submitLabel={b.generate} />
        ) : (
          <Card>
            <CardContent className="space-y-4 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-xl font-semibold">{draft.name}</h2>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="ghost" onClick={() => update(null)}>
                    <RotateCcw className="size-4" />
                    {b.startOver}
                  </Button>
                </div>
              </div>
              <p className="text-sm text-muted-foreground">{user ? b.editableHint : b.localNote}</p>

              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-xs text-muted-foreground">
                    <tr className="border-b border-border">
                      <th className="px-3 py-2 text-start font-medium">{b.line}</th>
                      <th className="px-3 py-2 text-start font-medium">{b.item}</th>
                      <th className="px-3 py-2 text-start font-medium">{b.quantity}</th>
                      <th className="px-3 py-2 text-start font-medium">{b.unit}</th>
                      <th className="px-3 py-2 text-end font-medium">{b.estimateColumn}</th>
                      <th className="px-3 py-2" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {draft.lines.map((line, i) => (
                      <tr key={i}>
                        <td className="px-3 py-2 font-medium">{line.productRole}</td>
                        <td className="px-3 py-2 text-muted-foreground">{line.itemName || "—"}</td>
                        <td className="px-3 py-2">
                          <Input
                            type="number"
                            min={1}
                            className="h-9 w-24"
                            value={line.quantity}
                            onChange={(e) => setLine(i, { quantity: Math.max(1, Number(e.target.value) || 1) })}
                          />
                        </td>
                        <td className="px-3 py-2">
                          <select
                            className="h-9 rounded-md border border-border bg-background px-2"
                            value={line.unit}
                            onChange={(e) => setLine(i, { unit: e.target.value })}
                          >
                            {UNITS.map((u) => (
                              <option key={u} value={u}>
                                {b.units[u]}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2 text-end tabular-nums">
                          {formatEstimateMoney(lineTotal(i), locale) ?? <span className="text-xs text-muted-foreground">{b.notAvailable}</span>}
                        </td>
                        <td className="px-3 py-2 text-end">
                          <Button size="sm" variant="ghost" onClick={() => removeLine(i)} aria-label={b.remove}>
                            <Trash2 className="size-4" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Input
                  className="h-9 max-w-xs"
                  placeholder={b.newLineName}
                  value={newLine}
                  maxLength={200}
                  onChange={(e) => setNewLine(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && addLine()}
                />
                <Button size="sm" variant="outline" onClick={addLine} disabled={!newLine.trim()}>
                  <Plus className="size-4" />
                  {b.addLine}
                </Button>
              </div>

              <section className="space-y-3 border-t border-border pt-4">
                <h3 className="text-lg font-semibold">{b.outputsTitle}</h3>
                <BomOutputs
                  lines={outputLines}
                  estimate={estimate}
                  estimateLoading={estimating}
                  name={draft.name}
                  onExportExcel={exportExcel}
                  exporting={exporting}
                  onConvertToTender={convertToTender}
                />
              </section>

              {!user && (
                <div className="rounded-md border border-electric/30 bg-electric/5 p-4 text-sm">
                  <p>{b.signInToSave}</p>
                  <Button asChild size="sm" variant="outline" className="mt-3">
                    <Link href={`/login?redirect=${encodeURIComponent("/projects/new")}`}>{b.saveAsProject}</Link>
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
