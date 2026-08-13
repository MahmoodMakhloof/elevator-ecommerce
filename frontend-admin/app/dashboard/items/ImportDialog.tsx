"use client";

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
      toast.error(error?.response?.data?.message || "Could not read that file");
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
        `${result.created} created, ${result.updated} updated` +
          (result.errors ? `, ${result.errors} failed` : "")
      );
      onImported();
      close();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Import failed");
      setBusy(false);
    }
  };

  // Nothing to apply if every row is an error — the button would only produce
  // the same failures again.
  const applicable = (report?.created ?? 0) + (report?.updated ?? 0);

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Import products</DialogTitle>
          <DialogDescription>
            Export the catalog first, edit it, then upload it here. Rows keeping
            their <strong>id</strong> update that product; rows with a blank id
            create a new one. Nothing is written until you confirm.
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
              {busy ? "Checking the file..." : "Choose a spreadsheet"}
            </span>
            <span className="text-xs">.xlsx — up to 2,000 rows</span>
          </button>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline">{report.total} rows</Badge>
              <Badge variant="secondary">{report.created} to create</Badge>
              <Badge variant="secondary">{report.updated} to update</Badge>
              {report.errors > 0 && (
                <Badge variant="destructive">{report.errors} with errors</Badge>
              )}
              <span className="truncate text-xs text-muted-foreground">
                {file?.name}
              </span>
            </div>

            <div className="max-h-80 overflow-auto rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[70px]">Row</TableHead>
                    <TableHead className="w-[90px]">Action</TableHead>
                    <TableHead>Product</TableHead>
                    <TableHead>Problem</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {report.rows.map((row) => (
                    <TableRow key={row.row}>
                      <TableCell className="text-muted-foreground">
                        {row.row}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            row.action === "error" ? "destructive" : "secondary"
                          }
                        >
                          {row.action}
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
                Rows with errors are skipped. The other {applicable} will be
                applied.
              </p>
            )}
          </>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={close} disabled={busy}>
            Cancel
          </Button>
          {report && (
            <>
              <Button variant="outline" onClick={reset} disabled={busy}>
                Choose another file
              </Button>
              <Button onClick={commit} disabled={busy || applicable === 0}>
                {busy ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="mr-2 h-4 w-4" />
                )}
                Import {applicable} row{applicable === 1 ? "" : "s"}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
