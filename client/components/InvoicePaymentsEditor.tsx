import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Download, FilePlus2, Loader2, Plus, Save, Trash2 } from "lucide-react";
import { useAuth } from "@/hooks/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { invoicePaymentTotal, PAYMENT_METHODS, type InvoicePayment, type InvoicePaymentHistoryEntry, type InvoicePaymentMethod, type InvoicePaymentReceipt } from "../../shared/invoicePayments";

type Props = {
  invoiceId: string;
  payments: InvoicePayment[];
  legacyCredit?: number;
  onChange: (payments: InvoicePayment[]) => void;
  onSavePayment: (payments: InvoicePayment[], successMessage: string) => Promise<boolean>;
};

const localDate = () => {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
};

const formatAmount = (amount: number) => `${amount < 0 ? "-" : ""}$${Math.abs(amount).toFixed(2)}`;
const methodName = (payment: InvoicePayment) => payment.method === "Other" ? payment.otherMethod.trim() || "Other" : payment.method;
const paymentHistoryChanges = (previous: InvoicePayment | undefined, current: InvoicePayment) => {
  const fields: Array<[string, string]> = [
    ["Amount", formatAmount(Number(current.amount) || 0)],
    ["Date", current.date || "—"],
    ["Method", methodName(current)],
    ["Receipts", current.receipts.map((receipt) => `${receipt.id}:${receipt.name}:${receipt.size}`).join(", ") || "None"],
  ];
  if (!previous) return fields.map(([label, value]) => `${label}: ${value}`);
  const previousValues = new Map([
    ["Amount", formatAmount(Number(previous.amount) || 0)],
    ["Date", previous.date || "—"],
    ["Method", methodName(previous)],
    ["Receipts", previous.receipts.map((receipt) => `${receipt.id}:${receipt.name}:${receipt.size}`).join(", ") || "None"],
  ]);
  return fields.flatMap(([label, value]) => {
    const oldValue = previousValues.get(label);
    return oldValue === value ? [] : [`${label}: ${oldValue} → ${value}`];
  });
};
const paymentHistoryTime = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
};
const latestPaymentHistoryEntry = (payment: InvoicePayment) => payment.history?.reduce(
  (latest, entry) => {
    const timestamp = Date.parse(entry.at);
    return Number.isNaN(timestamp) || (latest && timestamp <= Date.parse(latest.at)) ? latest : entry;
  },
  undefined as InvoicePaymentHistoryEntry | undefined,
);
const paymentRecordedTime = (payment: InvoicePayment) => {
  const latestEntry = latestPaymentHistoryEntry(payment);
  if (!latestEntry) return "";
  const date = new Date(latestEntry.at);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", hourCycle: "h12" });
};
const paymentActivityTime = (payment: InvoicePayment) => {
  const latestEntry = latestPaymentHistoryEntry(payment);
  return (latestEntry ? Date.parse(latestEntry.at) : 0) || 0;
};
const paymentDateTime = (payment: InvoicePayment) => Date.parse(payment.date) || 0;

const receiptType = (file: File) => {
  const extension = file.name.split(".").pop()?.toLowerCase();
  if (file.type === "image/jpeg" || extension === "jpg" || extension === "jpeg") return "image/jpeg";
  if (file.type === "image/png" || extension === "png") return "image/png";
  if (file.type === "application/pdf" || extension === "pdf") return "application/pdf";
  return "";
};

const fileToDataUrl = (file: File) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result || ""));
  reader.onerror = () => reject(new Error(`Could not read ${file.name}`));
  reader.readAsDataURL(file);
});

