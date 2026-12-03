"use client";

import { Badge } from "@/components/ui/badge";
import { DateText, ErrorState, LoadingState, Section } from "@/components/admin";
import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";

interface TeamMember {
  id: string;
  role: "OWNER" | "SALES" | "ACCOUNTS";
  status: "INVITED" | "ACTIVE" | "REMOVED";
  name: string | null;
  phone: string | null;
  invitedAt: string;
  joinedAt: string | null;
  removedAt: string | null;
}

interface BusinessTeam {
  capabilities: { supplier: boolean; cabinManufacturer: boolean };
  members: TeamMember[];
}

const ROLE_AR: Record<TeamMember["role"], string> = { OWNER: "مالك", SALES: "مبيعات", ACCOUNTS: "حسابات" };
const STATUS_AR: Record<TeamMember["status"], string> = {
  ACTIVE: "نشط",
  INVITED: "بانتظار القبول",
  REMOVED: "تمت إزالته",
};

/**
 * Read-only: capabilities (supplier / cabin manufacturer) and the team of one
 * business. Members are managed by the business owner, never from here.
 */
export function BusinessTeamSection({ businessId }: { businessId: string }) {
  const { data, error, loading, reload } = useAsync(
    () => apiClient.getBusinessTeam(businessId) as Promise<BusinessTeam>,
    [businessId],
  );

  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (loading && !data) return <LoadingState variant="detail" />;
  if (!data) return null;

  const { capabilities, members } = data;

  return (
    <Section title="الفريق والصلاحيات" description="عرض فقط. يدير المالك الأعضاء من بوابة التاجر أو تطبيق الأعمال.">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted-foreground">نوع النشاط:</span>
        {capabilities.supplier ? <Badge>مورد قطع</Badge> : null}
        {capabilities.cabinManufacturer ? <Badge>مصنع كبائن</Badge> : null}
        {!capabilities.supplier && !capabilities.cabinManufacturer ? <Badge variant="secondary">غير محدد</Badge> : null}
      </div>
      {members.length === 0 ? (
        <p className="text-sm text-muted-foreground">لا يوجد أعضاء بعد.</p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {members.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
              <div className="min-w-0">
                <p className="font-medium">{m.name ?? "لم ينضم بعد"}</p>
                {m.phone ? (
                  <bdi dir="ltr" className="text-sm text-muted-foreground">
                    {m.phone}
                  </bdi>
                ) : null}
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={m.role === "OWNER" ? "default" : "secondary"}>{ROLE_AR[m.role]}</Badge>
                <Badge variant={m.status === "ACTIVE" ? "default" : "secondary"}>{STATUS_AR[m.status]}</Badge>
                <DateText value={m.joinedAt ?? m.invitedAt} className="text-xs text-muted-foreground" />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
