"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { BadgeCheck, Building2, Camera, Clock, FileText, IdCard, Loader2, Upload, Wrench, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { apiClient } from "@/lib/api/client";
import { compressImage } from "@/lib/market/compress";
import { proRole } from "@/lib/home/pro";
import { useAuthStore } from "@/lib/store/auth.store";
import type { Country, MyVerification, ProType } from "@/lib/market/types";
import { DOC_LABELS, apiError, useMarket } from "@/components/market/shared";
import { AppBar } from "@/components/v2/AppBar";
import { FloorIndicator } from "@/components/v2/FloorIndicator";
import { StatusBadge } from "@/components/v2/StatusBadge";
import { ErrorState, OfflineBanner, useOnReconnect } from "@/components/v2/StateView";
import { safeRedirectPath } from "@/lib/safe-redirect";
import { StepBar } from "@/components/auth/AuthShell";
import { useV2 } from "@/lib/i18n/v2";
import { cn } from "@/lib/utils";

/**
 * Technicians and installation companies send their documents once; after an
 * admin approves, every trader sees the badge on their requests and can price
 * for a professional.
 */
export function VerificationClient() {
  const { L, name, proLabel } = useMarket();
  const router = useRouter();
  const { user, sessionState, fetchUser } = useAuthStore();
  const [mine, setMine] = useState<MyVerification | null>(null);
  const [countries, setCountries] = useState<Country[]>([]);
  const c = useV2();
  // From sign-up (A-Welcome): /profile/verification?type=TECHNICIAN|COMPANY.
  const [presetType, setPresetType] = useState<ProType | null>(null);
  const [type, setType] = useState<ProType>("TECHNICIAN");
  const typeKnown = useRef(false);
  // Sign-up keeps its ?redirect= (e.g. back to the studio): «لاحقًا» goes there.
  const [redirect, setRedirect] = useState<string | null>(null);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const t = q.get("type");
    if (t === "TECHNICIAN" || t === "COMPANY") {
      setPresetType(t);
      setType(t);
      typeKnown.current = true;
    }
    setRedirect(safeRedirectPath(q.get("redirect"), window.location.origin));
  }, []);
  const [countryCode, setCountryCode] = useState("EG");
  const [companyName, setCompanyName] = useState("");
  const [note, setNote] = useState("");
  const [docs, setDocs] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  // Verified already: the form (another type, new documents) opens on request.
  const [again, setAgain] = useState(false);

  useEffect(() => {
    if (sessionState === "anonymous") router.replace("/login?redirect=/profile/verification");
  }, [sessionState, router]);

  // Both are needed: the country list says which documents are required, and
  // without it the form must not be sendable (no silent "nothing required").
  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const [v, list] = await Promise.all([apiClient.getMyVerification(), apiClient.getCountries(true)]);
      setMine(v);
      setCountries(list);
      // The type picked at first: the sign-up's (?type=), else what the account says it is, else the
      // last application's. Only once: loading again never undoes the person's own choice.
      const known = proRole(useAuthStore.getState().user) ?? v.latest?.type;
      if (!typeKnown.current && known) setType(known);
      typeKnown.current = true;
    } catch (err) {
      setLoadError(apiError(err, c.verify.loadFailed));
    }
  }, [c.verify.loadFailed]);
  useEffect(() => {
    if (!user) return;
    void load();
    if (user.countryCode) setCountryCode(user.countryCode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);
  useOnReconnect(useCallback(() => {
    if (user && (loadError || !mine)) void load();
  }, [user, loadError, mine, load]));

  const country = countries.find((c) => c.code === countryCode);
  const knownDocs: string[] | undefined = country?.proDocs?.[type] ?? mine?.requiredDocuments?.[type];
  const required = knownDocs ?? [];

  const upload = async (kind: string, file: File | undefined) => {
    if (!file) return;
    setUploading(kind);
    try {
      const { url } = await apiClient.uploadVerificationDoc(await compressImage(file, { maxSide: 2200, quality: 0.85 }));
      setDocs((d) => ({ ...d, [kind]: url }));
    } catch (err) {
      toast.error(apiError(err, c.verify.uploadFailed));
    } finally {
      setUploading(null);
    }
  };

  const submit = async () => {
    setSubmitting(true);
    try {
      await apiClient.submitVerification({
        type,
        countryCode,
        companyName: type === "COMPANY" ? companyName.trim() : undefined,
        documents: Object.entries(docs).map(([kind, url]) => ({ kind, url: String(url) })),
        note: note.trim() || undefined,
      });
      toast.success(c.verify.sent);
      setMine(await apiClient.getMyVerification());
      await fetchUser();
    } catch (err) {
      toast.error(apiError(err, c.verify.failed));
    } finally {
      setSubmitting(false);
    }
  };

  const docIcon = (kind: string) => (kind === "NATIONAL_ID" || kind === "PROFESSION_PROOF" ? IdCard : kind === "COMMERCIAL_REGISTER" || kind === "TAX_CARD" ? FileText : Camera);
  const fromSignup = !!presetType;

  const bar = (
    <div className="lg:hidden">
      <AppBar
        tone="plain"
        back={{ href: "/profile", label: c.nav.back }}
        title={mine?.latest?.status === "PENDING" || mine?.proType ? c.verify.statusTitle : undefined}
        trailing={
          fromSignup ? (
            <Link href={redirect ?? "/"} className="focus-ring flex min-h-11 items-center rounded-xs px-2 text-sm font-semibold text-action-text">
              {c.auth.later}
            </Link>
          ) : null
        }
      />
    </div>
  );

  if (loadError && !mine) {
    return (
      <div data-v2 className="mx-auto max-w-xl">
        {bar}
        <OfflineBanner className="mx-5 mt-4" />
        <ErrorState message={loadError} onRetry={() => void load()} />
      </div>
    );
  }

  if (!mine) {
    return (
      <div data-v2 className="mx-auto max-w-xl">
        {bar}
        <div className="flex flex-col gap-4 px-5 py-5 lg:py-10" aria-busy>
          <div className="skeleton h-[88px] rounded-lg" />
          <div className="skeleton h-6 w-1/2 rounded-xs" />
          {[0, 1, 2].map((i) => (
            <div key={i} className="skeleton h-[68px] rounded-lg" />
          ))}
        </div>
      </div>
    );
  }

  const pending = mine.latest?.status === "PENDING";
  // A verified technician who now says «شركة» came to apply as one: the form is what they need.
  const settled = !!mine.proType && (proRole(user) ?? mine.proType) === mine.proType && mine.latest?.status !== "REJECTED" && !again;
  // Documents are required unless the country list (or the API) says this
  // country truly needs none; unknown requirements block sending.
  const ready =
    knownDocs !== undefined &&
    required.every((k) => docs[k]) &&
    (type !== "COMPANY" || companyName.trim().length >= 2);

  if (pending) {
    return (
      <div data-v2 className="mx-auto max-w-xl">
        {bar}
        <div className="flex flex-col gap-4 px-5 pb-8 pt-3 lg:pt-10">
          <OfflineBanner />
          <h1 className="m-0 hidden text-2xl font-bold lg:block">{c.verify.statusTitle}</h1>
          <section role="status" className="v2-rise flex flex-col items-center gap-4 rounded-lg bg-card p-5 text-center shadow-1">
            <span aria-hidden className="grid size-[72px] place-items-center rounded-full bg-signal-soft text-signal-strong">
              <Clock className="size-[34px]" strokeWidth={1.75} />
            </span>
            <p className="m-0 text-xl font-bold">{c.verify.pendingTitle}</p>
            <p className="m-0 text-sm leading-[1.7] text-muted-foreground">{c.verify.pendingBody}</p>
            {mine.latest?.createdAt ? (
              <p className="m-0 text-[13px] text-muted-foreground tabular">{c.verify.submittedOn(new Date(mine.latest.createdAt).toLocaleDateString(c.ar ? "ar-EG-u-nu-latn" : "en-GB"))}</p>
            ) : null}
            <FloorIndicator
              current={1}
              floors={c.verify.stages.map((t) => ({ ar: t, en: t }))}
              offTone="divider"
              size="md"
              label={c.verify.statusTitle}
              className="mt-1"
            />
          </section>
          <section className="v2-rise flex flex-col gap-3 rounded-lg bg-card p-4 shadow-1" style={{ ["--i" as string]: 1 }}>
            <p className="m-0 text-[15px] font-semibold">{c.verify.startNowTitle}</p>
            <p className="m-0 text-[13px] leading-[1.7] text-muted-foreground">{c.verify.startNowBody}</p>
            <Link href="/market" className="focus-ring press flex h-12 items-center justify-center gap-2 rounded-md bg-action text-[15px] font-semibold text-action-foreground hover:bg-action-hover">
              <Camera aria-hidden className="size-5" strokeWidth={1.75} />
              {c.verify.startNow}
            </Link>
          </section>
        </div>
      </div>
    );
  }

  return (
    <div data-v2 className="mx-auto flex min-h-[100dvh] max-w-xl flex-col lg:min-h-0">
      {bar}
      {fromSignup ? (
        <div className="px-5 pb-2 lg:hidden">
          <StepBar step={4} />
        </div>
      ) : null}
      <div className="flex flex-1 flex-col gap-4 px-5 pb-6 pt-4 lg:pt-10">
        <h1 className="sr-only lg:not-sr-only lg:m-0 lg:text-2xl lg:font-bold">{c.verify.title}</h1>
        <OfflineBanner />
        {loadError ? (
          <div role="alert" className="flex items-center justify-between gap-3 rounded-md bg-destructive-soft px-4 py-3 text-[13px] text-destructive">
            {loadError}
            <button type="button" onClick={() => void load()} className="focus-ring min-h-11 rounded-xs font-semibold">
              {c.states.retry}
            </button>
          </div>
        ) : null}

        {mine.proType ? (
          <section className="flex items-center gap-3 rounded-lg bg-card p-4 shadow-1">
            <span aria-hidden className="grid size-11 place-items-center rounded-full bg-success-soft text-success">
              <BadgeCheck className="size-6" strokeWidth={1.75} />
            </span>
            <span className="flex flex-col gap-1">
              <b className="text-[15px] font-semibold">{c.verify.approvedTitle}</b>
              <span className="text-[13px] text-muted-foreground">
                {proLabel(mine.proType)}
                {mine.companyName ? ` · ${mine.companyName}` : ""}
              </span>
            </span>
          </section>
        ) : (
          <section className="flex items-center gap-3 rounded-xl bg-ink p-4 text-white">
            <StatusBadge tone="signal" className="rounded-sm px-3 py-2 text-sm">PRO</StatusBadge>
            <span className="flex flex-col gap-1">
              <b className="text-base font-semibold">{type === "COMPANY" ? c.verify.heroCompany : c.verify.heroTech}</b>
              <span className="text-[13px] leading-relaxed text-on-ink-muted">{c.verify.heroBody}</span>
            </span>
          </section>
        )}

        {settled ? (
          <div className="flex flex-col gap-3">
            <Link href="/provider" className="focus-ring press flex h-12 items-center justify-center rounded-md bg-action text-[15px] font-semibold text-action-foreground hover:bg-action-hover">
              {c.verify.toJobs}
            </Link>
            <button
              type="button"
              onClick={() => setAgain(true)}
              className="focus-ring press flex h-12 items-center justify-center rounded-md border-[1.5px] border-action! text-[15px] font-semibold text-action-text hover:bg-action-soft"
            >
              {c.verify.again}
            </button>
          </div>
        ) : null}

        {mine.latest?.status === "REJECTED" && (
          <div role="alert" className="flex items-start gap-3 rounded-md bg-destructive-soft px-4 py-3 text-sm text-destructive">
            <XCircle aria-hidden className="mt-0.5 size-5 shrink-0" strokeWidth={1.75} />
            <span className="flex flex-col gap-1">
              <b className="font-semibold">{c.verify.rejectedTitle}</b>
              <span>{mine.latest.rejectionReason || c.verify.rejectedBody}</span>
            </span>
          </div>
        )}

        {settled ? null : (
          <>
            <div role="radiogroup" aria-label={c.verify.typeLabel} className="grid grid-cols-2 gap-1 rounded-md bg-divider p-1">
              {(["TECHNICIAN", "COMPANY"] as ProType[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  role="radio"
                  aria-checked={type === t}
                  onClick={() => {
                    setType(t);
                    setDocs({});
                  }}
                  className={cn(
                    "focus-ring flex min-h-11 items-center justify-center gap-2 rounded-md px-2 text-sm font-semibold transition-colors duration-200",
                    type === t ? "bg-card text-foreground shadow-1" : "text-muted-foreground",
                  )}
                >
                  {t === "TECHNICIAN" ? <Wrench aria-hidden className="size-5" strokeWidth={1.75} /> : <Building2 aria-hidden className="size-5" strokeWidth={1.75} />}
                  {t === "TECHNICIAN" ? c.verify.tech : c.verify.company}
                </button>
              ))}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="flex flex-col gap-2 text-[13px] font-semibold">
                {c.verify.country}
                <select
                  className="focus-ring h-12 w-full rounded-md border-[1.5px] border-input bg-card px-3 text-[15px] font-normal"
                  value={countryCode}
                  onChange={(e) => {
                    setCountryCode(e.target.value);
                    setDocs({});
                  }}
                >
                  {countries.map((x) => (
                    <option key={x.code} value={x.code}>
                      {name(x)}
                    </option>
                  ))}
                </select>
              </label>
              {type === "COMPANY" && (
                <label className="flex flex-col gap-2 text-[13px] font-semibold">
                  {c.verify.companyName}
                  <Input id="v-company" maxLength={200} value={companyName} onChange={(e) => setCompanyName(e.target.value)} />
                </label>
              )}
            </div>

            <h2 className="m-0 mt-1 text-base font-semibold">{c.verify.docsTitle}</h2>
            <div className="flex flex-col gap-3">
              {required.map((kind, i) => {
                const [ar, en] = DOC_LABELS[kind] ?? [kind, kind];
                const Icon = docIcon(kind);
                const done = !!docs[kind];
                return (
                  <label
                    key={kind}
                    style={{ ["--i" as string]: i }}
                    className={cn(
                      "v2-rise flex min-h-[68px] cursor-pointer items-center gap-3 rounded-lg bg-card px-4 py-3 focus-within:shadow-focus",
                      done ? "border-2 border-action" : "shadow-1",
                    )}
                  >
                    <span aria-hidden className={cn("grid size-11 shrink-0 place-items-center rounded-md", done ? "bg-action-soft text-action-text" : "bg-divider text-muted-foreground")}>
                      <Icon className="size-[22px]" strokeWidth={1.75} />
                    </span>
                    <span className="min-w-0 flex-1 text-sm font-semibold">{L(ar, en)}</span>
                    {uploading === kind ? (
                      <span className="flex items-center gap-2 text-[13px] text-muted-foreground">
                        <Loader2 aria-hidden className="size-4 animate-spin" />
                        {c.verify.uploading}
                      </span>
                    ) : done ? (
                      <StatusBadge tone="success">{c.verify.uploaded}</StatusBadge>
                    ) : (
                      <span className="flex items-center gap-1 text-[13px] font-semibold text-action-text">
                        <Upload aria-hidden className="size-4" strokeWidth={1.75} />
                        {c.verify.upload}
                      </span>
                    )}
                    <input type="file" accept="image/*" className="sr-only" onChange={(e) => void upload(kind, e.target.files?.[0])} />
                  </label>
                );
              })}
            </div>

            <label className="flex flex-col gap-2 text-[13px] font-semibold">
              {c.verify.note}
              <Textarea id="v-note" rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} className="font-normal" />
            </label>

            <p className="m-0 text-[13px] leading-[1.7] text-muted-foreground">{c.verify.private}</p>

            <div className="mt-auto pt-2 max-lg:sticky max-lg:bottom-0 max-lg:-mx-5 max-lg:bg-background max-lg:px-5 max-lg:pb-6">
              <button
                type="button"
                disabled={!ready || submitting}
                aria-busy={submitting}
                onClick={() => void submit()}
                className="focus-ring press flex h-[54px] w-full items-center justify-center gap-2 rounded-md bg-action text-base font-semibold text-action-foreground hover:bg-action-hover disabled:opacity-50"
              >
                {submitting && <Loader2 aria-hidden className="size-5 animate-spin" />}
                {c.verify.send}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
