"use client";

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
        <span className="mr-1 text-sm font-medium">
          {targetingFilter
            ? `All ${selectedCount} matching selected`
            : `${selectedCount} selected`}
        </span>

        <Button
          variant="outline"
          size="sm"
          disabled={running}
          onClick={() => run("enable")}
        >
          <Eye className="mr-2 h-4 w-4" />
          Enable
        </Button>

        <Button
          variant="outline"
          size="sm"
          disabled={running}
          onClick={() => run("disable")}
        >
          <EyeOff className="mr-2 h-4 w-4" />
          Disable
        </Button>

        <Button
          variant="outline"
          size="sm"
          disabled={running}
          onClick={() => setRecategorizing(true)}
        >
          <FolderTree className="mr-2 h-4 w-4" />
          Change category
        </Button>

        <Button variant="outline" size="sm" disabled={running} onClick={onExport}>
          <Download className="mr-2 h-4 w-4" />
          Export selected
        </Button>

        <Button
          variant="destructive"
          size="sm"
          disabled={running}
          onClick={() => setConfirmingDelete(true)}
        >
          <Trash2 className="mr-2 h-4 w-4" />
          Delete
        </Button>

        {running && <Loader2 className="h-4 w-4 animate-spin" />}

        <Button variant="ghost" size="sm" className="ml-auto" onClick={onClear}>
          <X className="mr-2 h-4 w-4" />
          Clear
        </Button>
      </div>

      {/* Re-categorize */}
      <Dialog open={recategorizing} onOpenChange={setRecategorizing}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Move to a sub-category</DialogTitle>
            <DialogDescription>
              Moving {selectedCount} product{selectedCount === 1 ? "" : "s"}.
              Products can only live in a sub-category — that is what makes them
              browsable on the storefront.
            </DialogDescription>
          </DialogHeader>

          <Select value={targetCategoryId} onValueChange={setTargetCategoryId}>
            <SelectTrigger>
              <SelectValue placeholder="Choose a sub-category" />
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
              Cancel
            </Button>
            <Button
              disabled={!targetCategoryId || running}
              onClick={async () => {
                await run("recategorize", targetCategoryId);
                setRecategorizing(false);
                setTargetCategoryId("");
              }}
            >
              Move products
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <AlertDialog open={confirmingDelete} onOpenChange={setConfirmingDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete {selectedCount} product{selectedCount === 1 ? "" : "s"}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This cannot be undone. Products that appear in an order, a BOM, a
              supplier listing, or an item request will be kept and listed
              afterwards — deleting those would break existing records. Disable
              a product instead if you only want it off the storefront.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => run("delete")}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* What the server refused to touch, and why */}
      <Dialog open={skipped.length > 0} onOpenChange={() => setSkipped([])}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {skipped.length} product{skipped.length === 1 ? "" : "s"} skipped
            </DialogTitle>
            <DialogDescription>
              Everything else was updated. These were left untouched:
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-72 space-y-2 overflow-y-auto">
            {skipped.map((row) => (
              <div key={row.id} className="rounded border p-2 text-sm">
                <div className="font-medium">{row.name}</div>
                <div className="text-muted-foreground">{row.reason}</div>
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button onClick={() => setSkipped([])}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
