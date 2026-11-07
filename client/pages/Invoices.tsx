import { useEffect, useMemo, useState } from "react";
import { CalendarDays, FilePlus2, Loader2, Mail, Plus, Printer, Save, Search, Trash2, UserRound } from "lucide-react";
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
  const [tourSearch, setTourSearch] = useState("");
  const [savedSearch, setSavedSearch] = useState("");
  const [deleteInvoiceId, setDeleteInvoiceId] = useState("");
  const [deleting, setDeleting] = useState(false);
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
  const matchingTours = tours.filter((tour) =>
    `${tourCustomerName(tour)} ${tour.email || ""} ${tour.invoice || ""} ${tour.start_date || ""} ${tour.name || ""}`
      .toLowerCase().includes(tourSearch.trim().toLowerCase()),
  ).slice(0, 6);
  const matchingInvoices = savedInvoices.filter((entry) =>
    `${entry.invoiceNumber} ${entry.customerName} ${entry.customerEmail} ${entry.description}`
      .toLowerCase().includes(savedSearch.trim().toLowerCase()),
  );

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

  const deleteSavedInvoice = async () => {
    if (!deleteInvoiceId) return;
    setDeleting(true);
    try {
      const response = await fetch(`/api/invoices/${encodeURIComponent(deleteInvoiceId)}`, {
        method: "DELETE",
        headers: sessionHeaders(),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not delete invoice");
      setSavedInvoices((current) => current.filter((entry) => entry.id !== deleteInvoiceId));
      if (selectedSavedId === deleteInvoiceId) {
        setInvoice(createEmptyInvoice());
        setSelectedSavedId("");
      }
      toast.success("Invoice deleted");
      setDeleteInvoiceId("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete invoice");
    } finally {
      setDeleting(false);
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

  const createInvoicePdf = async () => {
    const paper = document.getElementById("invoice-paper");
    if (!paper) throw new Error("Invoice is not ready to export");
    const { default: html2canvas } = await import("html2canvas");
    const canvas = await html2canvas(paper, {
      backgroundColor: "#ffffff",
      scale: 2,
      useCORS: true,
      windowWidth: 1000,
      onclone: (clonedDocument) => {
        const clonedPaper = clonedDocument.getElementById("invoice-paper");
        if (!clonedPaper) return;
        clonedPaper.style.width = "960px";
        clonedPaper.style.padding = "12px 20px";
        clonedPaper.style.boxShadow = "none";
        clonedPaper.querySelectorAll<HTMLElement>(".invoice-screen-textarea").forEach((element) => {
          element.style.display = "none";
        });
        clonedPaper.querySelectorAll<HTMLElement>(".invoice-print-text").forEach((element) => {
          element.style.display = "block";
          element.style.whiteSpace = "pre-wrap";
        });
        clonedPaper.querySelectorAll<HTMLElement>(".invoice-item-remove, .no-print").forEach((element) => {
          element.style.display = "none";
        });
        clonedPaper.querySelectorAll<HTMLElement>(".invoice-field").forEach((element) => {
          element.style.borderColor = "transparent";
          element.style.background = "transparent";
          element.style.paddingLeft = "0";
          element.style.paddingRight = "0";
        });
      },
    });

    const imageBlob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Could not encode invoice image")), "image/jpeg", 0.92));
    const imageBytes = new Uint8Array(await imageBlob.arrayBuffer());
    const pageWidth = 612;
    const pageHeight = 792;
    const margin = 14;
    const ratio = Math.min((pageWidth - margin * 2) / canvas.width, (pageHeight - margin * 2) / canvas.height);
    const width = canvas.width * ratio;
    const height = canvas.height * ratio;
    const x = (pageWidth - width) / 2;
    const y = margin;
    const encoder = new TextEncoder();
    const imageHeader = encoder.encode(`<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${imageBytes.length} >>\nstream\n`);
    const imageFooter = encoder.encode("\nendstream");
    const imageObject = new Uint8Array(imageHeader.length + imageBytes.length + imageFooter.length);
    imageObject.set(imageHeader);
    imageObject.set(imageBytes, imageHeader.length);
    imageObject.set(imageFooter, imageHeader.length + imageBytes.length);
    const content = `q ${width} 0 0 ${height} ${x} ${pageHeight - y - height} cm /Im0 Do Q`;
    const objects: (string | Uint8Array)[] = [
      "<< /Type /Catalog /Pages 2 0 R >>",
      "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`,
      imageObject,
      `<< /Length ${encoder.encode(content).length} >>\nstream\n${content}\nendstream`,
    ];
    const chunks: Uint8Array[] = [encoder.encode("%PDF-1.4\n")];
    const offsets = [0];
    let length = chunks[0].length;
    objects.forEach((content, index) => {
      offsets.push(length);
      const header = encoder.encode(`${index + 1} 0 obj\n`);
      const body = typeof content === "string" ? encoder.encode(content) : content;
      const footer = encoder.encode("\nendobj\n");
      chunks.push(header, body, footer);
      length += header.length + body.length + footer.length;
    });
    const xrefOffset = length;
    let xref = `xref\n0 ${offsets.length}\n0000000000 65535 f \n`;
    offsets.slice(1).forEach((offset) => { xref += `${String(offset).padStart(10, "0")} 00000 n \n`; });
    xref += `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
    chunks.push(encoder.encode(xref));
    return new Blob(chunks as BlobPart[], { type: "application/pdf" });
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
      const pdfBlob = await createInvoicePdf();
      if (pdfBlob.size > 6 * 1024 * 1024) throw new Error("Invoice PDF exceeds the 6 MB email attachment limit");
      const pdfDataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(",")[1]);
        reader.onerror = () => reject(reader.error || new Error("Could not encode invoice PDF"));
        reader.readAsDataURL(pdfBlob);
      });
      const safeName = saved.customerName.trim().replace(/[^a-z0-9-_ ]/gi, "").replace(/\s+/g, "-") || "Guest";
      const safeNumber = saved.invoiceNumber.trim().replace(/[^a-z0-9-_]/gi, "") || "Invoice";
      const response = await fetch("/api/invoices/send", {
        method: "POST",
        headers: sessionHeaders(),
        body: JSON.stringify({ invoiceNumber: saved.invoiceNumber, recipients, pdfBase64: pdfDataUrl, filename: `${safeNumber}-${safeName}.pdf` }),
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

      <div className="invoice-toolbar mx-auto mb-3 max-w-[1100px]">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-3xl font-bold text-slate-900">Guest Invoices</h1>
            <p className="mt-1 text-sm text-slate-600">Assign a scheduled guest, then create or manage their invoice.</p>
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
        </div>
        <div className="grid items-start gap-3 lg:grid-cols-[1fr_1.25fr]">
          <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-3 flex items-center gap-2">
              <UserRound className="h-5 w-5 text-blue-700" />
              <div>
                <h2 className="font-semibold text-slate-900">Assign a guest</h2>
                <p className="text-xs text-slate-500">Find a scheduled guest to fill in their invoice details.</p>
              </div>
            </div>
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input value={tourSearch} onChange={(event) => setTourSearch(event.target.value)} className="pl-9" placeholder="Search guest, email, invoice, or tour" aria-label="Search scheduled guests" />
            </div>
            <div className="mt-2 max-h-56 space-y-2 overflow-y-auto">
              {matchingTours.length ? matchingTours.map((tour) => {
                const assigned = invoice.tourId === tour.id;
                return <div key={tour.id} className={`flex items-center justify-between gap-3 rounded-md border p-3 ${assigned ? "border-blue-300 bg-blue-50" : "border-slate-200"}`}>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">{tourCustomerName(tour) || "Unnamed guest"}</p>
                    <p className="truncate text-xs text-slate-600">{tour.invoice || "No invoice #"} · {tour.name || "Tour"}</p>
                    <p className="mt-1 flex items-center gap-1 text-xs text-slate-500"><CalendarDays className="h-3 w-3" />{tour.start_date || "Date not set"} · {tour.pax || 1} guest{tour.pax === 1 ? "" : "s"}{tour.email ? ` · ${tour.email}` : ""}</p>
                  </div>
                  <Button size="sm" variant={assigned ? "secondary" : "outline"} onClick={() => handleTourSelect(tour.id)}>{assigned ? "Assigned" : "Assign"}</Button>
                </div>;
              }) : <p className="rounded-md bg-slate-50 p-3 text-sm text-slate-500">No matching scheduled guests found.</p>}
            </div>
          </section>

          <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <h2 className="font-semibold text-slate-900">Saved invoices <span className="ml-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">{savedInvoices.length}</span></h2>
                <p className="text-xs text-slate-500">Open one to continue editing, or remove an invoice you no longer need.</p>
              </div>
            </div>
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input value={savedSearch} onChange={(event) => setSavedSearch(event.target.value)} className="pl-9" placeholder="Search invoice number, guest, email, or tour" aria-label="Search saved invoices" />
            </div>
            <div className="mt-2 max-h-56 space-y-2 overflow-y-auto">
              {matchingInvoices.length ? matchingInvoices.map((entry) => {
                const active = selectedSavedId === entry.id;
                return <div key={entry.id} className={`flex items-center justify-between gap-3 rounded-md border p-3 ${active ? "border-emerald-300 bg-emerald-50" : "border-slate-200"}`}>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">{entry.customerName || "Unnamed customer"}</p>
                    <p className="truncate text-xs text-slate-600">Invoice {entry.invoiceNumber || "Unnumbered"}{entry.description ? ` · ${entry.description}` : ""}</p>
                    <p className="text-xs text-slate-500">{entry.invoiceDate || "No invoice date"}{entry.periodStart ? ` · Tour ${entry.periodStart}` : ""}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button size="sm" variant={active ? "secondary" : "outline"} onClick={() => { setInvoice(entry); setSelectedSavedId(entry.id); }}>{active ? "Editing" : "Open / edit"}</Button>
                    <Button size="icon" variant="ghost" aria-label={`Delete invoice ${entry.invoiceNumber || "unnumbered"} for ${entry.customerName || "unnamed customer"}`} onClick={() => setDeleteInvoiceId(entry.id)} className="text-slate-500 hover:text-red-600"><Trash2 className="h-4 w-4" /></Button>
                  </div>
                </div>;
              }) : <p className="rounded-md bg-slate-50 p-3 text-sm text-slate-500">{savedInvoices.length ? "No invoices match that search." : "No saved invoices yet. Save an invoice and it will appear here."}</p>}
            </div>
          </section>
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

      <AlertDialog open={Boolean(deleteInvoiceId)} onOpenChange={(open) => { if (!open && !deleting) setDeleteInvoiceId(""); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this saved invoice?</AlertDialogTitle>
            <AlertDialogDescription>This permanently removes the saved invoice for {savedInvoices.find((entry) => entry.id === deleteInvoiceId)?.customerName || "this customer"}. This cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={(event) => { event.preventDefault(); void deleteSavedInvoice(); }} disabled={deleting} className="bg-red-600 text-white hover:bg-red-700">{deleting ? "Deleting…" : "Delete invoice"}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={emailOpen} onOpenChange={setEmailOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Email invoice</DialogTitle>
            <DialogDescription>Send this invoice as a PDF attachment to the customer, staff, or both.</DialogDescription>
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
            <p className="rounded-md bg-blue-50 p-3 text-xs text-blue-900">The invoice is saved before sending, and a PDF copy of the invoice is attached to the email.</p>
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
