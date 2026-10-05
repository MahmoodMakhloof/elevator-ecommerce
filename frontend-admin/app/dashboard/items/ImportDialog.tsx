"use client";

import { arabicLabel } from "@/lib/i18n";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { FileSpreadsheet, Loader2, Upload } from "lucide-react";
import { toast } from "react-hot-toast";
import { apiClient } from "@/lib/api/client";
import { ImportReport } from "@/lib/types";

interface ImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called after a real import so the table can refetch. */
  onImported: () => void;
}

/**
 * Two-step catalog import: choosing a file runs a dry run and shows exactly
 * what would change, and only then can it be committed. The server runs the
 * same code path for both, so this preview is not an approximation.
 */
export function ImportDialog({ open, onOpenChange, onImported }: ImportDialogProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [report, setReport] = useState<ImportReport | null>(null);
  const [busy, setBusy] = useState(false);

  const reset = () => {
    setFile(null);
    setReport(null);
    setBusy(false);
    if (inputRef.current) inputRef.current.value = "";
  };

  const close = () => {
    reset();
    onOpenChange(false);
  };

  const preview = async (selected: File) => {
    setBusy(true);
    setFile(selected);
    try {
      setReport(await apiClient.importItems(selected, true));
    } catch (error: any) {
      setFile(null);
      toast.error(error?.response?.data?.message || "تعذر قراءة الملف");
    } finally {
      setBusy(false);
    }
  };

  const commit = async () => {
    if (!file) return;
    setBusy(true);
    try {
      const result = await apiClient.importItems(file, false);
      toast.success(
        `${result.created} تم إنشاؤها، ${result.updated} تم تحديثها` +
          (result.deleted ? `، ${result.deleted} تم حذفها` : "") +
          (result.errors ? `, ${result.errors} فشلت` : "")
      );
      onImported();
      close();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "تعذر الاستيراد");
      setBusy(false);
    }
  };

  // Nothing to apply if every row is an error — the button would only produce
  // the same failures again.
  const applicable =
    (report?.created ?? 0) + (report?.updated ?? 0) + (report?.deleted ?? 0);

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>استيراد المنتجات</DialogTitle>
          <DialogDescription>
            صدّر الكتالوج أولًا، ثم عدّله وارفعه هنا. كل شيت يُقرأ (ما عدا التي يبدأ اسمها بـ _)، ويمكنك حذف أو ترتيب الأعمدة كما تريد — العمود المحذوف يبقى كما هو. الصفوف التي تحتفظ بـ <strong>id</strong> تحدّث المنتج الموجود؛ والصفوف التي لا تحتوي على معرّف تنشئ منتجًا جديدًا. حذف صف من الملف لا يحذف المنتج — اكتب <strong>TRUE</strong> في عمود <strong>delete</strong>. لن تُحفظ البيانات حتى تؤكد.
          </DialogDescription>
        </DialogHeader>

        <input
          ref={inputRef}
          type="file"
          accept=".xlsx,.xls,.csv"
          className="hidden"
          onChange={(e) => {
            const selected = e.target.files?.[0];
            if (selected) preview(selected);
          }}
        />

        {!report ? (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={busy}
            className="flex w-full flex-col items-center gap-2 rounded-lg border-2 border-dashed p-10 text-muted-foreground hover:border-primary hover:text-foreground disabled:opacity-60"
          >
            {busy ? (
              <Loader2 className="h-8 w-8 animate-spin" />
            ) : (
              <FileSpreadsheet className="h-8 w-8" />
            )}
            <span className="font-medium">
              {busy ? "جارٍ فحص الملف..." : "اختر ملف جدول بيانات"}
            </span>
            <span className="text-xs">.xlsx — حتى 5000 صف</span>
          </button>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline">{report.total} صفوف</Badge>
              <Badge variant="secondary">{report.created} للإنشاء</Badge>
              <Badge variant="secondary">{report.updated} للتحديث</Badge>
              {report.deleted > 0 && (
                <Badge variant="outline" className="border-destructive text-destructive">
                  {report.deleted} للحذف
                </Badge>
              )}
              {report.errors > 0 && (
                <Badge variant="destructive">{report.errors} بها أخطاء</Badge>
              )}
              <span className="truncate text-xs text-muted-foreground">
                {file?.name}
              </span>
            </div>

            {report.warnings.length > 0 && (
              <ul className="space-y-1 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
                {report.warnings.map((warning) => (
                  <li key={warning}>{warning}</li>
                ))}
              </ul>
            )}

            <div className="max-h-80 overflow-auto rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[140px]">الشيت</TableHead>
                    <TableHead className="w-[70px]">الصف</TableHead>
                    <TableHead className="w-[90px]">الإجراء</TableHead>
                    <TableHead>المنتج</TableHead>
                    <TableHead>المشكلة</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {report.rows.map((row) => (
                    <TableRow key={`${row.sheet}:${row.row}`}>
                      <TableCell className="max-w-[140px] truncate text-muted-foreground">
                        {row.sheet}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {row.row}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            row.action === "error"
                              ? "destructive"
                              : row.action === "delete"
                                ? "outline"
                                : "secondary"
                          }
                          className={
                            row.action === "delete"
                              ? "border-destructive text-destructive"
                              : undefined
                          }
                        >
                          {arabicLabel(row.action)}
                        </Badge>
                      </TableCell>
                      <TableCell className="max-w-[220px] truncate">
                        {row.name || "—"}
                      </TableCell>
                      <TableCell className="text-sm text-destructive">
                        {row.error || ""}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            {report.errors > 0 && applicable > 0 && (
              <p className="text-sm text-muted-foreground">
                سيتم تخطي الصفوف التي بها أخطاء. باقي {applicable} سيتم تطبيقها.
              </p>
            )}
          </>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={close} disabled={busy}>
            إلغاء
          </Button>
          {report && (
            <>
              <Button variant="outline" onClick={reset} disabled={busy}>
                اختر ملفًا آخر
              </Button>
              <Button onClick={commit} disabled={busy || applicable === 0}>
                {busy ? (
                  <Loader2 className="me-2 h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="me-2 h-4 w-4" />
                )}
                استيراد {applicable} صف
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