export function InvoicePaymentsEditor({ invoiceId, payments, legacyCredit = 0, onChange, onSavePayment }: Props) {
  const { user } = useAuth();
  const [uploading, setUploading] = useState(false);
  const [savingPaymentId, setSavingPaymentId] = useState("");
  const [activePaymentId, setActivePaymentId] = useState("");
  const [paymentDraft, setPaymentDraft] = useState<InvoicePayment | null>(null);
  const [editReason, setEditReason] = useState("");
  const savedPayments = useRef(new Map(payments.map((payment) => [payment.id, payment])));
  const [editedPaymentIds, setEditedPaymentIds] = useState(() => new Set<string>());
  const [pendingDeletionId, setPendingDeletionId] = useState("");
  const paymentDialogTitleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    setEditedPaymentIds(new Set());
    setActivePaymentId("");
    setPaymentDraft(null);
    setEditReason("");
    savedPayments.current = new Map(payments.map((payment) => [payment.id, payment]));
  }, [invoiceId]);

  const updatePayment = (id: string, changes: Partial<InvoicePayment>) => {
    setEditedPaymentIds((current) => new Set([...current, id]));
    setPaymentDraft((current) => current?.id === id ? { ...current, ...changes } : current);
  };

  const editPayment = (payment: InvoicePayment) => {
    setPaymentDraft(payment);
    setEditReason("");
    setActivePaymentId(payment.id);
  };

  const closePaymentDialog = () => {
    if (activePaymentId) setEditedPaymentIds((current) => new Set([...current].filter((id) => id !== activePaymentId)));
    setPaymentDraft(null);
    setEditReason("");
    setActivePaymentId("");
  };

  const undoPaymentChanges = (paymentId: string) => {
    const savedPayment = savedPayments.current.get(paymentId);
    if (!savedPayment) return;
    setPaymentDraft(savedPayment);
    setEditReason("");
    setEditedPaymentIds((current) => new Set([...current].filter((id) => id !== paymentId)));
  };

  const addPayment = () => {
    const payment: InvoicePayment = {
      id: crypto.randomUUID(),
      amount: 0,
      date: localDate(),
      method: "Cash",
      otherMethod: "",
      remarks: "",
      receipts: [],
    };
    setPaymentDraft(payment);
    setEditReason("");
    setEditedPaymentIds((current) => new Set([...current, payment.id]));
    setActivePaymentId(payment.id);
  };

  const savePayment = async (paymentId: string) => {
    const payment = paymentDraft?.id === paymentId ? paymentDraft : null;
    if (!payment) return;
    const previousPayment = savedPayments.current.get(paymentId);
    const changes = paymentHistoryChanges(previousPayment, payment);
    const reason = editReason.trim();
    const hasChanges = changes.length > 0;
    const historyEntry: InvoicePaymentHistoryEntry | null = hasChanges ? {
      id: crypto.randomUUID(),
      action: previousPayment ? "updated" : "created",
      at: new Date().toISOString(),
      changes,
      userId: user?.id,
      userName: user?.name,
      userEmail: user?.email,
      ...(reason ? { reason } : {}),
    } : null;
    const savedPayment = { ...payment, history: historyEntry ? [...(payment.history || []), historyEntry] : payment.history || [] };
    const nextPayments = previousPayment
      ? payments.map((entry) => entry.id === paymentId ? savedPayment : entry)
      : [...payments, savedPayment];
    setSavingPaymentId(paymentId);
    try {
      if (await onSavePayment(nextPayments, previousPayment ? "Payment entry updated" : "Payment entry saved")) {
        savedPayments.current = new Map(nextPayments.map((entry) => [entry.id, entry]));
        setEditedPaymentIds((current) => new Set([...current].filter((id) => id !== paymentId)));
        setPaymentDraft(null);
        setEditReason("");
        setActivePaymentId("");
      }
    } finally {
      setSavingPaymentId("");
    }
  };

  const removePayment = () => {
    setEditedPaymentIds((current) => new Set([...current].filter((id) => id !== pendingDeletionId)));
    onChange(payments.filter((payment) => payment.id !== pendingDeletionId));
    savedPayments.current.delete(pendingDeletionId);
    setPaymentDraft(null);
    setActivePaymentId("");
    setPendingDeletionId("");
  };

  const addReceipts = async (files: FileList | null, currentReceipts: InvoicePaymentReceipt[], setReceipts: (receipts: InvoicePaymentReceipt[]) => void) => {
    if (!files?.length) return;
    setUploading(true);
    try {
      const receiptEntries = paymentDraft && !payments.some((entry) => entry.id === paymentDraft.id) ? [...payments, paymentDraft] : payments;
      let sizeTotal = receiptEntries.reduce((sum, entry) => sum + entry.receipts.reduce((receiptSum, receipt) => receiptSum + receipt.size, 0), 0);
      const receipts = [...currentReceipts];
      for (const file of Array.from(files)) {
        const type = receiptType(file);
        if (!type) {
          toast.error(`${file.name}: choose a JPG, PNG, or PDF receipt`);
          continue;
        }
        if (file.size > 5 * 1024 * 1024 || sizeTotal + file.size > 12 * 1024 * 1024) {
          toast.error(`${file.name}: receipt limit is 5 MB per file and 12 MB per invoice`);
          continue;
        }
        receipts.push({ id: crypto.randomUUID(), name: file.name, type, size: file.size, dataUrl: await fileToDataUrl(file) });
        sizeTotal += file.size;
      }
      setReceipts(receipts);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not read receipt");
    } finally {
      setUploading(false);
    }
  };

  const openReceipt = async (receipt: InvoicePaymentReceipt) => {
    if (receipt.dataUrl) {
      window.open(receipt.dataUrl, "_blank", "noopener,noreferrer");
      return;
    }
    try {
      const token = localStorage.getItem("sessionToken");
      const response = await fetch(`/api/invoices/${encodeURIComponent(invoiceId)}/payments/${encodeURIComponent(receipt.id)}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!response.ok) throw new Error("Could not download receipt");
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = receipt.name;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not download receipt");
    }
  };

  const activePayment = paymentDraft?.id === activePaymentId ? paymentDraft : null;
  const activePaymentHistory = activePayment?.history || [];
  const savedActivePayment = activePayment ? savedPayments.current.get(activePayment.id) : undefined;
  const activePaymentIsSaved = Boolean(savedActivePayment);
  const activePaymentHasUnsavedChanges = Boolean(activePayment && (!savedActivePayment || paymentHistoryChanges(savedActivePayment, activePayment).length > 0 || (savedActivePayment.remarks || "") !== (activePayment.remarks || "")));

  return <>
    <section id="invoice-payments" className="no-print mt-5 scroll-mt-28 space-y-5 rounded-xl border border-slate-200 bg-slate-50/80 p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold tracking-tight text-slate-900">Payments &amp; refunds</h3>
          <p className="mt-1 max-w-xl text-sm leading-relaxed text-slate-600">Enter positive amounts for payments and negative amounts for refunds. Remarks are kept internal.</p>
        </div>
        <div className="min-w-36 rounded-xl border border-emerald-100 bg-white px-4 py-2.5 text-right shadow-sm">
          <span className="block text-[11px] font-semibold uppercase tracking-wide text-emerald-700">Net paid</span>
          <span className="text-lg font-bold tabular-nums text-emerald-950">{formatAmount(invoicePaymentTotal(payments) + legacyCredit)}</span>
        </div>
      </div>
      {legacyCredit > 0 && <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">Prior credit on file: ${legacyCredit.toFixed(2)} · included in the balance calculation.</p>}
      <div className="space-y-3">
        {[...payments].sort((left, right) => paymentDateTime(right) - paymentDateTime(left) || paymentActivityTime(right) - paymentActivityTime(left)).map((payment) => {
          const hasUnsavedChanges = editedPaymentIds.has(payment.id);
          const isRefund = Number(payment.amount) < 0;
          return <div key={payment.id} className={`rounded-xl border p-4 shadow-sm sm:p-5 ${hasUnsavedChanges ? "border-amber-300 bg-amber-50/50" : "border-slate-200 bg-white"}`}>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[minmax(150px,0.8fr)_minmax(150px,0.8fr)_minmax(180px,1fr)_auto] lg:items-center">
              <div>
                <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${isRefund ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700"}`}>{isRefund ? "Refund" : "Payment"}</span>
                <p className={`mt-1 text-xl font-semibold tabular-nums ${isRefund ? "text-rose-700" : "text-slate-900"}`}>{formatAmount(Number(payment.amount) || 0)}</p>
              </div>
              <div className="space-y-1 text-sm">
                <p><span className="mr-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Date</span><span className="text-slate-700">{payment.date}</span></p>
                {paymentRecordedTime(payment) && <p><span className="mr-2 text-xs font-semibold uppercase tracking-wide text-slate-400">{latestPaymentHistoryEntry(payment)?.action === "updated" ? "Updated" : "Time"}</span><span className="text-slate-700">{paymentRecordedTime(payment)}</span></p>}
                <p><span className="mr-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Method</span><span className="text-slate-700">{methodName(payment)}</span></p>
              </div>
              <div className="space-y-1 text-sm text-slate-600">
                {payment.receipts.length > 0 && <p>{payment.receipts.length} receipt{payment.receipts.length === 1 ? "" : "s"}</p>}
                {payment.remarks?.trim() && <p className="max-w-full truncate text-slate-500">{payment.remarks.trim()}</p>}
                {hasUnsavedChanges && <span className="inline-flex rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-900">Unsaved changes</span>}
              </div>
              <Button type="button" variant="outline" onClick={() => editPayment(payment)} className="h-10 rounded-lg px-4">
                {hasUnsavedChanges ? "Review changes" : "Edit payment"}
              </Button>
            </div>
          </div>;
        })}
      </div>
      <Button type="button" variant="outline" onClick={addPayment} className="h-11 rounded-lg border-dashed px-4 text-sm font-semibold text-slate-700 hover:border-slate-400 hover:bg-white"><Plus className="h-4 w-4" /> Add payment or refund</Button>
    </section>
    <Dialog open={Boolean(activePayment)} onOpenChange={(open) => { if (!open) closePaymentDialog(); }}>
      <DialogContent className="w-[calc(100vw_-_2rem)] max-h-[90vh] max-w-2xl p-4 sm:p-6" onOpenAutoFocus={(event) => { event.preventDefault(); paymentDialogTitleRef.current?.focus(); }}>
        {activePayment && <>
          <DialogHeader className="pr-10">
            <DialogTitle ref={paymentDialogTitleRef} tabIndex={-1} className="focus:outline-none">{activePaymentIsSaved ? "Edit payment or refund" : "Add payment or refund"}</DialogTitle>
            <DialogDescription>Positive amounts are payments. Enter a negative amount for a refund.</DialogDescription>
          </DialogHeader>
          {activePaymentHasUnsavedChanges && <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 pr-12 text-sm text-amber-950 shadow-sm">
            <p>{activePaymentIsSaved ? "Unsaved changes. They have not been saved yet." : "New payment draft. It has not been saved yet."}</p>
            {activePaymentIsSaved && <Button type="button" variant="outline" className="h-8 border-amber-400 bg-white px-3 text-xs text-amber-950 hover:bg-amber-100" onClick={() => undoPaymentChanges(activePayment.id)}>Undo changes</Button>}
          </div>}
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium text-slate-700">Amount<Input className="mt-2 h-11 rounded-lg text-base" type="number" step="0.01" value={activePayment.amount || ""} onChange={(event) => updatePayment(activePayment.id, { amount: Number(event.target.value) || 0 })} placeholder="0.00" /></label>
            <label className="text-sm font-medium text-slate-700">Payment date<Input className="mt-2 h-11 rounded-lg text-sm" type="date" value={activePayment.date} onChange={(event) => updatePayment(activePayment.id, { date: event.target.value })} /></label>
            <label className="text-sm font-medium text-slate-700 sm:col-span-2">Payment method<select className="mt-2 h-11 w-full rounded-lg border border-input bg-background px-3 text-sm" value={activePayment.method} onChange={(event) => updatePayment(activePayment.id, { method: event.target.value as InvoicePaymentMethod, otherMethod: "" })}>
              {PAYMENT_METHODS.map((method) => <option key={method} value={method}>{method}</option>)}
            </select></label>
            {activePayment.method === "Other" && <label className="text-sm font-medium text-slate-700 sm:col-span-2">Specify payment method<Input className="mt-2 h-11 rounded-lg text-sm" value={activePayment.otherMethod} onChange={(event) => updatePayment(activePayment.id, { otherMethod: event.target.value })} placeholder="Enter payment method" /></label>}
            <label className="text-sm font-medium text-slate-700 sm:col-span-2">Internal remarks<textarea className="mt-2 min-h-24 w-full rounded-lg border border-input bg-background px-3 py-3 text-sm font-normal" maxLength={1000} value={activePayment.remarks || ""} onChange={(event) => updatePayment(activePayment.id, { remarks: event.target.value })} placeholder="Optional internal note" /></label>
            {activePaymentIsSaved && <label className="text-sm font-medium text-slate-700 sm:col-span-2">Reason for this change <span className="font-normal text-slate-500">(optional)</span><textarea className="mt-2 min-h-20 w-full rounded-lg border border-input bg-background px-3 py-3 text-sm font-normal" maxLength={500} value={editReason} onChange={(event) => setEditReason(event.target.value)} placeholder="Why is this payment being changed?" /></label>}
          </div>
          <section className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Receipt attachments</h3>
                <p className="mt-1 text-xs text-slate-500">JPG, PNG, or PDF · up to 5 MB per file</p>
              </div>
              <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-100">
                <FilePlus2 className="h-4 w-4" /> {uploading ? "Adding…" : "Attach files"}
                <input className="sr-only" type="file" accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf" multiple disabled={uploading} onChange={(event) => { void addReceipts(event.currentTarget.files, activePayment.receipts, (receipts) => updatePayment(activePayment.id, { receipts })); event.currentTarget.value = ""; }} />
              </label>
            </div>
            {activePayment.receipts.length ? <div className="flex flex-wrap gap-2">
              {activePayment.receipts.map((receipt) => <span key={receipt.id} className="inline-flex max-w-full items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700">
                <button type="button" className="max-w-48 truncate font-medium underline underline-offset-2" onClick={() => void openReceipt(receipt)}>{receipt.name}</button>
                <button type="button" aria-label={`Remove receipt ${receipt.name}`} className="text-slate-500 hover:text-red-600" onClick={() => updatePayment(activePayment.id, { receipts: activePayment.receipts.filter((entry) => entry.id !== receipt.id) })}><Trash2 className="h-4 w-4" /></button>
                {!receipt.dataUrl && <Download className="h-4 w-4 text-slate-400" />}
              </span>)}
            </div> : <p className="rounded-lg border border-dashed border-slate-300 bg-white px-3 py-4 text-center text-sm text-slate-500">No receipts attached</p>}
          </section>
          <section className="rounded-xl border border-slate-200 p-4">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Payment history</h3>
                <p className="mt-1 text-xs text-slate-500">Creation and saved edits are recorded with local time.</p>
              </div>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">{activePaymentHistory.length} {activePaymentHistory.length === 1 ? "event" : "events"}</span>
            </div>
            {activePaymentHistory.length ? <ol className="space-y-3 border-l-2 border-slate-200 pl-4">
              {[...activePaymentHistory].sort((left, right) => new Date(right.at).getTime() - new Date(left.at).getTime()).map((entry) => <li key={entry.id} className="relative">
                <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-sky-500 ring-4 ring-white" />
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <span className="text-sm font-semibold text-slate-800">{entry.action === "created" ? "Payment recorded" : "Payment updated"}</span>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="text-xs text-slate-500">{entry.userName || "Unknown user"}</span>
                    <time className="text-xs text-slate-500">{paymentHistoryTime(entry.at)}</time>
                  </div>
                </div>
                {(entry.changes.some((change) => !change.startsWith("Internal remarks:")) || entry.reason) && <ul className="mt-1 space-y-0.5 text-xs leading-relaxed text-slate-600">{entry.changes.filter((change) => !change.startsWith("Internal remarks:")).map((change, index) => <li key={`${entry.id}-${index}`}>{change}</li>)}{entry.reason && <li>Reason: {entry.reason}</li>}</ul>}
              </li>)}
            </ol> : <p className="rounded-lg bg-slate-50 px-3 py-3 text-sm text-slate-500">History will appear after this entry is saved.</p>}
          </section>
          <DialogFooter className="sticky bottom-0 z-10 gap-2 border-t border-slate-200 bg-background/95 py-3 backdrop-blur sm:gap-2">
            {activePaymentIsSaved && <Button type="button" variant="outline" className="sm:mr-auto" onClick={() => setPendingDeletionId(activePayment.id)} disabled={Boolean(savingPaymentId)}>Delete entry</Button>}
            <Button type="button" variant="outline" onClick={closePaymentDialog} disabled={Boolean(savingPaymentId)}>{activePaymentHasUnsavedChanges ? "Go back & discard" : "Go back"}</Button>
            <Button type="button" onClick={() => void savePayment(activePayment.id)} disabled={uploading || Boolean(savingPaymentId) || !activePayment.amount || !activePayment.date || (activePayment.method === "Other" && !activePayment.otherMethod.trim())}>
              {savingPaymentId === activePayment.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} {activePaymentIsSaved ? "Save changes" : "Save payment"}
            </Button>
          </DialogFooter>
        </>}
      </DialogContent>
    </Dialog>
    <AlertDialog open={Boolean(pendingDeletionId)} onOpenChange={(open) => { if (!open) setPendingDeletionId(""); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this payment entry?</AlertDialogTitle>
          <AlertDialogDescription>This removes the payment or refund and its receipt attachments from the invoice after you save.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep it</AlertDialogCancel>
          <AlertDialogAction onClick={(event) => { event.preventDefault(); removePayment(); }} className="bg-red-600 text-white hover:bg-red-700">Delete</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </>;
}
