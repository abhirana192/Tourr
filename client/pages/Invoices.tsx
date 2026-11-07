import { useEffect, useMemo, useState } from "react";
import { FilePlus2, Loader2, Mail, Plus, Printer, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type InvoiceItem = {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
  discount: number;
};

type InvoiceDocument = {
  id: string;
  tourId: string;
  companyName: string;
  companyAddress: string;
  companyPhones: string;
  companyEmail: string;
  gstNumber: string;
  invoiceDate: string;
  invoiceNumber: string;
  yourRef: string;
  orderRep: string;
  orderRef: string;
  customerName: string;
  customerEmail: string;
  description: string;
  periodStart: string;
  periodEnd: string;
  items: InvoiceItem[];
  gst: number;
  paymentCredit: number;
  remarks: string;
  terms: string;
};

type Tour = {
  id: string;
  invoice: string;
  name: string;
  leader?: string;
  leader_first_name?: string;
  leader_last_name?: string;
  email?: string;
  pax: number;
  start_date: string;
  departure?: string;
  td?: string;
  accommodation?: string;
  is_cancelled?: boolean;
};

type Staff = { id: string; name: string; email: string; role: string };

const localDate = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

const newId = () => crypto.randomUUID();

const createEmptyInvoice = (): InvoiceDocument => ({
  id: newId(),
  tourId: "",
  companyName: "JiGuang Tour",
  companyAddress: "Box 237, Yellowknife NT Canada X1A 2N2",
  companyPhones: "+1 647 968 6196; 867-445-2838",
  companyEmail: "booking@jiguang.ca",
  gstNumber: "897056214",
  invoiceDate: localDate(),
  invoiceNumber: "",
  yourRef: "",
  orderRep: "",
  orderRef: "",
  customerName: "",
  customerEmail: "",
  description: "",
  periodStart: "",
  periodEnd: "",
  items: [{ id: newId(), description: "", quantity: 1, unitPrice: 0, discount: 0 }],
  gst: 0,
  paymentCredit: 0,
  remarks: "",
  terms: "Booking Payment Policy:\nA full payment or a 50% deposit is required to confirm your booking in advance. If you choose to pay a 50% deposit, the balance is due on your arrival date.\n\nCancellations made within 14 days before the tour start date are non-refundable. Cancellations made 15–29 days before the tour start date receive a 50% refund of the tour package. Cancellations made 30 or more days before the tour start date are subject to a $35 charge per guest. Hotel cancellation policies may also apply where specified.\n\nVisa, MasterCard, American Express, direct deposit, e-transfer, and cash are accepted. Credit card payments may incur bank processing fees under the applicable bank policies. Bank information for remittance will be provided; payment must be arranged in advance.\n\nGratuity is not included. Tips are optional; the customary amount is approximately $15 per person per day.\n\nTerms & Conditions:\nAll prices are in Canadian dollars.\nMajor debit cards, credit cards, e-transfer, and cash are accepted.\nAurora tours include an experienced Chinese- and English-speaking tour guide.\nComplimentary aurora photography is available.\nAdditional 1.5-hour aurora viewing is $35 per person and must be booked in advance.\nRound-trip transportation between the hotel and viewing site is included.",
});

const currency = (amount: number) =>
  new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" }).format(Number.isFinite(amount) ? amount : 0);

const tourCustomerName = (tour: Tour) => {
  const leader = `${tour.leader_first_name || ""} ${tour.leader_last_name || ""}`.trim();
  return leader || tour.leader || tour.name || "";
};

const datePart = (value?: string) => value?.split(" | ")[0] || "";

const sessionHeaders = (): HeadersInit => {
  const token = localStorage.getItem("sessionToken");
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
};

export default function Invoices() {
  const [invoice, setInvoice] = useState<InvoiceDocument>(createEmptyInvoice);
  const [savedInvoices, setSavedInvoices] = useState<InvoiceDocument[]>([]);
  const [tours, setTours] = useState<Tour[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [selectedSavedId, setSelectedSavedId] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);
  const [recipientInput, setRecipientInput] = useState("");
  const [selectedStaff, setSelectedStaff] = useState<string[]>([]);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    document.title = "Invoices | Tour Manager";
    const load = async () => {
      try {
        const [tourResponse, invoiceResponse, staffResponse] = await Promise.all([
          fetch("/api/tours"),
          fetch("/api/invoices", { headers: sessionHeaders() }),
          fetch("/api/staff"),
        ]);
        if (!tourResponse.ok || !invoiceResponse.ok || !staffResponse.ok) {
          throw new Error("Could not load invoice data");
        }
        const [tourData, invoiceData, staffData] = await Promise.all([
          tourResponse.json(), invoiceResponse.json(), staffResponse.json(),
        ]);
        setTours(Array.isArray(tourData) ? tourData.filter((tour: Tour) => !tour.is_cancelled) : []);
        setSavedInvoices(Array.isArray(invoiceData) ? invoiceData : []);
        setStaff(Array.isArray(staffData) ? staffData : []);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Could not load invoice data");
      } finally {
        setLoading(false);
      }
    };
    load();
    return () => { document.title = "Tour Manager"; };
  }, []);

  const subtotal = useMemo(
    () => invoice.items.reduce((sum, item) => sum + Math.max(0, Number(item.quantity) || 0) * (Number(item.unitPrice) || 0) - (Number(item.discount) || 0), 0),
    [invoice.items],
  );
  const balanceDue = subtotal + (Number(invoice.gst) || 0) - (Number(invoice.paymentCredit) || 0);

  const updateInvoice = <K extends keyof InvoiceDocument>(key: K, value: InvoiceDocument[K]) => {
    setInvoice((current) => ({ ...current, [key]: value }));
  };

  const handleTourSelect = (tourId: string) => {
    const tour = tours.find((entry) => entry.id === tourId);
    if (!tour) {
      updateInvoice("tourId", "");
      return;
    }
    const customerName = tourCustomerName(tour);
    setSelectedSavedId("");
    setInvoice((current) => ({
      ...current,
      tourId: tour.id,
      invoiceNumber: tour.invoice || current.invoiceNumber,
      customerName,
      customerEmail: tour.email || "",
      description: `${tour.pax || 1} guest${tour.pax === 1 ? "" : "s"} — ${tour.name || "Tour package"}`,
      periodStart: tour.start_date || "",
      periodEnd: datePart(tour.departure),
      items: [{
        id: newId(),
        description: tour.name || "Tour package",
        quantity: Math.max(1, Number(tour.pax) || 1),
        unitPrice: 0,
        discount: 0,
      }],
    }));
  };

  const saveInvoice = async () => {
    setSaving(true);
    try {
      const response = await fetch("/api/invoices", {
        method: "POST",
        headers: sessionHeaders(),
        body: JSON.stringify(invoice),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not save invoice");
      setInvoice(result);
      setSelectedSavedId(result.id);
      setSavedInvoices((current) => [result, ...current.filter((entry) => entry.id !== result.id)]);
      toast.success("Invoice saved");
      return result as InvoiceDocument;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save invoice");
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handlePrint = () => {
    const originalTitle = document.title;
    const safeName = invoice.customerName.trim().replace(/[^a-z0-9-_ ]/gi, "").replace(/\s+/g, "-") || "Guest";
    const safeNumber = invoice.invoiceNumber.trim().replace(/[^a-z0-9-_]/gi, "") || "Invoice";
    document.title = `${safeNumber}-${safeName}`;
    window.print();
    window.setTimeout(() => { document.title = originalTitle; }, 1000);
  };

  const openEmailDialog = () => {
    setRecipientInput(invoice.customerEmail);
    setSelectedStaff([]);
    setEmailOpen(true);
  };

  const sendInvoice = async () => {
    const manualRecipients = recipientInput.split(/[;,\s]+/).map((email) => email.trim()).filter(Boolean);
    const staffRecipients = staff.filter((person) => selectedStaff.includes(person.id)).map((person) => person.email);
    const recipients = Array.from(new Set([...manualRecipients, ...staffRecipients]));
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!recipients.length || recipients.some((email) => !emailPattern.test(email))) {
      toast.error("Enter a valid customer email or select at least one staff member");
      return;
    }

    setSending(true);
    try {
      const saved = await saveInvoice();
      if (!saved) return;
      const response = await fetch("/api/invoices/send", {
        method: "POST",
        headers: sessionHeaders(),
        body: JSON.stringify({ invoice: saved, recipients }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not send invoice");
      toast.success(`Invoice emailed to ${recipients.length} recipient${recipients.length === 1 ? "" : "s"}`);
      setEmailOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not send invoice");
    } finally {
      setSending(false);
    }
  };

  const addItem = () => updateInvoice("items", [...invoice.items, { id: newId(), description: "", quantity: 1, unitPrice: 0, discount: 0 }]);
  const updateItem = (id: string, key: keyof InvoiceItem, value: string | number) =>
    updateInvoice("items", invoice.items.map((item) => item.id === id ? { ...item, [key]: value } : item));
  const removeItem = (id: string) => updateInvoice("items", invoice.items.filter((item) => item.id !== id));

  return (
    <main className="invoice-page min-h-[calc(100vh-72px)] bg-slate-100 px-4 py-3">
      <style>{`
        .invoice-paper { width: min(100%, 960px); margin: 0 auto; padding: 12px 20px; background: white; color: #171717; box-shadow: 0 12px 40px rgba(15, 23, 42, .12); font-family: Arial, Helvetica, sans-serif; font-size: 11px; }
        .invoice-field { min-width: 0; width: 100%; border: 1px solid transparent; background: transparent; padding: 1px 3px; color: inherit; font: inherit; outline: none; }
        .invoice-field:hover, .invoice-field:focus { border-color: #aab7c6; background: #f8fafc; }
        .invoice-print-text { display: none; white-space: pre-wrap; overflow-wrap: anywhere; }
        .invoice-cell { border: 1px solid #555; padding: 2px 4px; vertical-align: middle; }
        .invoice-table { width: 100%; border-collapse: collapse; table-layout: fixed; }
        .invoice-table th { background: #f3f4f6; border: 1px solid #555; padding: 4px; font-size: 10px; text-align: center; }
        .invoice-table td { border: 1px solid #555; padding: 1px 3px; }
        .invoice-total-row td { border: 1px solid #555; padding: 3px 6px; font-weight: 700; }
        .invoice-page input[type=number]::-webkit-inner-spin-button, .invoice-page input[type=number]::-webkit-outer-spin-button { appearance: none; margin: 0; }
        @media (max-width: 700px) { .invoice-paper { padding: 14px 10px; } .invoice-head { grid-template-columns: 1fr !important; } }
        @media print {
          @page { size: letter portrait; margin: .2in; }
          body { background: white !important; }
          body * { visibility: hidden !important; }
          #invoice-paper, #invoice-paper * { visibility: visible !important; }
          #invoice-paper { position: absolute; left: 0; top: 0; width: 100%; margin: 0; padding: 0; box-shadow: none; font-size: 9px; }
          .invoice-toolbar, .invoice-page > style, .no-print { display: none !important; }
          .invoice-field { border-color: transparent !important; background: transparent !important; padding-left: 0; padding-right: 0; }
          .invoice-item-remove { display: none !important; }
          .invoice-screen-textarea { display: none !important; }
          .invoice-print-text { display: block !important; }
          .invoice-description-print { font-size: 8px; line-height: 1.2; }
          .invoice-terms-print { font-size: 7.5px; line-height: 1.1; }
          .invoice-remarks-print { font-size: 8px; line-height: 1.2; }
          .invoice-table tr { break-inside: avoid; }
          .invoice-table th { padding: 3px; font-size: 8px; }
          .invoice-cell { padding: 1px 3px; }
        }
      `}</style>

      <div className="invoice-toolbar mx-auto mb-3 flex max-w-[960px] flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">Guest Invoices</h1>
          <p className="mt-1 text-sm text-slate-600">Create, save, print, or email a guest invoice.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => { setInvoice(createEmptyInvoice()); setSelectedSavedId(""); }}>
            <FilePlus2 /> New invoice
          </Button>
          <Button variant="outline" onClick={saveInvoice} disabled={saving}>
            {saving ? <Loader2 className="animate-spin" /> : <Save />} Save invoice
          </Button>
          <Button variant="outline" onClick={handlePrint}>
            <Printer /> Print / Save PDF
          </Button>
          <Button onClick={openEmailDialog}>
            <Mail /> Email invoice
          </Button>
        </div>
        <div className="grid w-full gap-3 rounded-lg border border-slate-200 bg-white p-3 md:grid-cols-2">
          <label className="text-sm font-medium text-slate-700">Saved invoices
            <select value={selectedSavedId} onChange={(event) => {
              const selected = savedInvoices.find((entry) => entry.id === event.target.value);
              if (selected) { setInvoice(selected); setSelectedSavedId(selected.id); }
            }} className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2">
              <option value="">Current draft</option>
              {savedInvoices.map((entry) => <option key={entry.id} value={entry.id}>{entry.invoiceNumber || "Unnumbered"} — {entry.customerName || "Unnamed customer"}</option>)}
            </select>
          </label>
          <label className="text-sm font-medium text-slate-700">Prefill from tour
            <select value={invoice.tourId} onChange={(event) => handleTourSelect(event.target.value)} className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2">
              <option value="">Choose a tour (optional)</option>
              {tours.map((tour) => <option key={tour.id} value={tour.id}>{tour.invoice} — {tourCustomerName(tour)} · {tour.start_date}</option>)}
            </select>
          </label>
        </div>
      </div>

      {loading ? <div className="mx-auto max-w-[960px] rounded-lg bg-white p-8 text-center text-slate-500">Loading invoice data…</div> : (
        <article id="invoice-paper" className="invoice-paper">
          <div className="invoice-head grid grid-cols-[1fr_1fr] gap-4">
            <div className="flex items-start gap-3">
              <svg viewBox="0 0 72 72" className="mt-1 h-[56px] w-[56px] shrink-0" aria-label="Tour company logo">
                <circle cx="53" cy="15" r="8" fill="#e3b957" />
                <path d="M4 54 23 25l9 14 10-18 25 33v6H4z" fill="#dce9df" stroke="#5c795f" strokeWidth="2" />
                <path d="m16 54 13-19 9 13 7-10 16 16z" fill="#789773" />
                <path d="M13 62h49M18 58c9-4 13 6 22 1s12-1 18 2" fill="none" stroke="#bd9a43" strokeLinecap="round" strokeWidth="2.5" />
              </svg>
              <div className="min-w-0 flex-1">
                <input aria-label="Company name" value={invoice.companyName} onChange={(event) => updateInvoice("companyName", event.target.value)} className="invoice-field !p-0 text-xl font-extrabold tracking-tight" />
                <input aria-label="Company address" value={invoice.companyAddress} onChange={(event) => updateInvoice("companyAddress", event.target.value)} className="invoice-field !p-0 text-xs" />
                <input aria-label="Company phone numbers" value={invoice.companyPhones} onChange={(event) => updateInvoice("companyPhones", event.target.value)} className="invoice-field !p-0 text-xs" />
                <input aria-label="Company email" value={invoice.companyEmail} onChange={(event) => updateInvoice("companyEmail", event.target.value)} className="invoice-field !p-0 text-xs" />
                <div className="mt-1 flex items-center gap-1 text-[9px] font-semibold">GST No.: <input aria-label="GST number" value={invoice.gstNumber} onChange={(event) => updateInvoice("gstNumber", event.target.value)} className="invoice-field !p-0" /></div>
              </div>
            </div>
            <div className="grid grid-cols-[105px_1fr] self-start border border-slate-600 text-xs">
              {([
                ["Invoice Date", "invoiceDate", "date"],
                ["Invoice #", "invoiceNumber", "text"],
                ["Your Ref", "yourRef", "text"],
                ["O/Rep", "orderRep", "text"],
                ["O/Ref", "orderRef", "text"],
              ] as const).map(([label, key, type]) => (
                <div key={key} className="contents">
                  <strong className="border-b border-r border-slate-600 px-2 py-1">{label}:</strong>
                  <input type={type} value={invoice[key]} onChange={(event) => updateInvoice(key, event.target.value)} className="invoice-field border-b border-slate-600 px-2 py-1" />
                </div>
              ))}
            </div>
          </div>

          <section className="mt-2">
            <h2 className="text-base font-extrabold uppercase">Bill To:</h2>
            <input value={invoice.customerName} onChange={(event) => updateInvoice("customerName", event.target.value)} placeholder="Customer name" className="invoice-field !p-0 text-sm font-bold uppercase" />
            <input type="email" value={invoice.customerEmail} onChange={(event) => updateInvoice("customerEmail", event.target.value)} placeholder="Customer email (optional)" className="invoice-field !p-0 text-xs text-slate-600" />
          </section>

          <table className="invoice-table mt-2">
            <thead>
              <tr><th colSpan={2}>Description</th><th colSpan={2}>Period of Tour</th></tr>
              <tr><th colSpan={2} className="!bg-white">Details</th><th className="!bg-white">Date of Begin</th><th className="!bg-white">Date of End</th></tr>
            </thead>
            <tbody>
              <tr>
                <td colSpan={2} className="invoice-cell h-[56px] align-top"><textarea value={invoice.description} onChange={(event) => updateInvoice("description", event.target.value)} className="invoice-field invoice-screen-textarea h-full resize-y align-top" placeholder="Tour description, package, guest count, and inclusions" /><div className="invoice-print-text invoice-description-print">{invoice.description}</div></td>
                <td className="invoice-cell text-center"><input type="date" value={invoice.periodStart} onChange={(event) => updateInvoice("periodStart", event.target.value)} className="invoice-field text-center text-[11px]" /></td>
                <td className="invoice-cell text-center"><input type="date" value={invoice.periodEnd} onChange={(event) => updateInvoice("periodEnd", event.target.value)} className="invoice-field text-center text-[11px]" /></td>
              </tr>
            </tbody>
          </table>

          <table className="invoice-table mt-2">
            <thead><tr><th colSpan={2}>Items</th><th>Unit</th><th>Price</th><th>Discount</th><th>Net Amount (CAD)</th></tr></thead>
            <tbody>
              {invoice.items.map((item) => {
                const net = (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0) - (Number(item.discount) || 0);
                return <tr key={item.id}>
                  <td colSpan={2} className="invoice-cell"><input value={item.description} onChange={(event) => updateItem(item.id, "description", event.target.value)} className="invoice-field text-xs" placeholder="Item description" /></td>
                  <td className="invoice-cell"><input type="number" min="0" value={item.quantity} onChange={(event) => updateItem(item.id, "quantity", Number(event.target.value))} className="invoice-field text-center text-xs" /></td>
                  <td className="invoice-cell"><input type="number" min="0" step="0.01" value={item.unitPrice} onChange={(event) => updateItem(item.id, "unitPrice", Number(event.target.value))} className="invoice-field text-right text-xs" /></td>
                  <td className="invoice-cell"><input type="number" min="0" step="0.01" value={item.discount} onChange={(event) => updateItem(item.id, "discount", Number(event.target.value))} className="invoice-field text-right text-xs" /></td>
                  <td className="invoice-cell text-right text-xs">{currency(net)} <button type="button" aria-label="Remove item" onClick={() => removeItem(item.id)} className="invoice-item-remove ml-1 text-slate-400 hover:text-red-600"><Trash2 size={13} /></button></td>
                </tr>;
              })}
              {Array.from({ length: Math.max(0, 3 - invoice.items.length) }).map((_, index) => <tr key={`blank-${index}`} className="h-4"><td colSpan={2} className="invoice-cell" /><td className="invoice-cell" /><td className="invoice-cell" /><td className="invoice-cell" /><td className="invoice-cell" /></tr>)}
              <tr>
                <td colSpan={2} className="invoice-cell"><Button type="button" variant="ghost" size="sm" className="no-print h-7 px-2 text-xs" onClick={addItem}><Plus size={14} /> Add line item</Button></td>
                <td colSpan={2} className="invoice-cell" /><td className="invoice-cell" /><td className="invoice-cell" />
              </tr>
            </tbody>
          </table>

          <div className="mt-0 grid grid-cols-[1.35fr_1fr]">
            <label className="border border-slate-600 p-1 text-[9px] font-bold">Remarks:
              <textarea value={invoice.remarks} onChange={(event) => updateInvoice("remarks", event.target.value)} className="invoice-field invoice-screen-textarea invoice-remarks mt-1 h-[42px] resize-y align-top font-normal" /><div className="invoice-print-text invoice-remarks-print mt-1">{invoice.remarks}</div>
            </label>
            <table className="invoice-table">
              <tbody>
                <tr className="invoice-total-row"><td>Sub Total</td><td className="w-[38%] text-right">{currency(subtotal)}</td></tr>
                <tr className="invoice-total-row"><td>GST (CAD)</td><td className="text-right"><input type="number" min="0" step="0.01" value={invoice.gst} onChange={(event) => updateInvoice("gst", Number(event.target.value))} className="invoice-field text-right" /></td></tr>
                <tr className="invoice-total-row"><td>Payment / Credit (CAD)</td><td className="bg-yellow-200 text-right"><input type="number" min="0" step="0.01" value={invoice.paymentCredit} onChange={(event) => updateInvoice("paymentCredit", Number(event.target.value))} className="invoice-field text-right" /></td></tr>
                <tr className="invoice-total-row"><td>Balance Due</td><td className="bg-lime-500 text-right">{currency(balanceDue)}</td></tr>
              </tbody>
            </table>
          </div>

          <label className="mt-1 block text-[8px] leading-[1.15] text-slate-700">Booking Payment Policy & Terms:
            <textarea value={invoice.terms} onChange={(event) => updateInvoice("terms", event.target.value)} className="invoice-field invoice-screen-textarea invoice-terms mt-1 h-[92px] min-h-[92px] resize-y whitespace-pre-wrap text-[8px] leading-[1.15]" /><div className="invoice-print-text invoice-terms-print mt-1">{invoice.terms}</div>
          </label>
        </article>
      )}

      <Dialog open={emailOpen} onOpenChange={setEmailOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Email invoice</DialogTitle>
            <DialogDescription>Send this invoice to the customer, staff, or both.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <label className="block text-sm font-medium">Customer or other email addresses
              <Input className="mt-1" type="text" value={recipientInput} onChange={(event) => setRecipientInput(event.target.value)} placeholder="customer@example.com; another@example.com" />
            </label>
            <div>
              <p className="mb-2 text-sm font-medium">Staff recipients</p>
              <div className="max-h-48 space-y-2 overflow-y-auto rounded-md border p-3">
                {staff.length ? staff.map((person) => <label key={person.id} className="flex cursor-pointer items-center gap-2 text-sm">
                  <input type="checkbox" checked={selectedStaff.includes(person.id)} onChange={(event) => setSelectedStaff((current) => event.target.checked ? [...current, person.id] : current.filter((id) => id !== person.id))} />
                  <span>{person.name} <span className="text-slate-500">({person.email})</span></span>
                </label>) : <p className="text-sm text-slate-500">No staff email addresses available.</p>}
              </div>
            </div>
            <p className="rounded-md bg-blue-50 p-3 text-xs text-blue-900">The invoice is saved before sending. It will be sent as a formatted email; use Print / Save PDF to create a PDF copy.</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEmailOpen(false)} disabled={sending}>Cancel</Button>
            <Button onClick={sendInvoice} disabled={sending}>{sending ? <Loader2 className="animate-spin" /> : <Mail />} Send invoice</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}
