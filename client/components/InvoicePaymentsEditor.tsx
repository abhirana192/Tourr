import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Download, FilePlus2, Loader2, Plus, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { invoicePaymentTotal, PAYMENT_METHODS, type InvoicePayment, type InvoicePaymentMethod, type InvoicePaymentReceipt } from "../../shared/invoicePayments";

type Props = {
  invoiceId: string;
  payments: InvoicePayment[];
  legacyCredit?: number;
  onChange: (payments: InvoicePayment[]) => void;
  onSavePayment: (successMessage: string) => Promise<boolean>;
};

const localDate = () => {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
};

const formatAmount = (amount: number) => `${amount < 0 ? "-" : ""}$${Math.abs(amount).toFixed(2)}`;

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
  const [uploading, setUploading] = useState(false);
  const [savingPaymentId, setSavingPaymentId] = useState("");
  const [expandedPaymentId, setExpandedPaymentId] = useState("");
  const [uploadedPaymentIds, setUploadedPaymentIds] = useState(() => new Set(payments.map((payment) => payment.id)));
  const [editedPaymentIds, setEditedPaymentIds] = useState(() => new Set<string>());
  const [pendingDeletionId, setPendingDeletionId] = useState("");

  useEffect(() => {
    setUploadedPaymentIds(new Set(payments.map((payment) => payment.id)));
    setEditedPaymentIds(new Set());
    setExpandedPaymentId("");
  }, [invoiceId]);

  const updatePayment = (id: string, changes: Partial<InvoicePayment>) => {
    setEditedPaymentIds((current) => new Set([...current, id]));
    onChange(payments.map((payment) => payment.id === id ? { ...payment, ...changes } : payment));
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
    onChange([...payments, payment]);
    setExpandedPaymentId(payment.id);
  };

  const savePayment = async (paymentId: string) => {
    setSavingPaymentId(paymentId);
    try {
      if (await onSavePayment("Payment entry saved")) {
        setUploadedPaymentIds((current) => new Set([...current, paymentId]));
        setEditedPaymentIds((current) => new Set([...current].filter((id) => id !== paymentId)));
        setExpandedPaymentId((current) => current === paymentId ? "" : current);
      }
    } finally {
      setSavingPaymentId("");
    }
  };

  const removePayment = () => {
    setUploadedPaymentIds((current) => new Set([...current].filter((id) => id !== pendingDeletionId)));
    setEditedPaymentIds((current) => new Set([...current].filter((id) => id !== pendingDeletionId)));
    onChange(payments.filter((payment) => payment.id !== pendingDeletionId));
    setPendingDeletionId("");
  };

  const addReceipts = async (files: FileList | null, currentReceipts: InvoicePaymentReceipt[], setReceipts: (receipts: InvoicePaymentReceipt[]) => void) => {
    if (!files?.length) return;
    setUploading(true);
    try {
      let sizeTotal = payments.reduce((sum, entry) => sum + entry.receipts.reduce((receiptSum, receipt) => receiptSum + receipt.size, 0), 0);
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

  return <>
    <section className="no-print mt-3 space-y-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Payments</h3>
          <p className="mt-1 text-xs text-slate-500">Enter a positive amount for a payment or a negative amount for a refund. Remarks are for internal records.</p>
        </div>
        <div className="rounded-md bg-emerald-50 px-3 py-1.5 text-right">
          <span className="block text-[10px] font-semibold uppercase tracking-wide text-emerald-800">Net paid</span>
          <span className="text-sm font-semibold tabular-nums text-emerald-950">{formatAmount(invoicePaymentTotal(payments) + legacyCredit)}</span>
        </div>
      </div>
      {legacyCredit > 0 && <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">Prior credit on file: ${legacyCredit.toFixed(2)} · included in the balance calculation.</p>}
      <div className="space-y-2">
        {payments.map((payment) => {
          const isUploaded = uploadedPaymentIds.has(payment.id);
          const hasUnsavedChanges = editedPaymentIds.has(payment.id);
          const isCompact = isUploaded && expandedPaymentId !== payment.id;
          const methodName = payment.method === "Other" ? payment.otherMethod.trim() || "Other" : payment.method;
          const amountClass = Number(payment.amount) < 0 ? "font-semibold tabular-nums text-rose-700" : "font-semibold tabular-nums text-slate-900";
          return <div key={payment.id} className={`rounded-lg border p-3 sm:p-4 ${hasUnsavedChanges ? "border-amber-300 bg-amber-50/40" : isUploaded && !isCompact ? "border-sky-300 bg-white ring-1 ring-sky-100" : "border-slate-200 bg-white"}`}>
            {isCompact ? <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                <span className={amountClass}>{formatAmount(Number(payment.amount) || 0)}</span>
                {Number(payment.amount) < 0 && <span className="text-rose-700">Refund</span>}
                <span className="text-slate-600">{payment.date}</span>
                <span className="text-slate-700">{methodName}</span>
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
                  <p className={`text-sm font-semibold ${isUploaded ? "text-sky-950" : "text-slate-900"}`}>{isUploaded ? "Editing saved entry" : "New payment or refund"}</p>
                  <p className={`mt-0.5 text-xs ${isUploaded ? "text-sky-800" : "text-slate-500"}`}>{hasUnsavedChanges ? "Changes not saved yet. Save this entry to update the record." : isUploaded ? "This entry is already saved. Save to confirm any changes." : "Complete the details and save this entry."}</p>
                </div>
                <div className="flex items-center gap-2">
                  {isUploaded && <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${hasUnsavedChanges ? "bg-amber-100 text-amber-900" : "bg-sky-100 text-sky-900"}`}>{hasUnsavedChanges ? "Unsaved changes" : "Saved"}</span>}
                  {isUploaded && <Button type="button" variant="outline" size="sm" disabled={Boolean(savingPaymentId)} onClick={() => setExpandedPaymentId("")}>Back</Button>}
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-[minmax(110px,0.7fr)_minmax(140px,0.9fr)_minmax(160px,1fr)_36px]">
                <label className="text-xs font-medium text-slate-600">Amount (negative = refund)<Input className="mt-1 h-9 text-sm" type="number" step="0.01" value={payment.amount || ""} onChange={(event) => updatePayment(payment.id, { amount: Number(event.target.value) || 0 })} /></label>
                <label className="text-xs font-medium text-slate-600">Date<Input className="mt-1 h-9 text-sm" type="date" value={payment.date} onChange={(event) => updatePayment(payment.id, { date: event.target.value })} /></label>
                <label className="text-xs font-medium text-slate-600">Payment method<select className="mt-1 h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={payment.method} onChange={(event) => updatePayment(payment.id, { method: event.target.value as InvoicePaymentMethod, otherMethod: "" })}>
                  {PAYMENT_METHODS.map((method) => <option key={method} value={method}>{method}</option>)}
                </select></label>
                <Button type="button" variant="ghost" size="icon" aria-label="Remove payment or refund" className="mt-4 self-start text-slate-500 hover:text-red-600" onClick={() => setPendingDeletionId(payment.id)}><Trash2 className="h-4 w-4" /></Button>
              </div>
              {payment.method === "Other" && <label className="mt-3 block max-w-sm text-xs font-medium text-slate-600">Specify method<Input className="mt-1 h-9 text-sm" value={payment.otherMethod} onChange={(event) => updatePayment(payment.id, { otherMethod: event.target.value })} placeholder="Enter payment method" /></label>}
              <label className="mt-3 block text-xs font-medium text-slate-600">Remarks<textarea className="mt-1 min-h-16 w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-normal" maxLength={1000} value={payment.remarks || ""} onChange={(event) => updatePayment(payment.id, { remarks: event.target.value })} placeholder="Optional internal note" /></label>
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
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
                  {savingPaymentId === payment.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save entry
                </Button>
              </div>
            </>}
          </div>;
        })}
      </div>
      <Button type="button" variant="outline" size="sm" onClick={addPayment}><Plus className="h-4 w-4" /> Add payment</Button>
    </section>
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
