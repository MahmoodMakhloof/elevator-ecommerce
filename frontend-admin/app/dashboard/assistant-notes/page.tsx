"use client";

/**
 * «ما تعلّمه المساعد»: what «مساعد مونترا» proposes to remember from its
 * conversations (only approved facts reach its prompt) and what customers
 * searched for without finding it in the catalogue.
 */
import { useState } from "react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { PageHeader, Section, LoadingState, ErrorState, EmptyState, DateText, ResponsiveTable, StatusBadge, FilterTabs, Pagination } from "@/components/admin";
import { useAsync } from "@/lib/use-async";
import { assistantNotesApi, STATUS_AR, type AssistantNote, type NoteStatus } from "@/lib/assistant-notes";

export default function AssistantNotesPage() {
  const [tab, setTab] = useState<"facts" | "missed">("facts");
  return (
    <div className="space-y-6">
      <PageHeader
        title="ما تعلّمه المساعد"
        description="معلومات اقترحها مساعد مونترا من محادثاته: المعتمدة بس هي اللي بتدخل في معلوماته. وتحتها اللي العملاء دوّروا عليه ومالقوهوش في الكتالوج."
      />
      <FilterTabs
        value={tab}
        onChange={setTab}
        options={[
          { value: "facts", label: "المعلومات" },
          { value: "missed", label: "بحث بدون نتيجة" },
        ]}
      />
      {tab === "facts" ? <Facts /> : <Missed />}
    </div>
  );
}

function Facts() {
  const [status, setStatus] = useState<NoteStatus>("PENDING");
  const [page, setPage] = useState(1);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const list = useAsync(() => assistantNotesApi.list({ kind: "FACT", status, page, limit: 30 }), [status, page]);

  const act = async (n: AssistantNote, next: NoteStatus) => {
    setBusy(n.id);
    try {
      await assistantNotesApi.update(n.id, { status: next });
      toast.success(next === "APPROVED" ? "اتعتمدت، والمساعد هيستخدمها خلال دقايق" : "اتحدّثت");
      list.reload();
    } catch {
      toast.error("تعذّر الحفظ، حاول تاني");
    } finally {
      setBusy(null);
    }
  };

  const add = async () => {
    if (draft.trim().length < 3) return;
    setBusy("new");
    try {
      await assistantNotesApi.create(draft.trim());
      setDraft("");
      toast.success("اتضافت كمعلومة معتمدة");
      if (status === "APPROVED") list.reload();
      else setStatus("APPROVED");
    } catch {
      toast.error("تعذّر الحفظ، حاول تاني");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      <Section title="علّم المساعد معلومة">
        <div className="flex flex-col gap-2">
          <Textarea value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={400} rows={2} placeholder="مثال: العملاء بيقولوا «كالون» على قفل باب الدور." />
          <Button className="self-start" disabled={busy === "new" || draft.trim().length < 3} onClick={add}>
            إضافة كمعلومة معتمدة
          </Button>
        </div>
      </Section>
      <FilterTabs
        value={status}
        onChange={(v) => { setStatus(v); setPage(1); }}
        options={(["PENDING", "APPROVED", "REJECTED"] as NoteStatus[]).map((s) => ({ value: s, label: STATUS_AR[s] }))}
      />
      {list.loading ? <LoadingState /> : list.error ? <ErrorState error={list.error} /> : (
        <Section title={`${STATUS_AR[status]} (${list.data!.total})`}>
          <ResponsiveTable
            data={list.data!.items}
            getRowKey={(r) => r.id}
            empty={<EmptyState title="مفيش حاجة هنا" description="المساعد بيقترح معلومات وهو بيتكلم مع العملاء." />}
            columns={[
              { key: "text", header: "المعلومة", mobile: "title", cell: (r) => r.text },
              { key: "hits", header: "مرات", cell: (r) => r.hits },
              { key: "at", header: "آخر مرة", mobile: "subtitle", cell: (r) => <DateText value={r.updatedAt} /> },
              {
                key: "act",
                header: "",
                cell: (r) => (
                  <div className="flex flex-wrap gap-2">
                    {r.status !== "APPROVED" ? (
                      <Button size="sm" disabled={busy === r.id} onClick={() => act(r, "APPROVED")}>اعتماد</Button>
                    ) : null}
                    {r.status !== "REJECTED" ? (
                      <Button size="sm" variant="outline" disabled={busy === r.id} onClick={() => act(r, "REJECTED")}>رفض</Button>
                    ) : null}
                  </div>
                ),
              },
            ]}
          />
          <Pagination page={list.data!.page} total={list.data!.total} pageSize={list.data!.limit} onPageChange={setPage} />
        </Section>
      )}
    </div>
  );
}

function Missed() {
  const [page, setPage] = useState(1);
  const list = useAsync(() => assistantNotesApi.list({ kind: "MISSED_SEARCH", page, limit: 50 }), [page]);
  if (list.loading) return <LoadingState />;
  if (list.error) return <ErrorState error={list.error} />;
  const data = list.data!;
  return (
    <Section title={`بحث بدون نتيجة (${data.total})`}>
      <ResponsiveTable
        data={data.items}
        getRowKey={(r) => r.id}
        empty={<EmptyState title="كل اللي اتدوّر عليه لقيناه" description="أي بحث من المساعد مايلاقيش قطعة بيظهر هنا بعدد مراته." />}
        columns={[
          { key: "text", header: "اللي العميل دوّر عليه", mobile: "title", cell: (r) => r.text },
          { key: "hits", header: "عدد المرات", mobile: "badge", cell: (r) => <StatusBadge status="INFO" tone="info" label={String(r.hits)} /> },
          { key: "at", header: "آخر مرة", mobile: "subtitle", cell: (r) => <DateText value={r.updatedAt} /> },
        ]}
      />
      <Pagination page={data.page} total={data.total} pageSize={data.limit} onPageChange={setPage} />
    </Section>
  );
}
