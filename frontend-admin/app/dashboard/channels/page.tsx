"use client";

import { useState } from "react";
import { CheckCircle2, CircleAlert, Loader2, Lock, LockOpen, Save, TriangleAlert } from "lucide-react";
import { toast } from "react-hot-toast";
import { useAsync } from "@/lib/use-async";
import { apiClient } from "@/lib/api/client";
import { settingsSaveErrorMessage } from "@/lib/settings/stale-write";
import { displayValue, validateValue } from "@/lib/settings/registry-view";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ErrorState, LoadingState, PageHeader, useConfirm, usePrompt } from "@/components/admin";
import { SettingRow } from "@/components/settings/UnifiedSettings";
import {
  STATE_LABELS,
  blockingProblems,
  channelsApi,
  phrasesFromError,
  toDefinition,
  type ChannelRow,
  type ChannelState,
} from "@/lib/channels";

const STATE_BADGE: Record<ChannelState, "success" | "warning" | "info"> = { OPEN: "success", CLOSED: "info", PARTIAL: "warning" };

/**
 * «لوحة القنوات» — one card per channel and ONE primary button: «إقفال القناة» moves the channel
 * from the simple, direct, no-profit state to the managed, paid one, and «إعادة فتح القناة» moves it back.
 * Close runs a dry run first (the checklist below), shows what is missing and disables the button
 * until it is fixed, and asks for the typed phrase(s) when a switch opens before its date or with
 * unmet gates (audit-logged). Everything ships open: nothing changes until the admin presses.
 */
