"use client";

import { useState } from "react";
import Link from "next/link";
import { EyeOff, Eye, Lock, Send, UserPlus } from "lucide-react";
import { toast } from "react-hot-toast";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ButtonLoading } from "@/components/ui/loading";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DateText, useConfirm } from "@/components/admin";
import { apiClient } from "@/lib/api/client";
import { apiErrorText } from "@/lib/i18n";
import { flag, toggleIn } from "@/lib/market";
import { CountrySelect, useCountries, useFlatCategories } from "./pickers";
import { RatingStars } from "@/components/ui/rating-stars";

export interface ModeratedRequest {
  id: string;
  status: string;
  countryCode: string;
  offersCount?: number;
  expiresAt: string;
  hiddenAt?: string | null;
  hiddenReason?: string | null;
  redispatchedAt?: string | null;
  categoryId?: string | null;
}

/** "Hidden by moderation" banner for a request or an offer. */
export function HiddenBanner({ hiddenAt, reason, what }: { hiddenAt?: string | null; reason?: string | null; what: string }) {
  if (!hiddenAt) return null;
  return (
    <div role="status" className="rounded-md bg-destructive-soft p-3 text-sm text-destructive">
      {what} مخفي بقرار الإشراف منذ <DateText value={hiddenAt} relative />
      {reason ? ` — ${reason}` : ""}
    </div>
  );
}

