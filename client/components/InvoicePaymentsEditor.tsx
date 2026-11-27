import { useState } from "react";
import { toast } from "sonner";
import { Download, FilePlus2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { invoicePaymentTotal, PAYMENT_METHODS, type InvoicePayment, type InvoicePaymentMethod, type InvoicePaymentReceipt } from "../../shared/invoicePayments";

type Item = { id: string; description: string };

type Props = {
  invoiceId: string;
  items: Item[];
  payments: InvoicePayment[];
  legacyCredit?: number;
  onChange: (payments: InvoicePayment[]) => void;
};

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

export function InvoicePaymentsEditor({ invoiceId, items, payments, legacyCredit = 0, onChange }: Props) {
  const [uploading, setUploading] = useState(false);
  const total = invoicePaymentTotal(payments);

  const updatePayment = (id: string, changes: Partial<InvoicePayment>) => onChange(payments.map((payment) => payment.id === id ? { ...payment, ...changes } : payment));

  const addPayment = (itemId: string) => onChange([...payments, {
    id: crypto.randomUUID(),
    itemId,
    amount: 0,
    date: localDate(),
    method: "Cash",
    otherMethod: "",
    receipts: [],
  }]);

  const removePayment = (id: string) => onChange(payments.filter((payment) => payment.id !== id));

  const addReceipts = async (payment: InvoicePayment, files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    try {
      let sizeTotal = payments.reduce((sum, entry) => sum + entry.receipts.reduce((receiptSum, receipt) => receiptSum + receipt.size, 0), 0);
      const receipts = [...payment.receipts];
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
      updatePayment(payment.id, { receipts });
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

  return <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
      <div>
        <h3 className="text-base font-semibold text-slate-900">Payments received</h3>
        <p className="mt-1 max-w-2xl text-sm text-slate-500">Record each payment against the activity it covers and attach its receipt.</p>
      </div>
      <div className="min-w-36 rounded-lg bg-emerald-50 px-4 py-2 text-right">
        <p className="text-xs font-medium uppercase tracking-wide text-emerald-800">Recorded total</p>
        <p className="mt-0.5 text-lg font-semibold tabular-nums text-emerald-950">${total.toFixed(2)}</p>
      </div>
    </div>
    {legacyCredit > 0 && <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">Prior credit on file: ${legacyCredit.toFixed(2)} · included in the balance calculation.</p>}
    <div className="space-y-3">
      {items.map((item) => {
        const itemPayments = payments.filter((payment) => payment.itemId === item.id);
        return <div key={item.id} className="overflow-hidden rounded-xl border border-slate-200">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 px-4 py-3">
            <div className="min-w-0">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Activity</p>
              <p className="mt-0.5 break-words text-sm font-semibold text-slate-900">{item.description.trim() || "Unnamed activity"}</p>
            </div>
            <Button type="button" variant="outline" size="sm" className="shrink-0 bg-white" onClick={() => addPayment(item.id)}><Plus className="h-4 w-4" /> Add payment</Button>
          </div>
          <div className="space-y-3 p-3 sm:p-4">
            {itemPayments.map((payment) => <div key={payment.id} className="rounded-lg border border-slate-200 bg-white p-3 sm:p-4">
              <div className="grid gap-3 sm:grid-cols-[minmax(110px,0.7fr)_minmax(150px,0.9fr)_minmax(160px,1fr)_36px]">
                <label className="text-xs font-medium text-slate-600">Amount<Input className="mt-1.5 h-10 text-sm" type="number" min="0" step="0.01" value={payment.amount || ""} onChange={(event) => updatePayment(payment.id, { amount: Number(event.target.value) || 0 })} /></label>
                <label className="text-xs font-medium text-slate-600">Payment date<Input className="mt-1.5 h-10 text-sm" type="date" value={payment.date} onChange={(event) => updatePayment(payment.id, { date: event.target.value })} /></label>
                <div className="grid gap-3 sm:grid-cols-[minmax(130px,1fr)_minmax(120px,1fr)]">
                  <label className="text-xs font-medium text-slate-600">Payment method<select className="mt-1.5 h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={payment.method} onChange={(event) => updatePayment(payment.id, { method: event.target.value as InvoicePaymentMethod, otherMethod: "" })}>
                    {PAYMENT_METHODS.map((method) => <option key={method} value={method}>{method}</option>)}
                  </select></label>
                  {payment.method === "Other" && <label className="text-xs font-medium text-slate-600">Specify method<Input className="mt-1.5 h-10 text-sm" value={payment.otherMethod} onChange={(event) => updatePayment(payment.id, { otherMethod: event.target.value })} placeholder="Enter payment method" /></label>}
                </div>
                <Button type="button" variant="ghost" size="icon" aria-label="Remove payment" className="mt-5 self-start text-slate-500 hover:text-red-600" onClick={() => removePayment(payment.id)}><Trash2 className="h-4 w-4" /></Button>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50">
                  <FilePlus2 className="h-4 w-4" /> {uploading ? "Adding receipt…" : "Attach receipt"}
                  <input className="sr-only" type="file" accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf" multiple disabled={uploading} onChange={(event) => { void addReceipts(payment, event.currentTarget.files); event.currentTarget.value = ""; }} />
                </label>
                <span className="text-xs text-slate-500">JPG, PNG or PDF</span>
                {payment.receipts.map((receipt) => <span key={receipt.id} className="inline-flex max-w-full items-center gap-1.5 rounded-md bg-slate-100 px-2.5 py-1.5 text-xs text-slate-700">
                  <button type="button" className="max-w-48 truncate font-medium underline underline-offset-2" onClick={() => void openReceipt(receipt)}>{receipt.name}</button>
                  <button type="button" aria-label={`Remove receipt ${receipt.name}`} className="text-slate-500 hover:text-red-600" onClick={() => updatePayment(payment.id, { receipts: payment.receipts.filter((entry) => entry.id !== receipt.id) })}><Trash2 className="h-3.5 w-3.5" /></button>
                  {!receipt.dataUrl && <Download className="h-3.5 w-3.5 text-slate-400" />}
                </span>)}
              </div>
            </div>)}
            {itemPayments.length === 0 && <p className="px-1 py-1 text-sm text-slate-500">No payments recorded for this activity yet.</p>}
          </div>
        </div>;
      })}
    </div>
    {items.length === 0 && <p className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-center text-sm text-slate-500">Add an activity before recording a payment.</p>}
  </section>;
}
