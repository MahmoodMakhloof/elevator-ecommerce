"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Loader2, Save, ShieldCheck, User as UserIcon, UserX } from "lucide-react";
import { toast } from "react-hot-toast";

import { User } from "@/lib/types";
import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { apiErrorText, arabicLabel } from "@/lib/i18n";
import { accountStatus, roleVariant } from "@/lib/accounts";
import { ActAsButton } from "@/components/market/ActAsButton";
import { TrustSection } from "@/components/trust/TrustSection";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DateText,
  EmptyState,
  ErrorState,
  InfoList,
  InfoRow,
  LoadingState,
  PageHeader,
  Section,
  SegmentedControl,
  StatusBadge,
  useConfirm,
} from "@/components/admin";

const BACK = { backHref: "/dashboard/users", backLabel: "المستخدمون" } as const;

/**
 * What PATCH /users/:id accepts (backend users.service update):
 *  - ADMIN targets, or a change TO admin → 403 (superadmin-only, under حسابات المسؤولين);
 *  - any role change to/from TRADER or CABIN_MANUFACTURER → 400 (own creation flows);
 * so the only role change ever accepted here is FINANCE → CUSTOMER.
 */
/** Backend role not in the frontend UserRole union, hence the string type. */
const ROLE_CHANGE_FROM: string = "FINANCE";
const ROLE_CHANGE_TO = "CUSTOMER";

const linkClass = "font-medium text-primary hover:underline";

