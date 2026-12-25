import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Loader2, Plus, Save, Trash2 } from "lucide-react";
import { useAuth } from "@/hooks/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { invoicePaymentTotal, PAYMENT_METHODS, type InvoicePayment, type InvoicePaymentHistoryEntry, type InvoicePaymentMethod, type InvoicePaymentReceipt } from "../../shared/invoicePayments";

type Props = {
  invoiceId: string;
  payments: InvoicePayment[];
  balanceDue: number;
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
const paymentHistoryChanges = (payment: InvoicePayment) => [
  `Amount: ${formatAmount(Number(payment.amount) || 0)}`,
  `Date: ${payment.date || "—"}`,
  `Method: ${methodName(payment)}`,
];
const latestPaymentHistoryEntry = (payment: InvoicePayment) => payment.history?.reduce(
  (latest, entry) => {
    const timestamp = Date.parse(entry.at);
    return Number.isNaN(timestamp) || (latest && timestamp <= Date.parse(latest.at)) ? latest : entry;
  },
  undefined as InvoicePaymentHistoryEntry | undefined,
);
const paymentCreatedEntry = (payment: InvoicePayment) => payment.history?.find((entry) => entry.action === "created") || latestPaymentHistoryEntry(payment);
const paymentRecordedTime = (payment: InvoicePayment) => {
  const createdEntry = paymentCreatedEntry(payment);
  if (!createdEntry) return "";
  const date = new Date(createdEntry.at);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", hourCycle: "h12" });
};
const paymentRecordedBy = (payment: InvoicePayment) => paymentCreatedEntry(payment)?.userName || "Unknown user";
const paymentHistoryTime = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
};
const paymentActivityTime = (payment: InvoicePayment) => {
  const latestEntry = latestPaymentHistoryEntry(payment);
  return (latestEntry ? Date.parse(latestEntry.at) : 0) || 0;
};
const paymentDateTime = (payment: InvoicePayment) => Date.parse(payment.date) || 0;

