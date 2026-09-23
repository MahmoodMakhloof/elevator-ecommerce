"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { isAxiosError } from "axios";
import { toast } from "react-hot-toast";
import { Loader2, MapPinned, Save, Undo2 } from "lucide-react";
import { apiClient } from "@/lib/api/client";
import {
  AdminCoverageRow,
  SERVICE_TYPES,
  SERVICE_TYPE_DEFAULT_FEE_KEY,
  ServiceType,
  UpsertCoverageEntry,
} from "@/lib/service-requests";
import { CoverageTable } from "@/components/service-coverage/CoverageTable";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

function cloneRows(rows: AdminCoverageRow[]): AdminCoverageRow[] {
  return rows.map((row) => ({
    ...row,
    coverage: row.coverage.map((entry) => ({ ...entry })),
  }));
}

function apiErrorMessage(error: unknown, fallback: string): string {
  const message = isAxiosError(error)
    ? (error.response?.data as { message?: string } | undefined)?.message
    : undefined;
  return message || fallback;
}

export default function ServiceCoveragePage() {
  const [original, setOriginal] = useState<AdminCoverageRow[]>([]);
  const [draft, setDraft] = useState<AdminCoverageRow[]>([]);
  const [defaultFees, setDefaultFees] = useState<Record<ServiceType, number>>(
    {} as Record<ServiceType, number>,
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [rows, settings] = await Promise.all([
        apiClient.getServiceCoverage(),
        apiClient.getUnifiedSettings(),
      ]);
      setOriginal(rows);
      setDraft(cloneRows(rows));
      const fees = {} as Record<ServiceType, number>;
      for (const type of SERVICE_TYPES) {
        const key = SERVICE_TYPE_DEFAULT_FEE_KEY[type];
        fees[type] = Number(settings.values[key] ?? 0) || 0;
      }
      setDefaultFees(fees);
    } catch (error) {
      toast.error(apiErrorMessage(error, "تعذر تحميل تغطية المحافظات"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return draft;
    return draft.filter(
      (row) =>
        (row.nameAr ?? "").toLowerCase().includes(q) ||
        row.name.toLowerCase().includes(q),
    );
  }, [draft, search]);

  const originalById = useMemo(
    () => new Map(original.map((row) => [row.sectionId, row])),
    [original],
  );

  const dirtySectionIds = useMemo(() => {
    const set = new Set<string>();
    for (const row of draft) {
      const base = originalById.get(row.sectionId);
      if (!base) {
        set.add(row.sectionId);
        continue;
      }
      if (base.ordersEnabled !== row.ordersEnabled) {
        set.add(row.sectionId);
        continue;
      }
      for (const entry of row.coverage) {
        const baseEntry = base.coverage.find((e) => e.type === entry.type);
        if (
          !baseEntry ||
          baseEntry.isEnabled !== entry.isEnabled ||
          baseEntry.inspectionFee !== entry.inspectionFee
        ) {
          set.add(row.sectionId);
          break;
        }
      }
    }
    return set;
  }, [draft, originalById]);

  const isDirty = dirtySectionIds.size > 0;

  const updateRow = useCallback(
    (sectionId: string, updater: (row: AdminCoverageRow) => AdminCoverageRow) => {
      setDraft((rows) => rows.map((row) => (row.sectionId === sectionId ? updater(row) : row)));
    },
    [],
  );

  const onToggleType = useCallback(
    (sectionId: string, type: ServiceType, isEnabled: boolean) => {
      updateRow(sectionId, (row) => ({
        ...row,
        coverage: row.coverage.map((e) => (e.type === type ? { ...e, isEnabled } : e)),
      }));
    },
    [updateRow],
  );

  const onFeeChange = useCallback(
    (sectionId: string, type: ServiceType, fee: number | null) => {
      updateRow(sectionId, (row) => ({
        ...row,
        coverage: row.coverage.map((e) => (e.type === type ? { ...e, inspectionFee: fee } : e)),
      }));
    },
    [updateRow],
  );

  const onToggleOrders = useCallback(
    (sectionId: string, ordersEnabled: boolean) => {
      updateRow(sectionId, (row) => ({ ...row, ordersEnabled }));
    },
    [updateRow],
  );

  // Column bulk actions apply only to the currently visible (search-filtered)
  // rows — matches what the admin sees, not the whole list hiding behind it.
  const onToggleColumn = useCallback(
    (type: ServiceType, enabled: boolean) => {
      const visibleIds = new Set(filteredRows.map((r) => r.sectionId));
      setDraft((rows) =>
        rows.map((row) =>
          visibleIds.has(row.sectionId)
            ? {
                ...row,
                coverage: row.coverage.map((e) =>
                  e.type === type ? { ...e, isEnabled: enabled } : e,
                ),
              }
            : row,
        ),
      );
    },
    [filteredRows],
  );

  const onToggleOrdersColumn = useCallback(
    (enabled: boolean) => {
      const visibleIds = new Set(filteredRows.map((r) => r.sectionId));
      setDraft((rows) =>
        rows.map((row) =>
          visibleIds.has(row.sectionId) ? { ...row, ordersEnabled: enabled } : row,
        ),
      );
    },
    [filteredRows],
  );

  const discard = () => setDraft(cloneRows(original));

  const save = async () => {
    const entries: UpsertCoverageEntry[] = [];
    const ordersChanges: Array<{ sectionId: string; ordersEnabled: boolean }> = [];

    for (const row of draft) {
      const base = originalById.get(row.sectionId);
      if (!base || base.ordersEnabled !== row.ordersEnabled) {
        ordersChanges.push({ sectionId: row.sectionId, ordersEnabled: row.ordersEnabled });
      }
      for (const entry of row.coverage) {
        const baseEntry = base?.coverage.find((e) => e.type === entry.type);
        if (
          !baseEntry ||
          baseEntry.isEnabled !== entry.isEnabled ||
          baseEntry.inspectionFee !== entry.inspectionFee
        ) {
          entries.push({
            sectionId: row.sectionId,
            type: entry.type,
            isEnabled: entry.isEnabled,
            inspectionFee: entry.inspectionFee,
          });
        }
      }
    }

    if (entries.length === 0 && ordersChanges.length === 0) return;

    setSaving(true);
    // Tracks whether ANY write actually landed on the server — a coverage
    // PUT, or at least one orders PATCH. A total failure (nothing persisted,
    // e.g. the coverage PUT itself rejects before any orders PATCH is even
    // attempted) must leave the admin's draft untouched so they can just
    // retry; only a partial or full success needs the server refetch below.
    let anyWriteSucceeded = false;
    try {
      if (entries.length > 0) {
        await apiClient.upsertServiceCoverage(entries);
        anyWriteSucceeded = true;
      }
      if (ordersChanges.length > 0) {
        const results = await Promise.allSettled(
          ordersChanges.map((change) =>
            apiClient.setServiceCoverageOrdersEnabled(change.sectionId, change.ordersEnabled),
          ),
        );
        if (results.some((r) => r.status === "fulfilled")) anyWriteSucceeded = true;
        const firstFailure = results.find(
          (r): r is PromiseRejectedResult => r.status === "rejected",
        );
        if (firstFailure) throw firstFailure.reason;
      }
      toast.success("تم حفظ التغييرات");
    } catch (error) {
      toast.error(apiErrorMessage(error, "تعذر حفظ التغييرات"));
    } finally {
      // Reconcile from the server whenever something actually persisted
      // (success, or a partial failure where e.g. the coverage PUT landed
      // but one orders PATCH didn't) — a stale `original` would otherwise
      // keep showing already-saved rows as dirty. Promise.allSettled means
      // the requests that DID land are never rolled back, so the server is
      // the only source of truth once anyWriteSucceeded is true.
      if (anyWriteSucceeded) {
        try {
          const rows = await apiClient.getServiceCoverage();
          setOriginal(rows);
          setDraft(cloneRows(rows));
        } catch {
          // Refetch failed too — leave the current draft/original as-is
          // rather than losing the admin's in-progress edits.
        }
      }
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div dir="rtl" className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-2">
            <MapPinned className="h-7 w-7" />
            تغطية المحافظات
          </h1>
          <p className="text-muted-foreground mt-1">
            اختار المحافظات اللي مونترا بتخدمها لكل نوع خدمة (تركيب، إصلاح، صيانة،
            تحديث) وللطلبات، وحدد سعر المعاينة لكل محافظة. المحافظة اللي متقفولة
            بتختفي تمامًا من واجهة العميل.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {isDirty && (
            <Button type="button" variant="outline" onClick={discard} disabled={saving}>
              <Undo2 className="h-4 w-4" />
              تراجع
            </Button>
          )}
          <Button type="button" onClick={save} disabled={!isDirty || saving}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            حفظ التغييرات
            {isDirty && !saving && (
              <span className="ms-1 rounded-full bg-background/20 px-1.5 text-xs">
                {dirtySectionIds.size}
              </span>
            )}
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="space-y-4 pt-6">
          <Input
            placeholder="البحث عن محافظة..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="max-w-sm"
          />
          <CoverageTable
            rows={filteredRows}
            defaultFees={defaultFees}
            dirtySectionIds={dirtySectionIds}
            onToggleType={onToggleType}
            onFeeChange={onFeeChange}
            onToggleOrders={onToggleOrders}
            onToggleColumn={onToggleColumn}
            onToggleOrdersColumn={onToggleOrdersColumn}
          />
        </CardContent>
      </Card>
    </div>
  );
}