export default function UserDetailsPage() {
  const params = useParams();
  const id = params.id as string;

  const { data: user, error, loading, reload } = useAsync(
    async () => (id ? ((await apiClient.getUser(id)) as User | null) : null),
    [id],
  );

  // A failed reload (e.g. right after saving) keeps the previous data; say so.
  useEffect(() => {
    if (error && user) toast.error("تعذّر تحديث البيانات");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);

  const [saving, setSaving] = useState(false);
  const [isActive, setIsActive] = useState<boolean>(false);
  const { confirm, confirmDialog } = useConfirm();

  // Every (re)load resets the editable field to the saved value.
  useEffect(() => {
    if (!user) return;
    setIsActive(user.isActive ?? true);
  }, [user]);

  /** Same payload shape as before: { isActive, role }. */
  const save = async (payload: { isActive: boolean; role: string }) => {
    if (!user || saving) return;
    setSaving(true);
    try {
      await apiClient.updateUser(user.id, payload);
      toast.success("تم تحديث المستخدم بنجاح");
      await reload();
    } catch (e) {
      toast.error(`تعذّر تحديث المستخدم: ${apiErrorText(e)}`);
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateUser = () => {
    if (!user) return;
    void save({ isActive, role: user.role });
  };

  const handleRoleToCustomer = async () => {
    if (!user) return;
    const { confirmed } = await confirm({
      title: "تحويل الحساب إلى عميل؟",
      description: `سيصبح دور ${user.name} «${arabicLabel(ROLE_CHANGE_TO)}» بدلًا من «${arabicLabel(user.role)}»، ويفقد صلاحيات لوحة الإدارة.`,
      confirmLabel: "تأكيد",
      tone: "destructive",
    });
    if (!confirmed) return;
    await save({ isActive: user.isActive ?? true, role: ROLE_CHANGE_TO });
  };

  if (loading && !user) {
    return (
      <div>
        <PageHeader title="تفاصيل المستخدم" {...BACK} />
        <LoadingState variant="detail" />
      </div>
    );
  }

  if (error && !user) {
    return (
      <div>
        <PageHeader title="تفاصيل المستخدم" {...BACK} />
        <ErrorState error={error} title="تعذّر تحميل تفاصيل المستخدم" onRetry={reload} />
      </div>
    );
  }

  if (!user) {
    return (
      <div>
        <PageHeader title="تفاصيل المستخدم" {...BACK} />
        <EmptyState
          icon={<UserX />}
          title="المستخدم غير موجود"
          description="ربما حُذف الحساب أو أن الرابط غير صحيح."
          action={
            <Button variant="outline" size="sm" asChild>
              <Link href="/dashboard/users">العودة إلى المستخدمين</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const isAdmin = user.role === "ADMIN";
  const dirty = !isAdmin && isActive !== (user.isActive ?? true);

  return (
    <div>
      <PageHeader
        title={user.name}
        description="تفاصيل المستخدم"
        meta={<StatusBadge status={accountStatus(user.isActive ?? true)} />}
        actions={
          (user.isActive ?? true) && ["CUSTOMER", "TRADER", "CABIN_MANUFACTURER"].includes(user.role) ? (
            <div className="flex flex-wrap gap-2">
              <ActAsButton input={{ userId: user.id, app: "client" }} label="افتح الموقع باسمه" />
              {user.role !== "CUSTOMER" ? <ActAsButton input={{ userId: user.id, app: "trader" }} label="افتح بوابته باسمه" /> : null}
            </div>
          ) : undefined
        }
        {...BACK}
      />

      <div className="grid max-w-4xl gap-6 lg:grid-cols-2">
        <Section title="بيانات المستخدم" icon={<UserIcon />}>
          <InfoList>
            <InfoRow label="الاسم" value={user.name} />
            <InfoRow label="البريد الإلكتروني" value={user.email} ltr copyable />
            {user.phone ? <InfoRow label="الهاتف" value={user.phone} ltr copyable /> : null}
            <InfoRow label="تاريخ الإنشاء" value={<DateText value={user.createdAt} withTime />} />
          </InfoList>
        </Section>

        <Section title="الدور والحالة" icon={<ShieldCheck />}>
          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium text-foreground">الدور</span>
              <div className="flex flex-wrap items-center gap-3">
                <Badge variant={roleVariant(user.role)}>{arabicLabel(user.role)}</Badge>
                {user.role === ROLE_CHANGE_FROM ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void handleRoleToCustomer()}
                    disabled={saving}
                  >
                    تحويل إلى عميل
                  </Button>
                ) : null}
              </div>
              <p className="text-xs text-muted-foreground">
                {isAdmin ? (
                  <>
                    حسابات المسؤولين يديرها المدير العام من{" "}
                    <Link href="/dashboard/admins" className={linkClass}>
                      حسابات المسؤولين
                    </Link>
                    ، بما فيها تفعيلها وتعطيلها.
                  </>
                ) : (
                  <>
                    لا يُغيَّر الدور من هنا: الموردون يُنشؤون من{" "}
                    <Link href="/dashboard/traders/new" className={linkClass}>
                      تاجر جديد
                    </Link>
                    ، ومصانع الكبائن من{" "}
                    <Link href="/dashboard/cabin-manufacturers/new" className={linkClass}>
                      مصنع كبائن جديد
                    </Link>
                    ، وحسابات المسؤولين يديرها المدير العام من{" "}
                    <Link href="/dashboard/admins" className={linkClass}>
                      حسابات المسؤولين
                    </Link>
                    .
                  </>
                )}
              </p>
            </div>

            {!isAdmin ? (
              <div className="flex flex-col gap-2">
                <span className="text-sm font-medium text-foreground">الحالة</span>
                <SegmentedControl
                  value={isActive ? "active" : "inactive"}
                  onChange={(v) => setIsActive(v === "active")}
                  ariaLabel="حالة الحساب"
                  options={[
                    { value: "active", label: "نشط" },
                    { value: "inactive", label: "غير نشط" },
                  ]}
                />
              </div>
            ) : null}

            {dirty ? (
              <div className="border-t border-border pt-4">
                <Button onClick={handleUpdateUser} disabled={saving} className="w-full">
                  {saving ? (
                    <>
                      <Loader2 className="animate-spin" aria-hidden="true" />
                      جارٍ الحفظ…
                    </>
                  ) : (
                    <>
                      <Save aria-hidden="true" />
                      حفظ التغييرات
                    </>
                  )}
                </Button>
              </div>
            ) : null}
          </div>
        </Section>

        <TrustSection userId={user.id} />
      </div>

      {confirmDialog}
    </div>
  );
}
