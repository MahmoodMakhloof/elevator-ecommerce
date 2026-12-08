"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Check, X } from "lucide-react";
import { toast } from "react-hot-toast";

import { apiClient } from "@/lib/api/client";
import { apiErrorText } from "@/lib/i18n";
import { useAsync } from "@/lib/use-async";
import { DOC_KIND, flag, PRO_TYPE, VERIFICATION_STATUS } from "@/lib/market";
import { Button } from "@/components/ui/button";
import { DateText, ErrorState, LoadingState, PageHeader, Section, usePrompt } from "@/components/admin";
import { ProviderWorksReview } from "../../providers/_works";

interface Detail {
  id: string;
  type: string;
  companyName: string | null;
  countryCode: string;
  documents: Array<{ kind: string; url: string }>;
  note: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED";
  rejectionReason: string | null;
  createdAt: string;
  reviewedAt: string | null;
  reviewedBy: { name: string } | null;
  user: { id: string; name: string; email: string | null; loginPhone: string | null; phone: string | null; proType: string | null; createdAt: string };
}

/** Look at the documents, then approve or reject with a reason the customer reads. */
export default function VerificationDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { prompt, dialog } = usePrompt();
  const [busy, setBusy] = useState(false);
  const { data, error, loading, reload } = useAsync(() => apiClient.getVerification(id) as Promise<Detail>, [id]);

  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (loading || !data) return <LoadingState variant="detail" />;
  const v = data;

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try {
      await fn();
      toast.success(ok);
      router.push("/dashboard/verifications");
    } catch (err) {
      toast.error(apiErrorText(err));
    } finally {
      setBusy(false);
    }
  };

  const reject = async () => {
    const reason = await prompt({
      title: "رفض طلب التوثيق",
      label: "السبب (سيظهر للعميل)",
      placeholder: "مثال: صورة السجل التجاري غير واضحة",
      multiline: true,
      requiredMessage: "السبب مطلوب",
      confirmLabel: "رفض",
    });
    if (reason) await act(() => apiClient.rejectVerification(id, reason), "تم الرفض");
  };

  return (
    <div className="space-y-5">
      {dialog}
      <PageHeader
        title={v.companyName || v.user.name}
        backHref="/dashboard/verifications"
        description={`${PRO_TYPE[v.type]} · ${flag(v.countryCode)} · ${VERIFICATION_STATUS[v.status]}`}
        actions={
          v.status === "PENDING" ? (
            <>
              <Button variant="outline" disabled={busy} onClick={() => void reject()}>
                <X className="size-4" />
                رفض
              </Button>
              <Button disabled={busy} onClick={() => void act(() => apiClient.approveVerification(id), "تم التوثيق")}>
                <Check className="size-4" />
                موافقة
              </Button>
            </>
          ) : v.status === "APPROVED" && v.user.proType ? (
            <Button variant="outline" disabled={busy} onClick={() => void act(() => apiClient.revokeVerification(v.user.id), "تم سحب التوثيق")}>
              سحب التوثيق
            </Button>
          ) : null
        }
      />

      <Section title="العميل">
        <div className="space-y-1 text-sm">
          <p className="font-semibold">{v.user.name}</p>
          <p dir="ltr" className="text-start">{v.user.loginPhone ?? v.user.phone}</p>
          {v.user.email && <p dir="ltr" className="text-start">{v.user.email}</p>}
          <p className="text-muted-foreground">
            عضو منذ <DateText value={v.user.createdAt} /> · قدّم الطلب <DateText value={v.createdAt} relative />
          </p>
          {v.note && <p className="rounded-md bg-muted/50 p-2">{v.note}</p>}
          {v.status === "REJECTED" && v.rejectionReason && <p className="text-destructive">سبب الرفض: {v.rejectionReason}</p>}
          {v.reviewedBy && (
            <p className="text-muted-foreground">
              راجعه {v.reviewedBy.name} · <DateText value={v.reviewedAt} relative />
            </p>
          )}
        </div>
      </Section>

      <Section title="المستندات">
        <div className="grid gap-4 sm:grid-cols-2">
          {v.documents.map((d) => {
            const url = apiClient.apiFileUrl(d.url);
            return (
              <a key={d.url} href={url} target="_blank" rel="noreferrer" className="space-y-2 rounded-md border p-2">
                <p className="text-sm font-medium">{DOC_KIND[d.kind] ?? d.kind}</p>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={url} alt={DOC_KIND[d.kind] ?? d.kind} className="max-h-80 w-full rounded object-contain" />
              </a>
            );
          })}
        </div>
      </Section>

      {/* v11: the applicant's «أعمال سابقة» (proof photos per service), reviewed with the documents. */}
      <ProviderWorksReview userId={v.user.id} />
    </div>
  );
}