export function InvoicePaymentsEditor({ invoiceId, payments, balanceDue, legacyCredit = 0, onChange, onSavePayment }: Props) {
  const { user } = useAuth();
  const [savingPaymentId, setSavingPaymentId] = useState("");
  const [activePaymentId, setActivePaymentId] = useState("");
  const [paymentDraft, setPaymentDraft] = useState<InvoicePayment | null>(null);
  const [remarkDraft, setRemarkDraft] = useState("");
  const [savingRemark, setSavingRemark] = useState(false);
  const [pendingDeletionId, setPendingDeletionId] = useState("");
  const paymentDialogTitleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    setActivePaymentId("");
    setPaymentDraft(null);
    setPendingDeletionId("");
  }, [invoiceId]);

  const updatePaymentDraft = (changes: Partial<InvoicePayment>) => {
    setPaymentDraft((current) => current ? { ...current, ...changes } : current);
  };

  const viewPayment = (payment: InvoicePayment) => {
    setPaymentDraft(null);
    setRemarkDraft(payment.remarks || "");
    setActivePaymentId(payment.id);
  };

  const closePaymentDialog = () => {
    setPaymentDraft(null);
    setRemarkDraft("");
    setActivePaymentId("");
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
    setActivePaymentId(payment.id);
  };

  const savePayment = async (paymentId: string) => {
    const payment = paymentDraft?.id === paymentId ? paymentDraft : null;
    if (!payment) return;
    const historyEntry: InvoicePaymentHistoryEntry = {
      id: crypto.randomUUID(),
      action: "created",
      at: new Date().toISOString(),
      changes: paymentHistoryChanges(payment),
      userId: user?.id,
      userName: user?.name,
      userEmail: user?.email,
    };
    const savedPayment = { ...payment, history: [...(payment.history || []), historyEntry] };
    const nextPayments = [...payments, savedPayment];
    setSavingPaymentId(paymentId);
    try {
      if (await onSavePayment(nextPayments, "Payment entry saved")) {
        setPaymentDraft(null);
        setActivePaymentId("");
      }
    } finally {
      setSavingPaymentId("");
    }
  };

  const savePaymentRemark = async () => {
    if (!activePayment || !activePaymentIsSaved) return;
    const nextPayments = payments.map((payment) => payment.id === activePayment.id ? { ...payment, remarks: remarkDraft } : payment);
    setSavingRemark(true);
    try {
      await onSavePayment(nextPayments, "Internal remark saved");
    } finally {
      setSavingRemark(false);
    }
  };

  const removePayment = () => {
    onChange(payments.filter((payment) => payment.id !== pendingDeletionId));
    setPaymentDraft(null);
    setRemarkDraft("");
    setActivePaymentId("");
    setPendingDeletionId("");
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

  const activePayment = paymentDraft?.id === activePaymentId ? paymentDraft : payments.find((payment) => payment.id === activePaymentId) || null;
  const activePaymentHistory = activePayment?.history || [];
  const activePaymentIsSaved = Boolean(activePayment && !paymentDraft);
  const currentBalance = Math.round(balanceDue * 100) / 100;
  const projectedBalance = Math.round((balanceDue - (Number(paymentDraft?.amount) || 0)) * 100) / 100;

  return <>
    <style>{`
      .invoice-payment-list { container-type: inline-size; }
      .invoice-payment-card { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; }
      .invoice-payment-card > * { min-width: 0; }
      .invoice-payment-actions { display: flex; flex-wrap: wrap; gap: 8px; }
      @container (min-width: 560px) {
        .invoice-payment-card { grid-template-columns: minmax(110px, .65fr) minmax(0, 1.6fr) auto; align-items: center; }
        .invoice-payment-actions { justify-content: flex-end; }
      }
    `}</style>
    <section id="invoice-payments" className="no-print mt-5 scroll-mt-28 space-y-5 rounded-xl border border-slate-200 bg-slate-50/80 p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold tracking-tight text-slate-900">Payments &amp; refunds</h3>
          <p className="mt-1 max-w-xl text-sm leading-relaxed text-slate-600">Add a payment or refund with its amount, date, and method. Saved details stay fixed; internal remarks can be updated anytime.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="min-w-36 rounded-xl border border-emerald-100 bg-white px-4 py-2.5 text-right shadow-sm">
            <span className="block text-[11px] font-semibold uppercase tracking-wide text-emerald-700">Net paid</span>
            <span className="text-lg font-bold tabular-nums text-emerald-950">{formatAmount(invoicePaymentTotal(payments) + legacyCredit)}</span>
          </div>
          <div className="min-w-36 rounded-xl border border-blue-100 bg-white px-4 py-2.5 text-right shadow-sm" aria-live="polite">
            <span className="block text-[11px] font-semibold uppercase tracking-wide text-blue-700">{currentBalance < 0 ? "Credit balance" : "Remaining amount"}</span>
            <span className="text-lg font-bold tabular-nums text-blue-950">{formatAmount(Math.abs(currentBalance))}</span>
          </div>
        </div>
      </div>
      {legacyCredit > 0 && <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">Prior credit on file: ${legacyCredit.toFixed(2)} · included in the balance calculation.</p>}
      <div className="invoice-payment-list space-y-3">
        {[...payments].sort((left, right) => paymentDateTime(right) - paymentDateTime(left) || paymentActivityTime(right) - paymentActivityTime(left)).map((payment) => {
          const isRefund = Number(payment.amount) < 0;
          return <div key={payment.id} className="invoice-payment-card rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <div>
                <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${isRefund ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700"}`}>{isRefund ? "Refund" : "Payment"}</span>
                <p className={`mt-1 text-xl font-semibold tabular-nums ${isRefund ? "text-rose-700" : "text-slate-900"}`}>{formatAmount(Number(payment.amount) || 0)}</p>
              </div>
              <div className="space-y-1 text-sm">
                <p><span className="mr-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Date</span><span className="text-slate-700">{payment.date}</span></p>
                {paymentRecordedTime(payment) && <p><span className="mr-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Time</span><span className="text-slate-700">{paymentRecordedTime(payment)}</span></p>}
                <p><span className="mr-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Method</span><span className="text-slate-700">{methodName(payment)}</span></p>
                <p><span className="mr-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Recorded by</span><span className="text-slate-700">{paymentRecordedBy(payment)}</span></p>
                {payment.receipts.length > 0 && <p className="text-sm text-slate-600">{payment.receipts.length} receipt{payment.receipts.length === 1 ? "" : "s"}</p>}
                {payment.remarks?.trim() && <p className="whitespace-normal break-words text-sm text-slate-500">{payment.remarks.trim()}</p>}
              </div>
              <div className="invoice-payment-actions">
                <Button type="button" variant="outline" onClick={() => viewPayment(payment)} className="h-10 rounded-lg px-4">View</Button>
                <Button type="button" variant="outline" onClick={() => setPendingDeletionId(payment.id)} className="h-10 rounded-lg px-4 text-red-700 hover:bg-red-50">Delete</Button>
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
            <DialogTitle ref={paymentDialogTitleRef} tabIndex={-1} className="focus:outline-none">{activePaymentIsSaved ? "Payment details" : "Add payment or refund"}</DialogTitle>
            <DialogDescription>{activePaymentIsSaved ? "Payment details are fixed; you can update the internal remark." : "Enter a positive amount for a payment or a negative amount for a refund."}</DialogDescription>
          </DialogHeader>
          {!activePaymentIsSaved && <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3" aria-live="polite">
            <div className="flex items-center justify-between gap-3 text-sm text-slate-600"><span>Current balance</span><span className="font-semibold tabular-nums">{currentBalance < 0 ? `${formatAmount(Math.abs(currentBalance))} credit` : formatAmount(currentBalance)}</span></div>
            <div className="mt-2 flex items-center justify-between gap-3 border-t border-blue-200 pt-2 text-base font-bold text-blue-950"><span>{projectedBalance < 0 ? "Credit after this entry" : "Remaining after this payment"}</span><span className="tabular-nums">{formatAmount(Math.abs(projectedBalance))}</span></div>
          </div>}
          {activePaymentIsSaved ? <div className="grid gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
            <div><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Amount</p><p className={`mt-1 text-lg font-semibold ${Number(activePayment.amount) < 0 ? "text-rose-700" : "text-slate-900"}`}>{formatAmount(Number(activePayment.amount) || 0)}</p></div>
            <div><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Date and time</p><p className="mt-1 text-sm text-slate-800">{activePayment.date} {paymentRecordedTime(activePayment)}</p></div>
            <div><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Method</p><p className="mt-1 text-sm text-slate-800">{methodName(activePayment)}</p></div>
            <div><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Recorded by</p><p className="mt-1 text-sm text-slate-800">{paymentRecordedBy(activePayment)}</p></div>
            <div className="sm:col-span-2"><label htmlFor="payment-internal-remark" className="text-xs font-semibold uppercase tracking-wide text-slate-500">Internal remark</label><textarea id="payment-internal-remark" value={remarkDraft} onChange={(event) => setRemarkDraft(event.target.value)} rows={3} placeholder="Add an internal remark" className="mt-2 w-full resize-y rounded-lg border border-input bg-background px-3 py-2 text-sm text-slate-800 outline-none focus-visible:ring-2 focus-visible:ring-ring" /><div className="mt-2 flex justify-end"><Button type="button" variant="outline" onClick={() => void savePaymentRemark()} disabled={savingRemark || remarkDraft === (activePayment.remarks || "")} className="h-9 rounded-lg px-3">{savingRemark ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save remark</Button></div></div>
          </div> : <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium text-slate-700">Amount<Input className="mt-2 h-11 rounded-lg text-base" type="number" step="0.01" value={paymentDraft?.amount || ""} onChange={(event) => updatePaymentDraft({ amount: Number(event.target.value) || 0 })} placeholder="0.00" /></label>
            <label className="text-sm font-medium text-slate-700">Payment date<Input className="mt-2 h-11 rounded-lg text-sm" type="date" value={paymentDraft?.date || ""} onChange={(event) => updatePaymentDraft({ date: event.target.value })} /></label>
            <label className="text-sm font-medium text-slate-700 sm:col-span-2">Payment method<select className="mt-2 h-11 w-full rounded-lg border border-input bg-background px-3 text-sm" value={paymentDraft?.method || "Cash"} onChange={(event) => updatePaymentDraft({ method: event.target.value as InvoicePaymentMethod, otherMethod: "" })}>
              {PAYMENT_METHODS.map((method) => <option key={method} value={method}>{method}</option>)}
            </select></label>
            {paymentDraft?.method === "Other" && <label className="text-sm font-medium text-slate-700 sm:col-span-2">Specify payment method<Input className="mt-2 h-11 rounded-lg text-sm" value={paymentDraft.otherMethod} onChange={(event) => updatePaymentDraft({ otherMethod: event.target.value })} placeholder="Enter payment method" /></label>}
            <label className="text-sm font-medium text-slate-700 sm:col-span-2">Internal remark<textarea value={paymentDraft?.remarks || ""} onChange={(event) => updatePaymentDraft({ remarks: event.target.value })} rows={3} placeholder="Optional internal remark" className="mt-2 w-full resize-y rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" /></label>
          </div>}
          {activePaymentIsSaved && activePayment.receipts.length > 0 && <section className="rounded-xl border border-slate-200 p-4">
            <h3 className="mb-3 text-sm font-semibold text-slate-900">Receipts</h3>
            <div className="flex flex-wrap gap-2">{activePayment.receipts.map((receipt) => <button key={receipt.id} type="button" className="max-w-48 truncate rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 underline underline-offset-2" onClick={() => void openReceipt(receipt)}>{receipt.name}</button>)}</div>
          </section>}
          {activePaymentIsSaved && activePaymentHistory.length > 0 && <section className="rounded-xl border border-slate-200 p-4">
            <h3 className="mb-3 text-sm font-semibold text-slate-900">Entry history</h3>
            <ol className="space-y-2">{[...activePaymentHistory].sort((left, right) => new Date(right.at).getTime() - new Date(left.at).getTime()).map((entry) => <li key={entry.id} className="flex flex-wrap justify-between gap-2 text-xs text-slate-600"><span>{entry.action === "created" ? "Payment recorded" : "Previous edit"} by {entry.userName || "Unknown user"}</span><time>{paymentHistoryTime(entry.at)}</time></li>)}</ol>
          </section>}
          <DialogFooter className="sticky bottom-0 z-10 gap-2 border-t border-slate-200 bg-background/95 py-3 backdrop-blur sm:gap-2">
            {activePaymentIsSaved ? <>
              <Button type="button" variant="outline" className="sm:mr-auto text-red-700 hover:bg-red-50" onClick={() => setPendingDeletionId(activePayment.id)}>Delete entry</Button>
              <Button type="button" variant="outline" onClick={closePaymentDialog}>Close</Button>
            </> : <>
              <Button type="button" variant="outline" onClick={closePaymentDialog}>Cancel</Button>
              <Button type="button" onClick={() => void savePayment(activePayment.id)} disabled={Boolean(savingPaymentId) || !activePayment.amount || !activePayment.date || (activePayment.method === "Other" && !activePayment.otherMethod.trim())}>
                {savingPaymentId === activePayment.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Add payment or refund
              </Button>
            </>}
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