export default function ChannelsPage() {
  const { data, error, loading, reload } = useAsync(() => channelsApi.list(), []);

  if (loading && !data) return <LoadingState variant="page" />;
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="لوحة القنوات"
        description="كل قناة تبدأ سهلة ومباشرة وبدون ربح. عند الجاهزية اقفل القناة بزر واحد لتتحول إلى الوضع المُدار والمدفوع، وأعد فتحها في أي وقت."
      />
      <div className="grid gap-4 xl:grid-cols-2">
        {data.channels.map((c) => (
          <ChannelCard key={c.channel} channel={c} onChanged={reload} />
        ))}
      </div>
      {data.withoutPaidMode.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">قنوات بلا وضع مدفوع حتى الآن</CardTitle>
            <CardDescription>لم يُحدَّد لها مفتاح ربح بعد، فلا زر لها هنا. يُضاف الزر عندما يُحدَّد نموذج الربح.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {data.withoutPaidMode.map((c) => (
              <Badge key={c.channel} variant="neutral">
                {c.labelAr}
              </Badge>
            ))}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

function ChannelCard({ channel: c, onChanged }: { channel: ChannelRow; onChanged: () => void }) {
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<"close" | "open" | "save" | null>(null);
  const { prompt, dialog: promptDialog } = usePrompt();
  const { confirm, confirmDialog } = useConfirm();

  const saved = Object.fromEntries(c.config.map((f) => [f.key, f.value]));
  const valueOf = (key: string) => draft[key] ?? saved[key] ?? "";
  const dirtyKeys = Object.keys(draft).filter((k) => draft[k] !== saved[k]);
  const errors: Record<string, string> = {};
  for (const f of c.config) {
    const err = validateValue(toDefinition(f), valueOf(f.key));
    if (err) errors[f.key] = err;
  }

  const blocking = blockingProblems(c.closeCheck);
  const warnings = (c.closeCheck?.problems ?? []).filter((p) => p.severity === "WARN");
  const isClosed = c.state === "CLOSED";
  const canClose = !isClosed && blocking.length === 0 && dirtyKeys.length === 0;

  const saveConfig = async () => {
    if (Object.keys(errors).length > 0) {
      toast.error("صحّح القيم المعلَّمة قبل الحفظ");
      return;
    }
    setBusy("save");
    try {
      const patch: Record<string, string> = {};
      for (const k of dirtyKeys) patch[k] = valueOf(k);
      await apiClient.updateUnifiedSettings(patch);
      toast.success("تم حفظ الإعدادات");
      setDraft({});
      onChanged();
    } catch (err) {
      toast.error(settingsSaveErrorMessage(err, "تعذّر حفظ الإعدادات"));
    } finally {
      setBusy(null);
    }
  };

  const askPhrases = async (items: Array<{ phrase: string; unmetAr: string[] }>): Promise<string[] | null> => {
    const phrases: string[] = [];
    for (const m of items) {
      const typed = await prompt({
        title: "إقفال القناة قبل جاهزيتها؟",
        description: `${m.unmetAr.join("؛ ")}. هذا قرار استرشادي وليس منعًا، لكنه يُسجَّل باسمك في سجل النشاط.`,
        label: `للتأكيد اكتب: ${m.phrase}`,
        dir: "ltr",
        confirmLabel: "أقفل القناة",
        validate: (v) => (v.trim() === m.phrase ? null : `اكتب النص بالضبط: ${m.phrase}`),
      });
      if (typed === null) return null;
      phrases.push(m.phrase);
    }
    return phrases;
  };

  const doClose = async () => {
    setBusy("close");
    try {
      // Dry run first: the page may be stale, and it tells us which phrases are needed right now.
      const dry = await channelsApi.close(c.channel, { dryRun: true });
      const stillBlocking = (dry.problems ?? []).filter((p: { severity: string }) => p.severity === "BLOCK");
      if (stillBlocking.length > 0) {
        toast.error(stillBlocking.map((p: { messageAr: string }) => p.messageAr).join(" — "));
        onChanged();
        return;
      }
      let confirmOpen: string[] | undefined;
      const missing = dry.confirmation?.missing as Array<{ phrase: string; unmetAr: string[] }> | undefined;
      if (missing?.length) {
        const typed = await askPhrases(missing);
        if (typed === null) return;
        confirmOpen = typed;
      } else {
        const { confirmed } = await confirm({
          title: `إقفال «${c.labelAr}»؟`,
          description: "ستتحول القناة إلى الوضع المُدار والمدفوع للطلبات الجديدة فقط، ويمكنك إعادة فتحها في أي وقت.",
          confirmLabel: "أقفل القناة",
        });
        if (!confirmed) return;
      }
      await channelsApi.close(c.channel, { confirmOpen });
      toast.success("تم إقفال القناة");
      onChanged();
    } catch (err) {
      const need = phrasesFromError(err);
      if (need) {
        const typed = await askPhrases(need);
        if (typed) {
          try {
            await channelsApi.close(c.channel, { confirmOpen: typed });
            toast.success("تم إقفال القناة");
          } catch (e2) {
            toast.error(settingsSaveErrorMessage(e2, "تعذّر إقفال القناة"));
          }
        }
      } else {
        toast.error(settingsSaveErrorMessage(err, "تعذّر إقفال القناة"));
      }
      onChanged();
    } finally {
      setBusy(null);
    }
  };

  const doOpen = async () => {
    const { confirmed } = await confirm({
      title: `إعادة فتح «${c.labelAr}»؟`,
      description: "ستعود القناة إلى الوضع المباشر وبدون ربح للطلبات الجديدة. لا يتأثر ما بدأ فعلًا.",
      confirmLabel: "أعد الفتح",
    });
    if (!confirmed) return;
    setBusy("open");
    try {
      await channelsApi.open(c.channel);
      toast.success("تمت إعادة فتح القناة");
      onChanged();
    } catch (err) {
      toast.error(settingsSaveErrorMessage(err, "تعذّرت إعادة فتح القناة"));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card>
      {promptDialog}
      {confirmDialog}
      <CardHeader className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle className="text-lg">{c.labelAr}</CardTitle>
          <Badge variant={STATE_BADGE[c.state]}>{STATE_LABELS[c.state]}</Badge>
        </div>
        <CardDescription dir="ltr" className="text-start">
          {c.labelEn} · <code>{c.channel}</code>
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <h3 className="text-sm font-semibold">المفاتيح</h3>
          <ul className="divide-y divide-border rounded-md border">
            {c.switches.map((s) => {
              const def = toDefinition(s);
              return (
                <li key={s.key} className="grid gap-1 p-3 text-sm sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                  <div className="min-w-0">
                    <p className="font-medium">{s.labelAr}</p>
                    <p className="text-xs text-muted-foreground" dir="ltr">
                      <code>{s.key}</code>
                    </p>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    الآن: <span className="font-semibold text-foreground" dir="auto">{displayValue(def, s.current, 40)}</span>
                    {" ← "}عند الإقفال: <span className="font-semibold text-foreground" dir="auto">{displayValue(def, s.closed, 40)}</span>
                    {s.closedFromConfig ? " (من الإعداد أدناه)" : ""}
                  </p>
                </li>
              );
            })}
          </ul>
        </div>

        {c.config.length > 0 ? (
          <div className="space-y-2">
            <h3 className="text-sm font-semibold">الإعداد قبل الإقفال</h3>
            <div className="divide-y divide-border rounded-md border px-3">
              {c.config.map((f) => (
                <SettingRow
                  key={f.key}
                  definition={toDefinition(f)}
                  value={valueOf(f.key)}
                  savedValue={f.value}
                  error={errors[f.key] ?? null}
                  onChange={(v) => setDraft((prev) => ({ ...prev, [f.key]: v }))}
                />
              ))}
            </div>
            {dirtyKeys.length > 0 ? (
              <Button type="button" size="sm" onClick={saveConfig} disabled={busy !== null}>
                {busy === "save" ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : <Save className="me-2 h-4 w-4" />}
                احفظ الإعدادات
              </Button>
            ) : null}
          </div>
        ) : null}

        {!isClosed && c.closeCheck ? (
          <div className="space-y-2">
            <h3 className="text-sm font-semibold">جاهزية الإقفال</h3>
            <ul className="space-y-2 text-sm">
              {blocking.length === 0 ? (
                <li className="flex items-start gap-2 text-success">
                  <CheckCircle2 className="mt-1 h-4 w-4 shrink-0" />
                  <span>لا يوجد ما يمنع الإقفال.</span>
                </li>
              ) : (
                blocking.map((p) => (
                  <li key={p.code} className="flex items-start gap-2 text-destructive">
                    <CircleAlert className="mt-1 h-4 w-4 shrink-0" />
                    <span>{p.messageAr}</span>
                  </li>
                ))
              )}
              {warnings.map((p) => (
                <li key={p.code} className="flex items-start gap-2 text-warning-text">
                  <TriangleAlert className="mt-1 h-4 w-4 shrink-0" />
                  <span>{p.messageAr}</span>
                </li>
              ))}
              {c.closeCheck.confirmationRequired ? (
                <li className="flex items-start gap-2 text-muted-foreground">
                  <Lock className="mt-1 h-4 w-4 shrink-0" />
                  <span>
                    الإقفال الآن يحتاج تأكيدًا مكتوبًا لأن الموعد أو المؤشرات لم تكتمل: ستكتب{" "}
                    <code dir="ltr">{c.closeCheck.phrases.join(" , ")}</code> وتُسجَّل باسمك.
                  </span>
                </li>
              ) : null}
            </ul>
          </div>
        ) : null}

        <div className="space-y-2 border-t pt-4">
          {isClosed ? (
            <Button type="button" className="w-full sm:w-auto" variant="outline" onClick={doOpen} disabled={busy !== null}>
              {busy === "open" ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : <LockOpen className="me-2 h-4 w-4" />}
              إعادة فتح القناة
            </Button>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <Button type="button" className="w-full sm:w-auto" onClick={doClose} disabled={!canClose || busy !== null}>
                {busy === "close" ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : <Lock className="me-2 h-4 w-4" />}
                إقفال القناة
              </Button>
              {c.state === "PARTIAL" ? (
                <Button type="button" variant="outline" onClick={doOpen} disabled={busy !== null}>
                  إعادة فتح القناة
                </Button>
              ) : null}
            </div>
          )}
          {dirtyKeys.length > 0 && !isClosed ? <p className="text-xs text-warning-text">احفظ الإعدادات المعدَّلة أولًا ثم أقفل القناة.</p> : null}
          <p className="text-xs text-muted-foreground">يسري على الطلبات الجديدة فقط.</p>
        </div>
      </CardContent>
    </Card>
  );
}
