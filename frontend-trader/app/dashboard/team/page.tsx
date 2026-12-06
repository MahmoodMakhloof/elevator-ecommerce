"use client";

import { useEffect, useState } from "react";
import { UserPlus, Users } from "lucide-react";
import { toast } from "react-hot-toast";

import {
  ConfirmDialog,
  DateText,
  EmptyState,
  ErrorState,
  FilterTabs,
  LoadingState,
  PageHeader,
  ResponsiveTable,
  Section,
  type FilterOption,
  type ResponsiveColumn,
} from "@/components/portal";
import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TeamActivity } from "@/components/business/team-activity";
import { apiClient } from "@/lib/api/client";
import { getBackendMessage, getErrorMessage } from "@/lib/api/errors";
import { useI18n, type Messages } from "@/lib/i18n";
import type { BusinessMember, MemberStatus, TeamRole } from "@/lib/types/business";

const ROLES: readonly TeamRole[] = ["SALES", "ACCOUNTS"];
const STATUS_TONE: Record<MemberStatus, BadgeVariant> = { ACTIVE: "success", INVITED: "warning", REMOVED: "neutral" };

/** Backend answers in English; show the matching translated sentence. */
function teamErrorMessage(err: unknown, t: Messages): string {
  const m = getBackendMessage(err) ?? "";
  const e = t.business.team.errors;
  if (/already on the team/i.test(m)) return e.alreadyMember;
  if (/account owner/i.test(m)) return e.ownerNumber;
  if (/invalid mobile/i.test(m)) return e.invalidPhone;
  if (/at most/i.test(m)) return e.full;
  return getErrorMessage(err, t, e.generic);
}

/**
 * «الفريق»: the owner invites people by mobile number and sets their role.
 * The portal signs in with e-mail and password, so whoever is here is the
 * account owner; the server still enforces owner-only on every call.
 */
export default function TeamPage() {
  const { t } = useI18n();
  const [members, setMembers] = useState<BusinessMember[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);

  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<TeamRole>("SALES");
  const [inviting, setInviting] = useState(false);
  const [toRemove, setToRemove] = useState<BusinessMember | null>(null);

  useEffect(() => {
    let cancelled = false;
    apiClient.getBusinessTeam().then(
      (rows) => {
        if (cancelled) return;
        setMembers(rows);
        setError(null);
      },
      (err: unknown) => {
        if (!cancelled) setError(err);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const reload = () => setAttempt((n) => n + 1);

  const roleOptions: FilterOption<TeamRole>[] = ROLES.map((r) => ({ value: r, label: t.business.team.roles[r] }));

  async function invite(e: React.FormEvent) {
    e.preventDefault();
    if (!phone.trim() || inviting) return;
    setInviting(true);
    try {
      await apiClient.inviteBusinessMember({ phone: phone.trim(), role });
      toast.success(t.business.team.invited);
      setPhone("");
      reload();
    } catch (err) {
      toast.error(teamErrorMessage(err, t));
    } finally {
      setInviting(false);
    }
  }

  async function changeRole(m: BusinessMember, next: TeamRole) {
    if (m.role === next) return;
    try {
      await apiClient.changeBusinessMemberRole(m.id, next);
      toast.success(t.business.team.roleChanged);
      reload();
    } catch (err) {
      toast.error(teamErrorMessage(err, t));
    }
  }

  const columns: ResponsiveColumn<BusinessMember>[] = [
    {
      key: "name",
      header: t.business.team.colName,
      mobile: "title",
      cell: (m) => <span className="font-medium">{m.name ?? t.business.team.unnamed}</span>,
    },
    {
      key: "status",
      header: t.business.team.colStatus,
      mobile: "badge",
      cell: (m) => <Badge variant={STATUS_TONE[m.status]}>{t.business.team.statuses[m.status]}</Badge>,
    },
    {
      key: "phone",
      header: t.business.team.colPhone,
      mobile: "subtitle",
      cell: (m) => (m.phone ? <bdi dir="ltr">{m.phone}</bdi> : <span className="text-muted-foreground">{t.common.notAvailable}</span>),
    },
    {
      key: "role",
      header: t.business.team.colRole,
      cell: (m) =>
        m.role === "OWNER" ? (
          <Badge variant="primary">{t.business.team.ownerFixed}</Badge>
        ) : (
          <FilterTabs
            variant="segmented"
            value={m.role as TeamRole}
            onChange={(r) => void changeRole(m, r)}
            options={roleOptions}
            ariaLabel={t.business.team.changeRole}
          />
        ),
    },
    {
      key: "joined",
      header: t.business.team.members,
      mobile: "hidden",
      cell: (m) => <DateText value={m.joinedAt ?? m.invitedAt} className="text-muted-foreground" />,
    },
    {
      key: "actions",
      header: t.business.team.colActions,
      className: "text-end",
      cell: (m) =>
        m.role === "OWNER" ? null : (
          <Button variant="ghost" size="sm" className="text-destructive" onClick={() => setToRemove(m)}>
            {t.business.team.remove}
          </Button>
        ),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t.business.team.title} description={t.business.team.description} className="mb-0 md:mb-0" />

      <Section title={t.business.team.inviteTitle} icon={<UserPlus />} description={t.business.team.inviteHint}>
        <form onSubmit={invite} className="flex flex-col gap-4">
          <div className="grid gap-4 md:grid-cols-[minmax(0,18rem)_1fr]">
            <div className="flex flex-col gap-2">
              <Label htmlFor="team-phone">{t.business.team.phone}</Label>
              <Input
                id="team-phone"
                type="tel"
                dir="ltr"
                inputMode="tel"
                autoComplete="off"
                placeholder={t.business.team.phonePlaceholder}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label>{t.business.team.role}</Label>
              <FilterTabs variant="segmented" value={role} onChange={setRole} options={roleOptions} ariaLabel={t.business.team.role} />
              <p className="text-xs text-muted-foreground">{t.business.team.roleHints[role]}</p>
            </div>
          </div>
          <div>
            <Button type="submit" disabled={inviting || !phone.trim()}>
              {inviting ? t.business.team.inviting : t.business.team.invite}
            </Button>
          </div>
        </form>
      </Section>

      <Section title={t.business.team.members} icon={<Users />} flush>
        {error && !members ? (
          <ErrorState
            title={t.business.team.loadError}
            error={error}
            onRetry={() => {
              setError(null);
              reload();
            }}
          />
        ) : !members ? (
          <LoadingState variant="page" />
        ) : (
          <ResponsiveTable
            data={members}
            columns={columns}
            getRowKey={(m) => m.id}
            empty={<EmptyState icon={<Users />} title={t.business.team.members} compact />}
          />
        )}
      </Section>

      <TeamActivity />

      <ConfirmDialog
        open={toRemove !== null}
        onOpenChange={(o) => !o && setToRemove(null)}
        tone="destructive"
        title={t.business.team.removeTitle}
        description={t.business.team.removeDescription}
        confirmLabel={t.business.team.remove}
        onConfirm={async () => {
          if (!toRemove) return;
          await apiClient.removeBusinessMember(toRemove.id);
          toast.success(t.business.team.removed);
          setToRemove(null);
          reload();
        }}
      />
    </div>
  );
}