/** Admin actions on one part request: hide/unhide, close, send again, invite traders. */
export function RequestModerationBar({ request, onChanged, openInvite = false }: { request: ModeratedRequest; onChanged: () => void; openInvite?: boolean }) {
  const { confirm, confirmDialog } = useConfirm();
  const [busy, setBusy] = useState<string | null>(null);
  // `openInvite`: the no-response rescue alert links here with ?invite=1 (one click to invite traders).
  const [inviteOpen, setInviteOpen] = useState(openInvite && !request.hiddenAt);
  const open = request.status === "OPEN" && new Date(request.expiresAt) > new Date();

  const run = async (key: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(key);
    try {
      await fn();
      toast.success(ok);
      onChanged();
    } catch (e) {
      toast.error(apiErrorText(e));
    } finally {
      setBusy(null);
    }
  };

  const hide = async () => {
    const r = await confirm({
      title: "إخفاء الطلب عن التجار؟",
      description: "يختفي الطلب من صناديق التجار ولا يقبل عروضًا جديدة. يرى العميل أنه مخفي بقرار الإشراف مع السبب.",
      confirmLabel: "إخفاء",
      tone: "destructive",
      reasonRequired: true,
      reasonMinLength: 3,
      reasonLabel: "السبب (يراه العميل)",
    });
    if (r.confirmed && r.reason) await run("hide", () => apiClient.hidePartRequest(request.id, r.reason!), "تم إخفاء الطلب");
  };

  const close = async () => {
    const r = await confirm({
      title: "إغلاق الطلب؟",
      description: "يتوقف استقبال العروض على هذا الطلب. العروض الحالية تبقى ظاهرة للعميل.",
      confirmLabel: "إغلاق",
      withReason: true,
      reasonLabel: "ملاحظة (اختياري)",
    });
    if (r.confirmed) await run("close", () => apiClient.closePartRequest(request.id, r.reason || undefined), "تم إغلاق الطلب");
  };

  const redispatch = async () => {
    setBusy("redispatch");
    try {
      const res = await apiClient.redispatchPartRequest(request.id);
      toast.success(`أُرسل إلى ${res.newTraders} تاجر جديد، وتذكير لـ ${res.reminded} لم يفتحوه`);
      onChanged();
    } catch (e) {
      toast.error(apiErrorText(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {confirmDialog}
      {request.hiddenAt ? (
        <Button size="sm" variant="outline" disabled={!!busy} onClick={() => void run("unhide", () => apiClient.unhidePartRequest(request.id), "عاد الطلب ظاهرًا")}>
          {busy === "unhide" ? <ButtonLoading /> : <><Eye /> إظهار الطلب</>}
        </Button>
      ) : (
        <Button size="sm" variant="outline" disabled={!!busy} onClick={() => void hide()}>
          {busy === "hide" ? <ButtonLoading /> : <><EyeOff /> إخفاء الطلب</>}
        </Button>
      )}
      {open && (
        <>
          <Button size="sm" variant="outline" disabled={!!busy || !!request.hiddenAt} onClick={() => void redispatch()}>
            {busy === "redispatch" ? <ButtonLoading /> : <><Send /> إعادة الإرسال</>}
          </Button>
          <Button size="sm" variant="outline" disabled={!!busy || !!request.hiddenAt} onClick={() => setInviteOpen(true)}>
            <UserPlus /> دعوة تجار
          </Button>
          <Button size="sm" variant="outline" disabled={!!busy} onClick={() => void close()}>
            {busy === "close" ? <ButtonLoading /> : <><Lock /> إغلاق الطلب</>}
          </Button>
        </>
      )}
      {request.redispatchedAt && (
        <span className="text-xs text-muted-foreground">
          آخر إعادة إرسال <DateText value={request.redispatchedAt} relative />
        </span>
      )}
      {inviteOpen && (
        <InviteTradersDialog
          request={request}
          onClose={() => setInviteOpen(false)}
          onInvited={() => {
            setInviteOpen(false);
            onChanged();
          }}
        />
      )}
    </div>
  );
}

/** Hide / show one offer (hidden offers disappear for the customer). */
export function OfferModerationButton({
  offer,
  onChanged,
}: {
  offer: { id: string; hiddenAt?: string | null };
  onChanged: () => void;
}) {
  const { confirm, confirmDialog } = useConfirm();
  const [busy, setBusy] = useState(false);
  const act = async () => {
    let reason: string | undefined;
    if (!offer.hiddenAt) {
      const r = await confirm({
        title: "إخفاء العرض عن العميل؟",
        description: "يختفي العرض من صفحة العميل. يرى التاجر أنه مخفي بقرار الإشراف مع السبب.",
        confirmLabel: "إخفاء",
        tone: "destructive",
        reasonRequired: true,
        reasonMinLength: 3,
        reasonLabel: "السبب (يراه التاجر)",
      });
      if (!r.confirmed || !r.reason) return;
      reason = r.reason;
    }
    setBusy(true);
    try {
      if (offer.hiddenAt) await apiClient.unhidePartOffer(offer.id);
      else await apiClient.hidePartOffer(offer.id, reason!);
      toast.success(offer.hiddenAt ? "عاد العرض ظاهرًا" : "تم إخفاء العرض");
      onChanged();
    } catch (e) {
      toast.error(apiErrorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      {confirmDialog}
      <Button size="sm" variant="ghost" disabled={busy} onClick={() => void act()}>
        {busy ? <ButtonLoading /> : offer.hiddenAt ? <><Eye /> إظهار</> : <><EyeOff /> إخفاء</>}
      </Button>
    </>
  );
}

interface Candidate {
  id: string;
  companyName: string;
  countryCode: string;
  phone: string | null;
  isVerified: boolean;
  rating: number;
  user: { name: string; loginPhone: string | null; phone: string | null } | null;
  categories: Array<{ id: string; name: string; nameAr: string | null }>;
  exportsTo: string[];
  alreadyDispatched: boolean;
}

/** Search traders by name/phone, country and category, and send them the request. */
function InviteTradersDialog({
  request,
  onClose,
  onInvited,
}: {
  request: ModeratedRequest;
  onClose: () => void;
  onInvited: () => void;
}) {
  const countries = useCountries();
  const categories = useFlatCategories();
  const [search, setSearch] = useState("");
  const [countryCode, setCountryCode] = useState(request.countryCode);
  const [categoryId, setCategoryId] = useState(request.categoryId ?? "");
  const [rows, setRows] = useState<Candidate[] | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);

  const find = async () => {
    setLoading(true);
    try {
      setRows(
        (await apiClient.getInviteCandidates(request.id, {
          search: search.trim() || undefined,
          countryCode: countryCode || undefined,
          categoryId: categoryId || undefined,
          limit: 30,
        })) as Candidate[],
      );
    } catch (e) {
      toast.error(apiErrorText(e));
    } finally {
      setLoading(false);
    }
  };

  const send = async () => {
    setSending(true);
    try {
      const res = await apiClient.inviteTraders(request.id, selected);
      toast.success(`تمت دعوة ${res.invited} تاجر${res.skipped ? ` (تخطّي ${res.skipped})` : ""}`);
      onInvited();
    } catch (e) {
      toast.error(apiErrorText(e));
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>دعوة تجار لهذا الطلب</DialogTitle>
          <DialogDescription>
            يصل الطلب للتجار المختارين حتى لو لم يختاروا هذا القسم أو هذه الدولة. التجار الموقوفون لا يظهرون.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-2 md:grid-cols-4"
          onSubmit={(e) => {
            e.preventDefault();
            void find();
          }}
        >
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="الاسم أو رقم الجوال" className="md:col-span-2" />
          <CountrySelect value={countryCode} onChange={setCountryCode} countries={countries} emptyLabel="كل الدول" />
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            aria-label="القسم"
            className="flex h-10 w-full rounded border border-input bg-card px-3 text-sm"
          >
            <option value="">كل الأقسام</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.parentId ? "↳ " : ""}
                {c.nameAr || c.name}
              </option>
            ))}
          </select>
          <Button type="submit" variant="secondary" disabled={loading} className="md:col-span-4">
            {loading ? <ButtonLoading /> : "بحث"}
          </Button>
        </form>

        {rows && (
          <ul className="max-h-80 divide-y overflow-y-auto rounded-md border">
            {rows.length === 0 && <li className="p-3 text-sm text-muted-foreground">لا يوجد تجار مطابقون.</li>}
            {rows.map((t) => (
              <li key={t.id} className="flex items-start gap-3 p-3 text-sm">
                <input
                  type="checkbox"
                  className="mt-1 size-4"
                  disabled={t.alreadyDispatched}
                  checked={t.alreadyDispatched || selected.includes(t.id)}
                  onChange={() => setSelected((s) => toggleIn(s, t.id))}
                  aria-label={t.companyName}
                />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    <Link href={`/dashboard/traders/${t.id}`} className="hover:underline" target="_blank">
                      {t.companyName}
                    </Link>{" "}
                    {flag(t.countryCode)}
                    {t.isVerified && <span className="ms-2 text-xs text-success">موثّق</span>}
                    {t.alreadyDispatched && <span className="ms-2 text-xs text-muted-foreground">(وصله الطلب)</span>}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t.user?.name} · <span dir="ltr">{t.user?.loginPhone ?? t.phone ?? t.user?.phone ?? "—"}</span>
                    {t.rating ? <> · <RatingStars compact value={t.rating} /></> : null}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {t.categories.map((c) => c.nameAr || c.name).join("، ") || "بدون أقسام"}
                    {t.exportsTo.length ? ` · يصدّر إلى ${t.exportsTo.map(flag).join(" ")}` : ""}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            إلغاء
          </Button>
          <Button onClick={() => void send()} disabled={!selected.length || sending}>
            {sending ? <ButtonLoading /> : `دعوة (${selected.length})`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
