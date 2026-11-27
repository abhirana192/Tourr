import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Download, FilePlus2, Loader2, Plus, RotateCcw, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { invoicePaymentNet, invoicePaymentRefundTotal, invoicePaymentTotal, invoiceRefundTotal, PAYMENT_METHODS, type InvoicePayment, type InvoicePaymentMethod, type InvoicePaymentReceipt, type InvoiceRefund } from "../../shared/invoicePayments";

type Item = { id: string; description: string };

type Props = {
  invoiceId: string;
  items: Item[];
  payments: InvoicePayment[];
  independentRefunds: InvoiceRefund[];
  legacyCredit?: number;
  onChange: (payments: InvoicePayment[]) => void;
  onChangeIndependentRefunds: (refunds: InvoiceRefund[]) => void;
  onSavePayment: (successMessage: string) => Promise<boolean>;
};

type PendingDeletion = { type: "payment"; id: string } | { type: "linked-refund"; paymentId: string; id: string } | { type: "independent-refund"; id: string };

const localDate = () => {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
};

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

export function InvoicePaymentsEditor({ invoiceId, items, payments, independentRefunds, legacyCredit = 0, onChange, onChangeIndependentRefunds, onSavePayment }: Props) {
  const [uploading, setUploading] = useState(false);
  const [savingPaymentId, setSavingPaymentId] = useState("");
  const [expandedPaymentId, setExpandedPaymentId] = useState("");
  const [expandedIndependentRefundId, setExpandedIndependentRefundId] = useState("");
  const [uploadedPaymentIds, setUploadedPaymentIds] = useState(() => new Set(payments.map((payment) => payment.id)));
  const [editedPaymentIds, setEditedPaymentIds] = useState(() => new Set<string>());
  const [uploadedIndependentRefundIds, setUploadedIndependentRefundIds] = useState(() => new Set(independentRefunds.map((refund) => refund.id)));
  const [editedIndependentRefundIds, setEditedIndependentRefundIds] = useState(() => new Set<string>());
  const [pendingDeletion, setPendingDeletion] = useState<PendingDeletion | null>(null);

  useEffect(() => {
    setUploadedPaymentIds(new Set(payments.map((payment) => payment.id)));
    setEditedPaymentIds(new Set());
    setUploadedIndependentRefundIds(new Set(independentRefunds.map((refund) => refund.id)));
    setEditedIndependentRefundIds(new Set());
    setExpandedPaymentId("");
    setExpandedIndependentRefundId("");
  }, [invoiceId]);

  const updatePayment = (id: string, changes: Partial<InvoicePayment>) => {
    setEditedPaymentIds((current) => new Set([...current, id]));
    onChange(payments.map((payment) => payment.id === id ? { ...payment, ...changes } : payment));
  };

  const addPayment = () => {
    const payment: InvoicePayment = {
      id: crypto.randomUUID(),
      itemId: "",
      amount: 0,
      date: localDate(),
      method: "Cash",
      otherMethod: "",
      remarks: "",
      receipts: [],
    };
    onChange([...payments, payment]);
    setExpandedPaymentId(payment.id);
  };

  const savePayment = async (paymentId: string) => {
    setSavingPaymentId(paymentId);
    try {
      if (await onSavePayment("Payment uploaded")) {
        setUploadedPaymentIds((current) => new Set([...current, paymentId]));
        setEditedPaymentIds((current) => new Set([...current].filter((id) => id !== paymentId)));
        setExpandedPaymentId((current) => current === paymentId ? "" : current);
      }
    } finally {
      setSavingPaymentId("");
    }
  };

  const saveIndependentRefund = async (refundId: string) => {
    setSavingPaymentId(refundId);
    try {
      if (await onSavePayment("Refund saved")) {
        setUploadedIndependentRefundIds((current) => new Set([...current, refundId]));
        setEditedIndependentRefundIds((current) => new Set([...current].filter((id) => id !== refundId)));
        setExpandedIndependentRefundId((current) => current === refundId ? "" : current);
      }
    } finally {
      setSavingPaymentId("");
    }
  };

  const removePayment = (id: string) => setPendingDeletion({ type: "payment", id });

  const addRefund = (payment: InvoicePayment) => {
    const remainingAmount = Math.max(0, payment.amount - invoicePaymentRefundTotal(payment.refunds));
    if (!remainingAmount) {
      toast.error("This payment has no refundable amount remaining.");
      return;
    }
    updatePayment(payment.id, {
      refunds: [...(payment.refunds || []), {
        id: crypto.randomUUID(),
        amount: remainingAmount,
        date: localDate(),
        method: payment.method,
        otherMethod: payment.otherMethod,
      }],
    });
  };

  const updateRefund = (payment: InvoicePayment, refundId: string, changes: Partial<NonNullable<InvoicePayment["refunds"]>[number]>) => {
    updatePayment(payment.id, {
      refunds: (payment.refunds || []).map((refund) => refund.id === refundId ? { ...refund, ...changes } : refund),
    });
  };

  const removeRefund = (paymentId: string, refundId: string) => setPendingDeletion({ type: "linked-refund", paymentId, id: refundId });

  const updateIndependentRefund = (id: string, changes: Partial<InvoiceRefund>) => {
    setEditedIndependentRefundIds((current) => new Set([...current, id]));
    onChangeIndependentRefunds(independentRefunds.map((refund) => refund.id === id ? { ...refund, ...changes } : refund));
  };

  const updateIndependentRefundReceipts = (refundId: string, receipts: InvoicePaymentReceipt[]) => {
    updateIndependentRefund(refundId, { receipts });
  };

  const addIndependentRefund = () => {
    const remainingAmount = Math.max(0, invoicePaymentTotal(payments) + legacyCredit - invoiceRefundTotal(independentRefunds));
    if (!remainingAmount) {
      toast.error("There is no remaining paid amount to refund.");
      return;
    }
    const refund: InvoiceRefund = { id: crypto.randomUUID(), amount: remainingAmount, date: localDate(), method: "Cash", otherMethod: "", remarks: "", receipts: [] };
    onChangeIndependentRefunds([...independentRefunds, refund]);
    setExpandedIndependentRefundId(refund.id);
  };

  const removeIndependentRefund = (id: string) => setPendingDeletion({ type: "independent-refund", id });
  const refundableAmount = Math.max(0, invoicePaymentTotal(payments) + legacyCredit - invoiceRefundTotal(independentRefunds));

  const confirmDeletion = () => {
    if (!pendingDeletion) return;
    if (pendingDeletion.type === "payment") {
      setUploadedPaymentIds((current) => new Set([...current].filter((id) => id !== pendingDeletion.id)));
      setEditedPaymentIds((current) => new Set([...current].filter((id) => id !== pendingDeletion.id)));
      onChange(payments.filter((payment) => payment.id !== pendingDeletion.id));
    } else if (pendingDeletion.type === "linked-refund") {
      const payment = payments.find((entry) => entry.id === pendingDeletion.paymentId);
      if (payment) updatePayment(payment.id, { refunds: (payment.refunds || []).filter((refund) => refund.id !== pendingDeletion.id) });
    } else {
      setUploadedIndependentRefundIds((current) => new Set([...current].filter((id) => id !== pendingDeletion.id)));
      setEditedIndependentRefundIds((current) => new Set([...current].filter((id) => id !== pendingDeletion.id)));
      onChangeIndependentRefunds(independentRefunds.filter((refund) => refund.id !== pendingDeletion.id));
    }
    setPendingDeletion(null);
  };

  const addReceipts = async (files: FileList | null, currentReceipts: InvoicePaymentReceipt[], setReceipts: (receipts: InvoicePaymentReceipt[]) => void) => {
    if (!files?.length) return;
    setUploading(true);
    try {
      let sizeTotal = payments.reduce((sum, entry) => sum + entry.receipts.reduce((receiptSum, receipt) => receiptSum + receipt.size, 0), 0)
        + independentRefunds.reduce((sum, entry) => sum + entry.receipts.reduce((receiptSum, receipt) => receiptSum + receipt.size, 0), 0);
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
        const receipt: InvoicePaymentReceipt = {
          id: crypto.randomUUID(),
          name: file.name,
          type,
          size: file.size,
          dataUrl: await fileToDataUrl(file),
        };
        receipts.push(receipt);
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

  return <>
    <section className="no-print mt-3 space-y-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h3 className="text-sm font-semibold text-slate-900">Payments</h3>
        <p className="mt-1 text-xs text-slate-500">Activity assignment is optional. Payment remarks are for internal records.</p>
      </div>
      <div className="rounded-md bg-emerald-50 px-3 py-1.5 text-right">
        <span className="block text-[10px] font-semibold uppercase tracking-wide text-emerald-800">Recorded</span>
        <span className="text-sm font-semibold tabular-nums text-emerald-950">${(invoicePaymentTotal(payments) + legacyCredit - invoiceRefundTotal(independentRefunds)).toFixed(2)}</span>
      </div>
    </div>
    {legacyCredit > 0 && <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">Prior credit on file: ${legacyCredit.toFixed(2)} · included in the balance calculation.</p>}
    <div className="space-y-2">
      {payments.map((payment) => {
        const isUploaded = uploadedPaymentIds.has(payment.id);
        const hasUnsavedChanges = editedPaymentIds.has(payment.id);
        const isCompact = isUploaded && expandedPaymentId !== payment.id;
        const activityName = items.find((item) => item.id === payment.itemId)?.description.trim();
        const methodName = payment.method === "Other" ? payment.otherMethod.trim() || "Other" : payment.method;
        const refundTotal = invoicePaymentRefundTotal(payment.refunds);
        return <div key={payment.id} className={`rounded-lg border p-3 sm:p-4 ${hasUnsavedChanges ? "border-amber-300 bg-amber-50/40" : isUploaded && !isCompact ? "border-sky-300 bg-white ring-1 ring-sky-100" : "border-slate-200 bg-white"}`}>
          {isCompact ? <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1 text-sm">
              <span className="font-semibold tabular-nums text-slate-900">${Number(payment.amount).toFixed(2)}</span>
              <span className="text-slate-600">{payment.date}</span>
              <span className="text-slate-700">{methodName}</span>
              {refundTotal > 0 && <span className="text-rose-700">Refunded ${refundTotal.toFixed(2)} · Net ${invoicePaymentNet(payment).toFixed(2)}</span>}
              {activityName && <span className="text-slate-500">{activityName}</span>}
              {payment.receipts.length > 0 && <span className="text-xs text-slate-500">{payment.receipts.length} receipt{payment.receipts.length === 1 ? "" : "s"}</span>}
              {payment.remarks?.trim() && <span className="max-w-full truncate text-xs text-slate-500">{payment.remarks.trim()}</span>}
              {hasUnsavedChanges && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">Unsaved changes</span>}
            </div>
            <div className="flex shrink-0 gap-2">
              {hasUnsavedChanges && <Button type="button" size="sm" disabled={Boolean(savingPaymentId)} onClick={() => void savePayment(payment.id)}>{savingPaymentId === payment.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save changes</Button>}
              <Button type="button" variant="outline" size="sm" onClick={() => setExpandedPaymentId(payment.id)}>{hasUnsavedChanges ? "Continue editing" : "Edit"}</Button>
            </div>
          </div> : <>
            <div className={`mb-4 flex flex-wrap items-start justify-between gap-3 rounded-md border-l-4 px-3 py-2.5 ${isUploaded ? "border-l-sky-600 border-y border-r border-sky-200 bg-sky-50" : "border-l-slate-400 border-y border-r border-slate-200 bg-slate-50"}`}>
              <div>
                <p className={`text-sm font-semibold ${isUploaded ? "text-sky-950" : "text-slate-900"}`}>{isUploaded ? "Editing uploaded payment" : "New payment"}</p>
                <p className={`mt-0.5 text-xs ${isUploaded ? "text-sky-800" : "text-slate-500"}`}>{hasUnsavedChanges ? "Changes not saved yet. Save payment to update the uploaded record." : isUploaded ? "This payment is already uploaded. Save to confirm any changes." : "Complete the details and save to upload this payment."}</p>
              </div>
              <div className="flex items-center gap-2">
                {isUploaded && <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${hasUnsavedChanges ? "bg-amber-100 text-amber-900" : "bg-sky-100 text-sky-900"}`}>{hasUnsavedChanges ? "Unsaved changes" : "Uploaded"}</span>}
                {isUploaded && <Button type="button" variant="outline" size="sm" disabled={Boolean(savingPaymentId)} onClick={() => setExpandedPaymentId("")}>Back</Button>}
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-[minmax(110px,0.7fr)_minmax(140px,0.9fr)_minmax(160px,1fr)_minmax(150px,1fr)_36px]">
              <label className="text-xs font-medium text-slate-600">Amount<Input className="mt-1 h-9 text-sm" type="number" min="0" step="0.01" value={payment.amount || ""} onChange={(event) => updatePayment(payment.id, { amount: Number(event.target.value) || 0 })} /></label>
              <label className="text-xs font-medium text-slate-600">Payment date<Input className="mt-1 h-9 text-sm" type="date" value={payment.date} onChange={(event) => updatePayment(payment.id, { date: event.target.value })} /></label>
              <label className="text-xs font-medium text-slate-600">Payment method<select className="mt-1 h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={payment.method} onChange={(event) => updatePayment(payment.id, { method: event.target.value as InvoicePaymentMethod, otherMethod: "" })}>
                {PAYMENT_METHODS.map((method) => <option key={method} value={method}>{method}</option>)}
              </select></label>
              <label className="text-xs font-medium text-slate-600">Activity (optional)<select aria-label="Activity (optional)" className="mt-1 h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={payment.itemId || ""} onChange={(event) => updatePayment(payment.id, { itemId: event.target.value })}>
                <option value=""></option>
                {items.map((item) => <option key={item.id} value={item.id}>{item.description.trim() || "Unnamed activity"}</option>)}
              </select></label>
              <Button type="button" variant="ghost" size="icon" aria-label="Remove payment" className="mt-4 self-start text-slate-500 hover:text-red-600" onClick={() => removePayment(payment.id)}><Trash2 className="h-4 w-4" /></Button>
            </div>
            {payment.method === "Other" && <label className="mt-3 block max-w-sm text-xs font-medium text-slate-600">Specify method<Input className="mt-1 h-9 text-sm" value={payment.otherMethod} onChange={(event) => updatePayment(payment.id, { otherMethod: event.target.value })} placeholder="Enter payment method" /></label>}
            <label className="mt-3 block text-xs font-medium text-slate-600">Remarks<textarea className="mt-1 min-h-16 w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-normal" maxLength={1000} value={payment.remarks || ""} onChange={(event) => updatePayment(payment.id, { remarks: event.target.value })} placeholder="Optional internal note about this payment" /></label>
            <div className="mt-4 rounded-md border border-rose-200 bg-rose-50/40 p-3">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-rose-950">Refunds</p>
                  <p className="mt-0.5 text-xs text-rose-800">${refundTotal.toFixed(2)} refunded · ${Math.max(0, Number(payment.amount) - refundTotal).toFixed(2)} remaining refundable</p>
                </div>
                <Button type="button" variant="outline" size="sm" disabled={refundTotal >= Number(payment.amount)} onClick={() => addRefund(payment)}><RotateCcw className="h-4 w-4" /> Add refund</Button>
              </div>
              {(payment.refunds || []).map((refund) => <div key={refund.id} className="mb-2 rounded-md border border-rose-100 bg-white p-3 last:mb-0">
                <div className="grid gap-3 sm:grid-cols-[minmax(100px,0.7fr)_minmax(140px,0.9fr)_minmax(160px,1fr)_36px]">
                  <label className="text-xs font-medium text-slate-600">Refund amount<Input className="mt-1 h-9 text-sm" type="number" min="0" max={Math.max(0, Number(payment.amount) - invoicePaymentRefundTotal((payment.refunds || []).filter((entry) => entry.id !== refund.id)))} step="0.01" value={refund.amount || ""} onChange={(event) => updateRefund(payment, refund.id, { amount: Number(event.target.value) || 0 })} /></label>
                  <label className="text-xs font-medium text-slate-600">Refund date<Input className="mt-1 h-9 text-sm" type="date" value={refund.date} onChange={(event) => updateRefund(payment, refund.id, { date: event.target.value })} /></label>
                  <label className="text-xs font-medium text-slate-600">Refund method<select className="mt-1 h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={refund.method} onChange={(event) => updateRefund(payment, refund.id, { method: event.target.value as InvoicePaymentMethod, otherMethod: "" })}>
                    {PAYMENT_METHODS.map((method) => <option key={method} value={method}>{method}</option>)}
                  </select></label>
                  <Button type="button" variant="ghost" size="icon" aria-label="Remove refund" className="mt-4 self-start text-slate-500 hover:text-red-600" onClick={() => removeRefund(payment.id, refund.id)}><Trash2 className="h-4 w-4" /></Button>
                </div>
                {refund.method === "Other" && <label className="mt-3 block max-w-sm text-xs font-medium text-slate-600">Specify refund method<Input className="mt-1 h-9 text-sm" value={refund.otherMethod} onChange={(event) => updateRefund(payment, refund.id, { otherMethod: event.target.value })} placeholder="Enter refund method" /></label>}
              </div>)}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
              <label className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-md border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50">
                <FilePlus2 className="h-4 w-4" /> {uploading ? "Adding receipt…" : "Attach receipt"}
                <input className="sr-only" type="file" accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf" multiple disabled={uploading} onChange={(event) => { void addReceipts(event.currentTarget.files, payment.receipts, (receipts) => updatePayment(payment.id, { receipts })); event.currentTarget.value = ""; }} />
              </label>
              <span className="text-xs text-slate-500">JPG, PNG or PDF</span>
              {payment.receipts.map((receipt) => <span key={receipt.id} className="inline-flex max-w-full items-center gap-1.5 rounded-md bg-slate-100 px-2.5 py-1.5 text-xs text-slate-700">
                <button type="button" className="max-w-48 truncate font-medium underline underline-offset-2" onClick={() => void openReceipt(receipt)}>{receipt.name}</button>
                <button type="button" aria-label={`Remove receipt ${receipt.name}`} className="text-slate-500 hover:text-red-600" onClick={() => updatePayment(payment.id, { receipts: payment.receipts.filter((entry) => entry.id !== receipt.id) })}><Trash2 className="h-3.5 w-3.5" /></button>
                {!receipt.dataUrl && <Download className="h-3.5 w-3.5 text-slate-400" />}
              </span>)}
              <Button type="button" size="sm" className="ml-auto" disabled={uploading || Boolean(savingPaymentId)} onClick={() => void savePayment(payment.id)}>
                {savingPaymentId === payment.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save payment
              </Button>
            </div>
          </>}
        </div>;
      })}
    </div>
    <div className="space-y-3 border-t border-slate-200 pt-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h4 className="text-sm font-semibold text-rose-950">Independent refunds</h4>
          <p className="mt-1 text-xs text-slate-500">These reduce the overall amount paid and are not linked to a specific payment.</p>
        </div>
        <Button type="button" variant="outline" size="sm" disabled={refundableAmount <= 0} onClick={addIndependentRefund}><RotateCcw className="h-4 w-4" /> Add independent refund</Button>
      </div>
      <div className="space-y-2">
        {independentRefunds.map((refund) => {
          const isUploaded = uploadedIndependentRefundIds.has(refund.id);
          const hasUnsavedChanges = editedIndependentRefundIds.has(refund.id);
          const isCompact = isUploaded && expandedIndependentRefundId !== refund.id;
          const methodName = refund.method === "Other" ? refund.otherMethod.trim() || "Other" : refund.method;
          return <div key={refund.id} className={`rounded-lg border p-3 sm:p-4 ${hasUnsavedChanges ? "border-amber-300 bg-amber-50/40" : isUploaded && !isCompact ? "border-rose-300 bg-white ring-1 ring-rose-100" : "border-rose-200 bg-white"}`}>
            {isCompact ? <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                <span className="font-semibold tabular-nums text-rose-900">-${Number(refund.amount).toFixed(2)}</span>
                <span className="text-slate-600">{refund.date}</span>
                <span className="text-slate-700">Refund · {methodName}</span>
                {refund.receipts.length > 0 && <span className="text-xs text-slate-500">{refund.receipts.length} receipt{refund.receipts.length === 1 ? "" : "s"}</span>}
                {refund.remarks.trim() && <span className="max-w-full truncate text-xs text-slate-500">{refund.remarks.trim()}</span>}
                {hasUnsavedChanges && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">Unsaved changes</span>}
              </div>
              <div className="flex shrink-0 gap-2">
                {hasUnsavedChanges && <Button type="button" size="sm" disabled={Boolean(savingPaymentId)} onClick={() => void saveIndependentRefund(refund.id)}>{savingPaymentId === refund.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save changes</Button>}
                <Button type="button" variant="outline" size="sm" onClick={() => setExpandedIndependentRefundId(refund.id)}>{hasUnsavedChanges ? "Continue editing" : "Edit"}</Button>
              </div>
            </div> : <>
              <div className="mb-4 flex flex-wrap items-start justify-between gap-3 rounded-md border-l-4 border-y border-r border-l-rose-600 border-rose-200 bg-rose-50 px-3 py-2.5">
                <div>
                  <p className="text-sm font-semibold text-rose-950">{isUploaded ? "Editing independent refund" : "New independent refund"}</p>
                  <p className="mt-0.5 text-xs text-rose-800">{hasUnsavedChanges ? "Changes not saved yet." : isUploaded ? "This refund is already saved." : "Record a refund without linking it to a payment."}</p>
                </div>
                <div className="flex items-center gap-2">
                  {isUploaded && <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${hasUnsavedChanges ? "bg-amber-100 text-amber-900" : "bg-rose-100 text-rose-900"}`}>{hasUnsavedChanges ? "Unsaved changes" : "Saved"}</span>}
                  {isUploaded && <Button type="button" variant="outline" size="sm" disabled={Boolean(savingPaymentId)} onClick={() => setExpandedIndependentRefundId("")}>Back</Button>}
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-[minmax(120px,0.8fr)_minmax(150px,1fr)_minmax(170px,1fr)_minmax(160px,1fr)_36px]">
                <label className="text-xs font-medium text-slate-600">Refund amount<Input className="mt-1 h-9 text-sm" type="number" min="0" max={Math.max(0, invoicePaymentTotal(payments) + legacyCredit - invoiceRefundTotal(independentRefunds.filter((entry) => entry.id !== refund.id)))} step="0.01" value={refund.amount || ""} onChange={(event) => updateIndependentRefund(refund.id, { amount: Number(event.target.value) || 0 })} /></label>
                <label className="text-xs font-medium text-slate-600">Refund date<Input className="mt-1 h-9 text-sm" type="date" value={refund.date} onChange={(event) => updateIndependentRefund(refund.id, { date: event.target.value })} /></label>
                <label className="text-xs font-medium text-slate-600">Refund method<select className="mt-1 h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={refund.method} onChange={(event) => updateIndependentRefund(refund.id, { method: event.target.value as InvoicePaymentMethod, otherMethod: "" })}>
                  {PAYMENT_METHODS.map((method) => <option key={method} value={method}>{method}</option>)}
                </select></label>
                {refund.method === "Other" && <label className="text-xs font-medium text-slate-600">Specify method<Input className="mt-1 h-9 text-sm" value={refund.otherMethod} onChange={(event) => updateIndependentRefund(refund.id, { otherMethod: event.target.value })} placeholder="Enter refund method" /></label>}
                <Button type="button" variant="ghost" size="icon" aria-label="Remove independent refund" className="mt-4 self-start text-slate-500 hover:text-red-600" onClick={() => removeIndependentRefund(refund.id)}><Trash2 className="h-4 w-4" /></Button>
              </div>
              <label className="mt-3 block text-xs font-medium text-slate-600">Remarks<textarea className="mt-1 min-h-16 w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-normal" maxLength={1000} value={refund.remarks} onChange={(event) => updateIndependentRefund(refund.id, { remarks: event.target.value })} placeholder="Optional internal note about this refund" /></label>
              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                <label className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-md border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                  <FilePlus2 className="h-4 w-4" /> {uploading ? "Adding receipt…" : "Attach refund receipt"}
                  <input className="sr-only" type="file" accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf" multiple disabled={uploading} onChange={(event) => { void addReceipts(event.currentTarget.files, refund.receipts, (receipts) => updateIndependentRefundReceipts(refund.id, receipts)); event.currentTarget.value = ""; }} />
                </label>
                <span className="text-xs text-slate-500">JPG, PNG or PDF</span>
                {refund.receipts.map((receipt) => <span key={receipt.id} className="inline-flex max-w-full items-center gap-1.5 rounded-md bg-slate-100 px-2.5 py-1.5 text-xs text-slate-700">
                  <button type="button" className="max-w-48 truncate font-medium underline underline-offset-2" onClick={() => void openReceipt(receipt)}>{receipt.name}</button>
                  <button type="button" aria-label={`Remove refund receipt ${receipt.name}`} className="text-slate-500 hover:text-red-600" onClick={() => updateIndependentRefund(refund.id, { receipts: refund.receipts.filter((entry) => entry.id !== receipt.id) })}><Trash2 className="h-3.5 w-3.5" /></button>
                </span>)}
                <Button type="button" size="sm" className="ml-auto" disabled={uploading || Boolean(savingPaymentId)} onClick={() => void saveIndependentRefund(refund.id)}>
                  {savingPaymentId === refund.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save refund
                </Button>
              </div>
            </>}
          </div>;
        })}
      </div>
    </div>
    <Button type="button" variant="outline" size="sm" onClick={addPayment}><Plus className="h-4 w-4" /> Add payment</Button>
    </section>
    <AlertDialog open={Boolean(pendingDeletion)} onOpenChange={(open) => { if (!open) setPendingDeletion(null); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{pendingDeletion?.type === "payment" ? "Delete this payment?" : pendingDeletion?.type === "linked-refund" ? "Delete this linked refund?" : "Delete this independent refund?"}</AlertDialogTitle>
          <AlertDialogDescription>
            {pendingDeletion?.type === "payment"
              ? "This removes the payment, its linked refunds, and its receipt attachments from this invoice. The deletion is permanent after you save the invoice."
              : pendingDeletion?.type === "linked-refund"
                ? "This refund will be removed from the payment. The original payment amount will count toward the balance again after you save."
                : "This removes the independent refund and its receipt attachments. The invoice balance will update after you save."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep it</AlertDialogCancel>
          <AlertDialogAction onClick={(event) => { event.preventDefault(); confirmDeletion(); }} className="bg-red-600 text-white hover:bg-red-700">Delete</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </>;
}
