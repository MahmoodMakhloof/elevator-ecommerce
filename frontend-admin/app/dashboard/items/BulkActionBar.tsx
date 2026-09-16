"use client";

import { arabicDeletionReason } from "@/lib/i18n";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Download, Eye, EyeOff, FolderTree, Loader2, Trash2, X } from "lucide-react";
import { BulkItemAction, BulkItemsResult, CategoryTreeNode } from "@/lib/types";

interface BulkActionBarProps {
  selectedCount: number;
  /** True when the operation should target the filter instead of the checked ids. */
  targetingFilter: boolean;
  tree: CategoryTreeNode[];
  running: boolean;
  onRun: (action: BulkItemAction, categoryId?: string) => Promise<BulkItemsResult | null>;
  onExport: () => void;
  onClear: () => void;
}

export function BulkActionBar({
  selectedCount,
  targetingFilter,
  tree,
  running,
  onRun,
  onExport,
  onClear,
}: BulkActionBarProps) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [recategorizing, setRecategorizing] = useState(false);
  const [targetCategoryId, setTargetCategoryId] = useState("");
  const [skipped, setSkipped] = useState<BulkItemsResult["skipped"]>([]);

  if (selectedCount === 0) return null;

  /** Runs an action and surfaces anything the server refused to touch. */
  const run = async (action: BulkItemAction, categoryId?: string) => {
    const result = await onRun(action, categoryId);
    if (result?.skipped?.length) {
      setSkipped(result.skipped);
    }
  };

  // Only sub-categories are valid targets — the API rejects a main category.
  const subCategories = tree.flatMap((main) =>
    (main.children ?? []).map((sub) => ({ ...sub, mainName: main.name }))
  );

  return (
    <>
      {/* Fixed, not sticky. As the last child of the scrolling content the bar
          has no sticky range, so `sticky bottom-4` left it parked at the end of
          a 3,600px page — invisible exactly when you select rows at the top.
          Fixed keeps it in reach at any scroll position. */}
      <div className="fixed bottom-6 left-1/2 z-30 flex w-auto max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-wrap items-center gap-2 rounded-lg border bg-card p-3 shadow-lg">
        <span className="me-1 text-sm font-medium">
          {targetingFilter
            ? `تم تحديد جميع المنتجات المطابقة (${selectedCount})`
            : `${selectedCount} محدد`}
        </span>

        <Button
          variant="outline"
          size="sm"
          disabled={running}
          onClick={() => run("enable")}
        >
          <Eye className="me-2 h-4 w-4" />
          تفعيل
        </Button>

        <Button
          variant="outline"
          size="sm"
          disabled={running}
          onClick={() => run("disable")}
        >
          <EyeOff className="me-2 h-4 w-4" />
          إلغاء التفعيل
        </Button>

        <Button
          variant="outline"
          size="sm"
          disabled={running}
          onClick={() => setRecategorizing(true)}
        >
          <FolderTree className="me-2 h-4 w-4" />
          تغيير التصنيف
        </Button>

        <Button variant="outline" size="sm" disabled={running} onClick={onExport}>
          <Download className="me-2 h-4 w-4" />
          تصدير المحدد
        </Button>

        <Button
          variant="destructive"
          size="sm"
          disabled={running}
          onClick={() => setConfirmingDelete(true)}
        >
          <Trash2 className="me-2 h-4 w-4" />
          حذف
        </Button>

        {running && <Loader2 className="h-4 w-4 animate-spin" />}

        <Button variant="ghost" size="sm" className="ms-auto" onClick={onClear}>
          <X className="me-2 h-4 w-4" />
          مسح
        </Button>
      </div>

      {/* Re-categorize */}
      <Dialog open={recategorizing} onOpenChange={setRecategorizing}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>نقل إلى تصنيف فرعي</DialogTitle>
            <DialogDescription>
              نقل {selectedCount} منتج. تُضاف المنتجات إلى التصنيفات الفرعية ليتمكن العملاء من تصفحها.
            </DialogDescription>
          </DialogHeader>

          <Select value={targetCategoryId} onValueChange={setTargetCategoryId}>
            <SelectTrigger>
              <SelectValue placeholder="اختر تصنيفًا فرعيًا" />
            </SelectTrigger>
            <SelectContent>
              {subCategories.map((sub) => (
                <SelectItem key={sub.id} value={sub.id}>
                  {sub.mainName} › {sub.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <DialogFooter>
            <Button variant="outline" onClick={() => setRecategorizing(false)}>
              إلغاء
            </Button>
            <Button
              disabled={!targetCategoryId || running}
              onClick={async () => {
                await run("recategorize", targetCategoryId);
                setRecategorizing(false);
                setTargetCategoryId("");
              }}
            >
              نقل المنتجات
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <AlertDialog open={confirmingDelete} onOpenChange={setConfirmingDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              حذف {selectedCount} منتج?
            </AlertDialogTitle>
            <AlertDialogDescription>
              لا يمكن التراجع عن هذا الإجراء. ستُحفظ المنتجات المرتبطة بطلبات أو قوائم مواد أو عروض موردين أو طلبات أصناف لحماية السجلات الحالية. يمكنك إلغاء تفعيل المنتج لإخفائه من المتجر.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>إلغاء</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => run("delete")}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              حذف
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* What the server refused to touch, and why */}
      <Dialog open={skipped.length > 0} onOpenChange={() => setSkipped([])}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {skipped.length} منتج تم تخطيها
            </DialogTitle>
            <DialogDescription>
              تم تحديث باقي المنتجات. لم يتم تعديل المنتجات التالية:
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-72 space-y-2 overflow-y-auto">
            {skipped.map((row) => (
              <div key={row.id} className="rounded border p-2 text-sm">
                <div className="font-medium">{row.name}</div>
                <div className="text-muted-foreground">{arabicDeletionReason(row.reason)}</div>
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button onClick={() => setSkipped([])}>إغلاق</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
