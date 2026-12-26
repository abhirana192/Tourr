import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, CreditCard, FilePlus2, Home, Loader2, Mail, Plus, Printer, Save, Search, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import {
  getTourPackageDisplayName,
  getTourPackageRoomPrice,
  isTourPackageRoomAllocationValid,
  TOUR_PACKAGE_ACCOMMODATIONS,
  TOUR_PACKAGES,
  TOUR_PACKAGE_OCCUPANCIES,
  type TourPackageRoom,
} from "@/lib/winterPackages";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InvoiceScheduleDetailsFields, emptyInvoiceTourDetails, type HotelStay, type InvoiceTourDetails } from "@/components/InvoiceScheduleDetailsFields";
import { InvoicePaymentsEditor } from "@/components/InvoicePaymentsEditor";
import { getMealVoucherPurchases, mealVoucherDnr } from "../../shared/mealVouchers";
import { normalizeGroupId } from "../../shared/api";
import { getInvoiceActivityValue, getInvoiceSuggestedPrice, INVOICE_PRICE_CATALOG } from "@/lib/invoicePricing";
import { calculateInvoiceBalanceDue, calculateInvoiceTotalAfterTax, invoicePaymentTotal, type InvoicePayment } from "../../shared/invoicePayments";
import { hasRequiredInvoiceGearSizes, isSizedGearActivity } from "../../shared/invoiceGear";
import { CUSTOMER_TERMS_TEXT } from "../../shared/customerTerms";
import { CustomerTermsPage, ThirdPartyTermsPage, WinterGearTermsPage } from "@/components/CustomerTermsPage";
import { addCustomerTermsPage, addThirdPartyTermsPage, addWinterGearTermsPage } from "@/lib/customerTermsPdf";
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
  kind?: "package" | "included-activity" | "custom";
  activityKey?: string;
  gearSize?: string;
  roomId?: string;
  adjustmentType?: "discount" | "tip";
};

type InvoiceDocument = {
  id: string;
  createdAt?: string;
  updatedAt?: string;
  documentType: "invoice" | "quotation";
  quotationName: string;
  quotationNumber: string;
  status?: "draft" | "sent" | "accepted";
  convertedFromQuotationId?: string;
  convertedToInvoiceId?: string;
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
  customerLastName?: string;
  customerFirstName?: string;
  customerEmail: string;
  customerPhone?: string;
  guestCount: number;
  winterPackageId?: string;
  winterPackageDurationId?: string;
  winterPackageAccommodation?: string;
  winterPackageOccupancyId?: string;
  winterPackageRooms?: TourPackageRoom[];
  winterPackageActivityChoice?: string;
  description: string;
  periodStart: string;
  periodEnd: string;
  items: InvoiceItem[];
  gst: number;
  tips?: number;
  paymentCredit: number;
  payments?: InvoicePayment[];
  remarks: string;
  terms: string;
  tourDetails: InvoiceTourDetails;
};

type Tour = {
  id: string;
  invoice: string;
  reservation_number?: string;
  group_id?: string;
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
  language?: string;
  dnr?: string;
  agent?: string;
  arrival?: string;
  hotel_stays?: string;
  gears?: string;
  snowshoe?: string;
  members?: string;
  remarks?: string;
};

type Staff = { id: string; name: string; email: string; role: string };
type QuotationPreset = { id: string; name: string; document: InvoiceDocument };

const localDate = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

const newId = () => crypto.randomUUID();

const createEmptyInvoice = (documentType: "invoice" | "quotation" = "invoice"): InvoiceDocument => ({
  id: newId(),
  documentType,
  quotationName: "",
  quotationNumber: "",
  status: documentType === "quotation" ? "draft" : undefined,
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
  customerPhone: "",
  guestCount: 1,
  description: "",
  periodStart: "",
  periodEnd: "",
  items: [{ id: newId(), description: "", quantity: 1, unitPrice: 0, discount: 0 }],
  gst: 0,
  paymentCredit: 0,
  payments: [],
  remarks: "",
  tourDetails: emptyInvoiceTourDetails(),
  terms: CUSTOMER_TERMS_TEXT,
});

const currency = (amount: number) =>
  new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" }).format(Number.isFinite(amount) ? amount : 0);

const invoiceItemAmount = (item: InvoiceItem) => {
  if (item.kind === "included-activity") return 0;
  const amount = Math.max(0, Number(item.quantity) || 0) * (Number(item.unitPrice) || 0);
  if (item.adjustmentType === "discount") return -Math.abs(amount);
  if (item.adjustmentType === "tip") return Math.abs(amount);
  return amount - (Number(item.discount) || 0);
};

const invoiceSubtotal = (items: InvoiceItem[]) => items.reduce((sum, item) => sum + invoiceItemAmount(item), 0);

const invoiceTaxableSubtotal = (items: InvoiceItem[]) => items.reduce(
  (sum, item) => item.kind === "included-activity" || item.adjustmentType
    ? sum
    : sum + Math.max(0, Number(item.quantity) || 0) * (Number(item.unitPrice) || 0) - (Number(item.discount) || 0),
  0,
);

const changeValue = (value: unknown) => {
  const text = (typeof value === "object" && value !== null ? JSON.stringify(value) : String(value ?? "")).replace(/\\s+/g, " ").trim();
  if (!text) return "(blank)";
  return text.length > 80 ? `${text.slice(0, 77)}…` : text;
};

const invoiceChangeSummary = (previous: InvoiceDocument, current: InvoiceDocument) => {
  const changes: string[] = [];
  const basicFields: Array<[keyof InvoiceDocument, string]> = [
    ["quotationNumber", "Quotation number"], ["invoiceNumber", "Invoice number"],
    ["invoiceDate", "Document date"], ["yourRef", "Your reference"], ["orderRep", "Order representative"], ["orderRef", "Order reference"],
    ["companyName", "Company name"], ["companyAddress", "Company address"], ["companyPhones", "Company phones"], ["companyEmail", "Company email"], ["gstNumber", "GST number"],
    ["customerName", "Guest name"], ["customerLastName", "Last name"], ["customerFirstName", "First name"], ["customerEmail", "Guest email"], ["customerPhone", "Guest phone"], ["guestCount", "Guest count"],
    ["winterPackageId", "Tour package"], ["winterPackageDurationId", "Package duration"], ["winterPackageAccommodation", "Package accommodation"], ["winterPackageOccupancyId", "Occupancy"], ["winterPackageRooms", "Room allocation"], ["winterPackageActivityChoice", "Included activity"],
    ["description", "Tour description"], ["periodStart", "Arrival date"], ["periodEnd", "Departure date"], ["gst", "Tax amount"], ["paymentCredit", "Prior credit"],
    ["remarks", "Invoice remarks"], ["terms", "Terms and conditions"], ["status", "Document status"],
  ];
  for (const [key, label] of basicFields) {
    const previousValue = previous[key];
    const currentValue = current[key];
    if (previousValue !== currentValue) changes.push(`${label}: ${changeValue(previousValue)} → ${changeValue(currentValue)}`);
  }

  const previousItems = new Map(previous.items.map((item) => [item.id, item]));
  const currentItems = new Map(current.items.map((item) => [item.id, item]));
  const matchedPreviousItems = new Set<string>();
  const previousPackageItem = previous.items.find((item) => item.kind === "package");
  for (const [id, item] of currentItems) {
    const old = previousItems.get(id) || (item.kind === "package" ? previousPackageItem : undefined);
    const name = item.description.trim() || "Unnamed activity";
    if (!old) {
      if (item.kind === "custom" || item.description.trim() || item.unitPrice !== 0 || item.discount !== 0) changes.push(`Activity added: ${name}`);
      continue;
    }
    matchedPreviousItems.add(old.id);
    if (old.description !== item.description) changes.push(`Activity changed: ${changeValue(old.description)} → ${changeValue(item.description)}`);
    if (old.quantity !== item.quantity) changes.push(`${name} quantity: ${old.quantity} → ${item.quantity}`);
    if (old.unitPrice !== item.unitPrice) changes.push(`${name} price: ${currency(old.unitPrice)} → ${currency(item.unitPrice)}`);
    if (old.discount !== item.discount) changes.push(`${name} discount: ${currency(old.discount)} → ${currency(item.discount)}`);
    if (old.gearSize !== item.gearSize) changes.push(`${name} gear sizes updated`);
  }
  for (const [id, item] of previousItems) {
    if (!matchedPreviousItems.has(id) && (item.kind === "custom" || item.description.trim() || item.unitPrice !== 0 || item.discount !== 0)) {
      changes.push(`Activity removed: ${item.description.trim() || "Unnamed activity"}`);
    }
  }

  const previousPayments = new Map((previous.payments || []).map((payment) => [payment.id, payment]));
  const currentPayments = new Map((current.payments || []).map((payment) => [payment.id, payment]));
  const describePayment = (payment: InvoicePayment) => `${Number(payment.amount) < 0 ? "Refund" : "Payment"} ${currency(Math.abs(Number(payment.amount) || 0))}`;
  for (const [id, payment] of currentPayments) {
    const old = previousPayments.get(id);
    if (!old) {
      changes.push(`Entry added: ${describePayment(payment)} · ${payment.date} · ${payment.method === "Other" ? payment.otherMethod || "Other" : payment.method}`);
      continue;
    }
    if (old.amount !== payment.amount) changes.push(`Payment/refund amount: ${describePayment(old)} → ${describePayment(payment)}`);
    if (old.date !== payment.date) changes.push(`Payment/refund date: ${changeValue(old.date)} → ${changeValue(payment.date)}`);
    const oldMethod = old.method === "Other" ? old.otherMethod || "Other" : old.method;
    const newMethod = payment.method === "Other" ? payment.otherMethod || "Other" : payment.method;
    if (oldMethod !== newMethod) changes.push(`Payment/refund method: ${changeValue(oldMethod)} → ${changeValue(newMethod)}`);
    if ((old.remarks || "") !== (payment.remarks || "")) changes.push(`Payment/refund remarks: ${changeValue(old.remarks)} → ${changeValue(payment.remarks)}`);
    const oldReceipts = (old.receipts || []).map((receipt) => receipt.name).sort();
    const newReceipts = (payment.receipts || []).map((receipt) => receipt.name).sort();
    if (oldReceipts.join("\\n") !== newReceipts.join("\\n")) changes.push(`Receipts changed for ${describePayment(payment)}`);
  }
  for (const [id, payment] of previousPayments) {
    if (!currentPayments.has(id)) changes.push(`Entry removed: ${describePayment(payment)} · ${payment.date}`);
  }

  const previousDetails = { ...emptyInvoiceTourDetails(), ...previous.tourDetails };
  const currentDetails = { ...emptyInvoiceTourDetails(), ...current.tourDetails };
  const detailLabels: Partial<Record<keyof InvoiceTourDetails, string>> = {
    language: "Schedule language", groupId: "Schedule group ID", groupTourIds: "Group Tour attachments", dnr: "DNR", agent: "Agent",
    arrivalDate: "Arrival flight date", arrivalTime: "Arrival time", arrivalFlight: "Arrival flight number",
    departureDate: "Departure flight date", departureTime: "Departure time", departureFlight: "Departure flight number",
    accommodation: "Default hotel", gears: "Gears", snowshoe: "Snowshoe", remarks: "Schedule remarks",
  };
  for (const [key, label] of Object.entries(detailLabels) as Array<[keyof InvoiceTourDetails, string]>) {
    const previousValue = previousDetails[key];
    const currentValue = currentDetails[key];
    const unchanged = key === "groupTourIds"
      ? JSON.stringify(previousValue) === JSON.stringify(currentValue)
      : previousValue === currentValue;
    if (!unchanged) changes.push(`${label}: ${changeValue(previousValue)} → ${changeValue(currentValue)}`);
  }
  const previousHotels = new Map(previousDetails.hotelStays.map((stay) => [stay.date, stay.hotel]));
  const currentHotels = new Map(currentDetails.hotelStays.map((stay) => [stay.date, stay.hotel]));
  for (const [date, hotel] of currentHotels) {
    if (!previousHotels.has(date)) changes.push(`Hotel added for ${date}: ${changeValue(hotel)}`);
    else if (previousHotels.get(date) !== hotel) changes.push(`Hotel for ${date}: ${changeValue(previousHotels.get(date))} → ${changeValue(hotel)}`);
  }
  for (const date of previousHotels.keys()) {
    if (!currentHotels.has(date)) changes.push(`Hotel removed for ${date}`);
  }
  currentDetails.members.forEach((member, index) => {
    const old = previousDetails.members[index] || "";
    if (old !== member) changes.push(`Guest ${index + 2} name: ${changeValue(old)} → ${changeValue(member)}`);
  });
  previousDetails.members.slice(currentDetails.members.length).forEach((member, index) => {
    if (member) changes.push(`Guest ${currentDetails.members.length + index + 2} removed: ${changeValue(member)}`);
  });

  return changes;
};

const INVOICE_ACTIVITY_OPTIONS = Array.from(new Map([
  ...TOUR_PACKAGES.flatMap((tourPackage) => [...tourPackage.activities, ...(tourPackage.activityAlternatives || [])]),
  "Snowmobile",
  "Cameron Fall Hiking",
  "Ice Lake Tour",
  "Aurora Village",
  "B - Breakfast",
  "Y - Dinner",
  "MP - 2 Breakfast + 2 Dinner",
].map((activity) => [activity.trim().toLowerCase(), activity])).values());
const PRICED_ACTIVITY_OPTIONS = INVOICE_PRICE_CATALOG.map((entry) => ({
  ...entry,
  value: getInvoiceActivityValue(entry),
}));
const PRICED_ACTIVITY_VALUES = new Set(PRICED_ACTIVITY_OPTIONS.flatMap((option) => [option.value.toLowerCase(), option.description.toLowerCase()]));
const PRICED_RENTAL_OPTIONS = PRICED_ACTIVITY_OPTIONS.filter((option) => /^(Winter Gear|Parka|Snow Pants|Mittens|Winter Boots|Tripod)/i.test(option.description));
const PRICED_TOUR_OPTIONS = PRICED_ACTIVITY_OPTIONS.filter((option) => !PRICED_RENTAL_OPTIONS.includes(option));
const TOUR_ACTIVITY_OPTIONS = INVOICE_ACTIVITY_OPTIONS
  .filter((activity) => !/^(B|Y|MP)\s*-\s/i.test(activity) && !PRICED_ACTIVITY_VALUES.has(activity.toLowerCase()))
  .sort((a, b) => a.localeCompare(b));
const MEAL_VOUCHER_ACTIVITY_OPTIONS = INVOICE_ACTIVITY_OPTIONS
  .filter((activity) => /^(B|Y|MP)\s*-\s/i.test(activity))
  .sort((a, b) => a.localeCompare(b));
const PACKAGE_INCLUDED_WINTER_GEAR = "Winter Gear – Full Set";
const CUSTOM_ACTIVITY_VALUE = "__custom_activity__";
const DISCOUNT_ACTIVITY_VALUE = "__discount_activity__";
const TIP_ACTIVITY_VALUE = "__tip_activity__";

const invoiceTax = (items: InvoiceItem[]) => Math.round(Math.max(0, invoiceTaxableSubtotal(items)) * 0.05 * 100) / 100;

const packageRoomItems = (
  rooms: TourPackageRoom[],
  packageTitle: string,
  durationLabel: string,
  accommodation: string,
  packageId: string,
  durationId: string,
  existingItems: InvoiceItem[],
  pax: number,
): InvoiceItem[] => accommodation === "No Accommodation"
  ? [{
      ...existingItems.find((item) => item.kind === "package"),
      id: existingItems.find((item) => item.kind === "package")?.id || newId(),
      roomId: undefined,
      description: `${packageTitle} · ${durationLabel} · ${accommodation}`,
      quantity: pax,
      unitPrice: getTourPackageRoomPrice(packageId, durationId, 1, accommodation),
      discount: 0,
      kind: "package",
    }]
  : rooms.map((room, index) => {
      const occupancy = TOUR_PACKAGE_OCCUPANCIES[room.guestCount - 1];
      const existing = existingItems.find((item) => item.kind === "package" && item.roomId === room.id);
      return {
        ...existing,
        id: room.id,
        roomId: room.id,
        description: `${packageTitle} · ${durationLabel} · ${accommodation} · Room ${index + 1} · ${occupancy?.label || ""}`,
        quantity: room.guestCount,
        unitPrice: getTourPackageRoomPrice(packageId, durationId, room.guestCount, accommodation),
        discount: 0,
        kind: "package",
      };
    });

const normalizeInvoiceAdjustments = (document: InvoiceDocument): InvoiceDocument => {
  const sourceItems = Array.isArray(document.items) ? document.items : [];
  const items = sourceItems.map((item) => ({ ...item, discount: 0 }));
  const legacyDiscount = sourceItems.reduce((sum, item) => sum + (Number(item.discount) || 0), 0);
  const legacyTips = Math.max(0, Number(document.tips) || 0);
  if (legacyDiscount > 0) items.push({ id: newId(), description: "Discount", quantity: 1, unitPrice: legacyDiscount, discount: 0, kind: "custom", activityKey: DISCOUNT_ACTIVITY_VALUE, adjustmentType: "discount" });
  if (legacyTips > 0) items.push({ id: newId(), description: "Tip", quantity: 1, unitPrice: legacyTips, discount: 0, kind: "custom", activityKey: TIP_ACTIVITY_VALUE, adjustmentType: "tip" });
  return { ...document, items, tips: 0 };
};

const invoiceNumberValue = (input: HTMLInputElement) => {
  const normalized = input.value.replace(/^0+(?=[1-9])/, "");
  if (normalized !== input.value) input.value = normalized;
  return Number(normalized) || 0;
};

const tourCustomerName = (tour: Tour) => {
  const leader = `${tour.leader_first_name || ""} ${tour.leader_last_name || ""}`.trim();
  return leader || tour.leader || tour.name || "";
};
const personNameParts = (value: string) => {
  const parts = value.trim().split(/\s+/).filter(Boolean);
  return { firstName: parts[0] || "", lastName: parts.slice(1).join(" ") };
};

const datePart = (value?: string) => value?.split(" | ")[0] || "";
const splitScheduleDetails = (value?: string) => {
  const [date = "", time = "", flight = ""] = (value || "").split(" | ");
  return { date, time, flight };
};
const overnightDates = (arrival: string, departure: string) => {
  if (!arrival || !departure || departure <= arrival) return [];
  const dates: string[] = [];
  const current = new Date(`${arrival}T00:00:00Z`);
  const last = new Date(`${departure}T00:00:00Z`);
  while (current < last) {
    dates.push(current.toISOString().slice(0, 10));
    current.setUTCDate(current.getUTCDate() + 1);
  }
  return dates;
};
const tourDetailsFromTour = (tour?: Tour | null): InvoiceTourDetails => {
  const details = emptyInvoiceTourDetails();
  if (!tour) return details;
  const arrival = splitScheduleDetails(tour.arrival);
  const departure = splitScheduleDetails(tour.departure);
  let hotelStays: HotelStay[] = [];
  let members: string[] = [];
  try {
    const parsed = JSON.parse(tour.hotel_stays || "[]");
    if (Array.isArray(parsed)) hotelStays = parsed.filter((stay): stay is HotelStay => Boolean(stay && typeof stay.date === "string" && typeof stay.hotel === "string"));
  } catch {}
  try {
    const parsed = JSON.parse(tour.members || "[]");
    if (Array.isArray(parsed)) members = parsed.filter((member): member is string => typeof member === "string");
  } catch {}
  const accommodation = tour.accommodation || "";
  if (!hotelStays.length && accommodation) {
    hotelStays = overnightDates(arrival.date || tour.start_date || "", departure.date || datePart(tour.departure)).map((date) => ({ date, hotel: accommodation }));
  }
  return {
    ...details,
    language: tour.language || "English",
    groupId: tour.group_id || "",
    dnr: tour.dnr || "",
    agent: tour.agent || "",
    arrivalDate: arrival.date || tour.start_date || "",
    arrivalTime: arrival.time,
    arrivalFlight: arrival.flight,
    departureDate: departure.date || datePart(tour.departure),
    departureTime: departure.time,
    departureFlight: departure.flight,
    accommodation: tour.accommodation || "",
    hotelStays,
    gears: tour.gears || "",
    snowshoe: tour.snowshoe || "",
    members,
    remarks: tour.remarks || "",
  };
};

const withGuestCount = (description: string, guestCount: number) => {
  const lines = description.split(/\r?\n/).filter((line) => !/^Guests:\s*/i.test(line));
  const details = lines.map((line) => line.replace(/^\d+\s+guests?\s+—\s*/i, "")).join("\n").trimEnd();
  return `${details}${details ? "\n" : ""}Guests: ${guestCount}`;
};

const searchableDocumentDates = (document: InvoiceDocument) => [
  document.invoiceDate,
  document.createdAt,
  document.updatedAt,
  document.periodStart,
  document.periodEnd,
].filter((value): value is string => Boolean(value)).map((value) => {
  const match = value.slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return value;
  const [, year, month, day] = match;
  return `${year}-${month}-${day} ${Number(month)}/${Number(day)}/${year} ${month}/${day}/${year} ${Number(day)}/${Number(month)}/${year} ${day}/${month}/${year}`;
}).join(" ");

const formattedDocumentDate = (value?: string) => {
  if (!value) return "date unavailable";
  const parsed = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleDateString();
};

const packageEndDate = (arrivalDate: string, durationId: string) => {
  const days = Number(durationId.match(/^(\d+)D/)?.[1]);
  if (!arrivalDate || !days) return "";
  const departureDate = new Date(`${arrivalDate}T00:00:00Z`);
  departureDate.setUTCDate(departureDate.getUTCDate() + days - 1);
  return departureDate.toISOString().slice(0, 10);
};

const tourInvoiceNumbers = (tour: Tour, invoices: InvoiceDocument[]) => {
  const customerName = tourCustomerName(tour).trim().toLowerCase();
  const customerEmail = (tour.email || "").trim().toLowerCase();
  return [...new Set([
    tour.invoice,
    ...invoices.filter((entry) => {
      if (entry.documentType === "quotation") return false;
      return entry.tourId === tour.id ||
        (customerEmail && entry.customerEmail.trim().toLowerCase() === customerEmail) ||
        (customerName && entry.customerName.trim().toLowerCase() === customerName);
    }).map((entry) => entry.invoiceNumber),
  ].map((number) => number.trim()).filter(Boolean))];
};

const sessionHeaders = (): HeadersInit => {
  const token = localStorage.getItem("sessionToken");
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
};

export default function Invoices() {
  const [invoice, setInvoice] = useState<InvoiceDocument>(createEmptyInvoice);
  const blankComparisonDocument = useMemo(() => createEmptyInvoice(invoice.documentType), [invoice.documentType]);
  const [documentStarted, setDocumentStarted] = useState(false);
  const [splitCustomerNameFields, setSplitCustomerNameFields] = useState(false);
  const invoicePaperRef = useRef<HTMLElement | null>(null);
  const [editorHighlighted, setEditorHighlighted] = useState(false);
  const [savedInvoices, setSavedInvoices] = useState<InvoiceDocument[]>([]);
  const [invoiceLoadError, setInvoiceLoadError] = useState("");
  const [refreshingInvoices, setRefreshingInvoices] = useState(false);
  const [savedDocumentsDialog, setSavedDocumentsDialog] = useState<"quotations" | "invoices" | null>(null);
  const [allSavedSearch, setAllSavedSearch] = useState("");
  const [allSavedDate, setAllSavedDate] = useState("");
  const [homeSavedType, setHomeSavedType] = useState<"invoice" | "quotation">("invoice");
  const [quotationPresets, setQuotationPresets] = useState<QuotationPreset[]>([]);
  const [workflowOpen, setWorkflowOpen] = useState(false);
  const [workflowStep, setWorkflowStep] = useState<"guest" | "action" | "presets" | "invoices" | "edit" | "preview">("guest");
  const [workflowGuest, setWorkflowGuest] = useState<Tour | null>(null);
  const [workflowIntent, setWorkflowIntent] = useState<"preset" | "library" | "">("");
  const [workflowSelectedPreset, setWorkflowSelectedPreset] = useState<QuotationPreset | null>(null);
  const [presetPreview, setPresetPreview] = useState<QuotationPreset | null>(null);
  const [standalonePresetDraft, setStandalonePresetDraft] = useState(false);
  const [savePresetDialogOpen, setSavePresetDialogOpen] = useState(false);
  const [presetName, setPresetName] = useState("");
  const [editingPresetId, setEditingPresetId] = useState("");
  const [workflowInvoiceMatches, setWorkflowInvoiceMatches] = useState<InvoiceDocument[]>([]);
  const [workflowQuotationMatches, setWorkflowQuotationMatches] = useState<InvoiceDocument[]>([]);
  const [workflowPresetsLoading, setWorkflowPresetsLoading] = useState(false);
  const [workflowPresetPage, setWorkflowPresetPage] = useState(1);
  const [workflowPresetSearch, setWorkflowPresetSearch] = useState("");
  const [workflowPresetResults, setWorkflowPresetResults] = useState<QuotationPreset[]>([]);
  const [workflowPresetTotalCount, setWorkflowPresetTotalCount] = useState(0);
  const [deletePresetId, setDeletePresetId] = useState("");
  const [deletingPreset, setDeletingPreset] = useState(false);
  const [savingPreset, setSavingPreset] = useState(false);
  const [tours, setTours] = useState<Tour[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [selectedSavedId, setSelectedSavedId] = useState("");
  const [selectedGuestId, setSelectedGuestId] = useState("");
  const [readOnlyMode, setReadOnlyMode] = useState(false);
  const [invoiceSaved, setInvoiceSaved] = useState(false);
  const [changeReviewOpen, setChangeReviewOpen] = useState(false);
  const [undoAllChangesOpen, setUndoAllChangesOpen] = useState(false);
  const [leaveWithUnsavedChangesOpen, setLeaveWithUnsavedChangesOpen] = useState(false);
  const [activityPickerOpen, setActivityPickerOpen] = useState(false);
  const [activityEditItemId, setActivityEditItemId] = useState("");
  const [activitySearch, setActivitySearch] = useState("");
  const [activityCategory, setActivityCategory] = useState<"activities" | "rentals" | "vouchers" | "adjustments" | "custom">("activities");
  const [selectedActivityKeys, setSelectedActivityKeys] = useState<string[]>([]);
  const [activityGearSizes, setActivityGearSizes] = useState<Record<string, string>>({});
  const [newActivityKey, setNewActivityKey] = useState("");
  const [customActivityName, setCustomActivityName] = useState("");
  const [tourSearch, setTourSearch] = useState("");
  const [deleteInvoiceId, setDeleteInvoiceId] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);
  const [recipientInput, setRecipientInput] = useState("");
  const [emailMessage, setEmailMessage] = useState("");
  const [selectedStaff, setSelectedStaff] = useState<string[]>([]);
  const [sending, setSending] = useState(false);

  const refreshSavedInvoices = useCallback(async (notify = false) => {
    setRefreshingInvoices(true);
    setInvoiceLoadError("");
    try {
      const response = await fetch("/api/invoices", { headers: sessionHeaders() });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not load saved invoices");
      if (!Array.isArray(result)) throw new Error("Saved invoices returned an invalid response");
      setSavedInvoices(result.map((entry: InvoiceDocument) => normalizeInvoiceAdjustments(entry)));
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not load saved invoices";
      setInvoiceLoadError(message);
      if (notify) toast.error(message);
    } finally {
      setRefreshingInvoices(false);
    }
  }, []);

  useEffect(() => {
    document.title = "Invoices | Tour Manager";
    const load = async () => {
      const invoiceLoad = refreshSavedInvoices();
      const [tourResult, staffResult] = await Promise.allSettled([
        fetch("/api/tours").then((response) => {
          if (!response.ok) throw new Error("Could not load Schedule tours");
          return response.json();
        }),
        fetch("/api/staff").then((response) => {
          if (!response.ok) throw new Error("Could not load staff");
          return response.json();
        }),
      ]);
      if (tourResult.status === "fulfilled") {
        setTours(Array.isArray(tourResult.value) ? tourResult.value.filter((tour: Tour) => !tour.is_cancelled) : []);
      } else {
        toast.error(tourResult.reason instanceof Error ? tourResult.reason.message : "Could not load Schedule tours");
      }
      if (staffResult.status === "fulfilled") {
        setStaff(Array.isArray(staffResult.value) ? staffResult.value : []);
      } else {
        toast.error(staffResult.reason instanceof Error ? staffResult.reason.message : "Could not load staff");
      }
      await invoiceLoad;
      setLoading(false);
    };
    void load();
    return () => { document.title = "Tour Manager"; };
  }, [refreshSavedInvoices]);

  useEffect(() => {
    if (!workflowOpen || workflowStep !== "presets") return;
    let active = true;
    const timer = window.setTimeout(async () => {
      setWorkflowPresetsLoading(true);
      try {
        const query = new URLSearchParams({ search: workflowPresetSearch, page: String(workflowPresetPage), pageSize: "20" });
        const response = await fetch(`/api/quotation-presets?${query}`, { headers: sessionHeaders() });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Could not load quotation presets");
        if (active) {
          setWorkflowPresetResults(Array.isArray(result.presets) ? result.presets : []);
          setWorkflowPresetTotalCount(Number(result.total) || 0);
        }
      } catch (error) {
        if (active) toast.error(error instanceof Error ? error.message : "Could not load quotation presets");
      } finally {
        if (active) setWorkflowPresetsLoading(false);
      }
    }, 200);
    return () => { active = false; window.clearTimeout(timer); };
  }, [workflowOpen, workflowStep, workflowPresetSearch, workflowPresetPage]);

  const subtotal = useMemo(() => invoiceSubtotal(invoice.items), [invoice.items]);
  const taxAmount = useMemo(() => invoiceTax(invoice.items), [invoice.items]);
  const legacyTips = Math.max(0, Number(invoice.tips) || 0);
  const totalAfterTax = calculateInvoiceTotalAfterTax(subtotal, taxAmount, legacyTips);
  const payments = invoice.payments || [];
  const amountPaid = (Number(invoice.paymentCredit) || 0) + invoicePaymentTotal(payments);
  const balanceDue = calculateInvoiceBalanceDue(totalAfterTax, invoice.paymentCredit, payments);
  const billToNameParts = splitCustomerNameFields
    ? { lastName: invoice.customerLastName || "", firstName: invoice.customerFirstName || "" }
    : personNameParts(invoice.customerName);
  const invoiceTourGroupId = invoice.tourDetails?.groupId || "";
  const invoiceTourDetails = {
    ...emptyInvoiceTourDetails(),
    ...invoice.tourDetails,
    groupTourIds: [...new Set([
      ...(invoice.tourDetails?.groupTourIds || []),
      ...tours.filter((tour) => tour.id !== invoice.tourId && invoiceTourGroupId && normalizeGroupId(tour.group_id || "") === normalizeGroupId(invoiceTourGroupId)).map((tour) => tour.id),
    ])],
    dnr: mealVoucherDnr(invoice.tourDetails?.dnr || "", getMealVoucherPurchases(invoice.items)),
  };
  const isQuotation = invoice.documentType === "quotation";
  const documentLabel = isQuotation ? "Quotation" : "Invoice";
  const selectedTourPackage = TOUR_PACKAGES.find((entry) => entry.id === invoice.winterPackageId);
  const formatPackageTitle = (tourPackage: (typeof TOUR_PACKAGES)[number], activityChoice = "") => `${tourPackage.season === "Autumn" ? "Tour Package" : "Winter Package"} #${tourPackage.id} · ${getTourPackageDisplayName(tourPackage, activityChoice)}`;
  const selectedPackageDuration = selectedTourPackage?.durations.find((entry) => entry.id === invoice.winterPackageDurationId);
  const packageIncludesSizedGear = Boolean(selectedTourPackage?.activities.some(isSizedGearActivity));
  const packageGearItem = invoice.items.find((item) => item.kind === "included-activity" && isSizedGearActivity(item.activityKey || item.description));
  const packageGearSizes = packageGearItem?.gearSize?.split(",").map((size) => size.trim()) || [];
  const packageGearGuestCount = Math.max(1, Number(invoice.guestCount) || 1);
  const packageGearSizesValid = !packageIncludesSizedGear || hasRequiredInvoiceGearSizes([{
    activityKey: PACKAGE_INCLUDED_WINTER_GEAR,
    quantity: packageGearGuestCount,
    gearSize: packageGearItem?.gearSize || "",
  }]);
  const packageRooms = invoice.winterPackageRooms || [];
  const packageUsesAccommodation = invoice.winterPackageAccommodation !== "No Accommodation";
  const allocatedPackageGuests = packageRooms.reduce((total, room) => total + (Number(room.guestCount) || 0), 0);
  const packageRoomAllocationValid = !packageUsesAccommodation || isTourPackageRoomAllocationValid(packageRooms, Number(invoice.guestCount) || 0);
  const packageRoomRatesValid = packageUsesAccommodation
    ? packageRooms.every((room) => getTourPackageRoomPrice(invoice.winterPackageId || "", invoice.winterPackageDurationId || "", room.guestCount, invoice.winterPackageAccommodation || "") > 0)
    : getTourPackageRoomPrice(invoice.winterPackageId || "", invoice.winterPackageDurationId || "", 1, invoice.winterPackageAccommodation || "") > 0;
  const packageTotal = packageUsesAccommodation
    ? packageRooms.reduce((sum, room) => sum + getTourPackageRoomPrice(invoice.winterPackageId || "", invoice.winterPackageDurationId || "", room.guestCount, invoice.winterPackageAccommodation || "") * room.guestCount, 0)
    : getTourPackageRoomPrice(invoice.winterPackageId || "", invoice.winterPackageDurationId || "", 1, invoice.winterPackageAccommodation || "") * (Number(invoice.guestCount) || 0);
  const isEditingSavedDocument = Boolean(selectedSavedId && savedInvoices.some((entry) => entry.id === selectedSavedId));
  const savedVersion = savedInvoices.find((entry) => entry.id === invoice.id);
  const pendingChanges = invoiceChangeSummary(savedVersion || blankComparisonDocument, invoice);
  const documentSaved = savedVersion ? pendingChanges.length === 0 : invoiceSaved;
  const documentReference = isQuotation ? invoice.quotationNumber : invoice.invoiceNumber;
  const savedInvoicesByDate = [...savedInvoices].sort((a, b) =>
    (Date.parse(b.updatedAt || b.createdAt || b.invoiceDate) || 0) -
    (Date.parse(a.updatedAt || a.createdAt || a.invoiceDate) || 0),
  );
  const normalizedSearch = tourSearch.trim().toLowerCase();
  const matchingTours = normalizedSearch ? tours.filter((tour) => {
    const guestDocuments = savedInvoices.filter((entry) => entry.tourId === tour.id);
    return `${tourCustomerName(tour)} ${tour.email || ""} ${tour.invoice || ""} ${tour.group_id || ""} ${tour.start_date || ""} ${tour.name || ""} ${guestDocuments.map((entry) => `${entry.invoiceNumber} ${entry.quotationNumber} ${searchableDocumentDates(entry)}`).join(" ")}`
      .toLowerCase().includes(normalizedSearch);
  }).slice(0, 6) : [];
  const matchingInvoices = normalizedSearch ? savedInvoicesByDate.filter((entry) => {
    const linkedTour = tours.find((tour) => tour.id === entry.tourId);
    return `${entry.documentType === "quotation" ? entry.quotationNumber : entry.invoiceNumber} ${entry.customerName} ${entry.customerEmail} ${entry.description} ${entry.status || ""} ${linkedTour?.group_id || ""} ${searchableDocumentDates(entry)}`
      .toLowerCase().includes(normalizedSearch);
  }) : [];
  const normalizedAllSavedSearch = allSavedSearch.trim().toLowerCase();
  const allSavedDocuments = savedInvoicesByDate.filter((entry) => {
    if (allSavedDate && entry.invoiceDate !== allSavedDate) return false;
    if (!normalizedAllSavedSearch) return true;
    const linkedTour = tours.find((tour) => tour.id === entry.tourId);
    return `${entry.customerName} ${entry.quotationNumber} ${entry.invoiceNumber} ${entry.customerEmail} ${entry.description} ${entry.status || ""} ${linkedTour?.group_id || ""}`
      .toLowerCase().includes(normalizedAllSavedSearch);
  });
  const savedQuotations = allSavedDocuments.filter((entry) => entry.documentType === "quotation");
  const savedInvoicesOnly = allSavedDocuments.filter((entry) => entry.documentType === "invoice");
  const canPrintDocument = Boolean(documentSaved && !standalonePresetDraft && !editingPresetId && savedInvoices.some((entry) => entry.id === invoice.id));
  const canEmailDocument = Boolean(canPrintDocument && (isQuotation || tours.some((tour) => tour.id === invoice.tourId)));
  const updateInvoice = <K extends keyof InvoiceDocument>(key: K, value: InvoiceDocument[K]) => {
    if (readOnlyMode) return;
    if (invoice.documentType === "quotation" && invoice.convertedToInvoiceId) {
      toast.error("A converted quotation cannot be changed");
      return;
    }
    setInvoiceSaved(false);
    setInvoice((current) => ({
      ...current,
      [key]: value,
      ...(current.documentType === "quotation" && current.status !== "draft" ? { status: "draft" as const } : {}),
    }));
  };
  const updateItemsAndActivityDescription = (
    items: InvoiceItem[],
    description = invoice.description,
    guestCount = Math.max(1, Number(invoice.guestCount) || 1),
  ) => {
    const activities = [...new Set(items
      .filter((item) => item.kind !== "package" && item.kind !== "included-activity" && !item.adjustmentType)
      .map((item) => item.description.trim())
      .filter(Boolean))];
    const descriptionLines = description.split(/\r?\n/)
      .filter((line) => !/^Activities:\s*/i.test(line) && !/^Guests:\s*/i.test(line));
    if (activities.length) descriptionLines.push(`Activities: ${activities.join(", ")}`);
    updateInvoice("items", items);
    updateInvoice("description", withGuestCount(descriptionLines.join("\n"), guestCount));
  };
  const updateTourDetails = (changes: Partial<InvoiceTourDetails>) => {
    if (readOnlyMode) return;
    if (invoice.documentType === "quotation" && invoice.convertedToInvoiceId) {
      toast.error("A converted quotation cannot be changed");
      return;
    }
    setInvoiceSaved(false);
    setInvoice((current) => ({
      ...current,
      tourDetails: { ...emptyInvoiceTourDetails(), ...current.tourDetails, ...changes },
      ...(current.documentType === "quotation" && current.status !== "draft" ? { status: "draft" as const } : {}),
    }));
  };
  const updateTourNights = (arrivalDate: string, departureDate: string) => {
    const currentDetails = invoice.tourDetails || emptyInvoiceTourDetails();
    const existingStays = new Map(currentDetails.hotelStays.map((stay) => [stay.date, stay.hotel]));
    updateTourDetails({ hotelStays: overnightDates(arrivalDate, departureDate).map((date) => ({
      date,
      hotel: existingStays.get(date) || currentDetails.accommodation,
    })) });
  };
  const updateArrivalDate = (arrivalDate: string) => {
    const departureDate = selectedPackageDuration ? packageEndDate(arrivalDate, selectedPackageDuration.id) : invoice.periodEnd;
    updateInvoice("periodStart", arrivalDate);
    if (selectedPackageDuration) updateInvoice("periodEnd", departureDate);
    updateTourDetails({ arrivalDate, ...(selectedPackageDuration ? { departureDate } : {}) });
    updateTourNights(arrivalDate, selectedPackageDuration ? departureDate : invoice.tourDetails?.departureDate || departureDate);
  };
  const updateDepartureDate = (departureDate: string) => {
    updateInvoice("periodEnd", departureDate);
    updateTourDetails({ departureDate });
    updateTourNights(invoice.tourDetails?.arrivalDate || invoice.periodStart, departureDate);
  };
  const updateGuestCount = (guestCount: number) => {
    updateInvoice("guestCount", guestCount);
    let nextItems = invoice.items.map((item) => {
      if (item.kind !== "included-activity") return item;
      if (isSizedGearActivity(item.activityKey || item.description)) {
        const sizes = (item.gearSize || "").split(",").map((size) => size.trim());
        return { ...item, quantity: Math.max(1, guestCount), gearSize: sizes.slice(0, Math.max(1, guestCount)).join(", ") };
      }
      return { ...item, quantity: guestCount };
    });
    if (selectedTourPackage && !packageUsesAccommodation && selectedPackageDuration) {
      const packageTitle = formatPackageTitle(selectedTourPackage, invoice.winterPackageActivityChoice || "");
      const packageItems = packageRoomItems([], packageTitle, selectedPackageDuration.label, invoice.winterPackageAccommodation || "", selectedTourPackage.id, selectedPackageDuration.id, invoice.items, guestCount);
      nextItems = [...packageItems, ...nextItems.filter((item) => item.kind !== "package")];
    }
    updateItemsAndActivityDescription(nextItems, invoice.description, guestCount);
    updateTourDetails({ members: Array.from({ length: Math.max(0, guestCount - 1) }, (_, index) => invoice.tourDetails?.members?.[index] || "") });
  };
  const updatePackageConfiguration = (
    key: "winterPackageDurationId" | "winterPackageAccommodation",
    value: string,
  ) => {
    const nextInvoice = { ...invoice, [key]: value };
    const nextRooms = key === "winterPackageAccommodation" && value === "No Accommodation" ? [] : packageRooms;
    const packageDetails = TOUR_PACKAGES.find((entry) => entry.id === nextInvoice.winterPackageId);
    const duration = packageDetails?.durations.find((entry) => entry.id === nextInvoice.winterPackageDurationId);
    const packageTitle = packageDetails ? formatPackageTitle(packageDetails, nextInvoice.winterPackageActivityChoice || "") : "";
    updateInvoice(key, value);
    if (nextRooms !== packageRooms) updateInvoice("winterPackageRooms", nextRooms);
    const nextItems = [
      ...packageRoomItems(nextRooms, packageTitle, duration?.label || "", nextInvoice.winterPackageAccommodation || "", nextInvoice.winterPackageId || "", nextInvoice.winterPackageDurationId || "", invoice.items, Number(nextInvoice.guestCount) || 1),
      ...invoice.items.filter((item) => item.kind !== "package"),
    ];
    if (key === "winterPackageDurationId") {
      const departureDate = packageEndDate(nextInvoice.periodStart, value);
      updateInvoice("periodEnd", departureDate);
      updateTourDetails({ departureDate });
      updateTourNights(invoice.tourDetails?.arrivalDate || nextInvoice.periodStart, departureDate);
    }
    if (packageDetails && duration) {
      const activities = [...packageDetails.activities, ...(nextInvoice.winterPackageActivityChoice ? [nextInvoice.winterPackageActivityChoice] : [])];
      updateItemsAndActivityDescription(nextItems, withGuestCount(`${formatPackageTitle(packageDetails, nextInvoice.winterPackageActivityChoice || "")} · ${duration.label}\nIncluded activities: ${activities.join(", ")}`, Number(nextInvoice.guestCount) || 1));
    }
  };
  const selectTourPackage = (packageId: string) => {
    const tourPackage = TOUR_PACKAGES.find((entry) => entry.id === packageId);
    if (!tourPackage) {
      const selectedPackagePrefixes = selectedTourPackage ? [
        `${formatPackageTitle(selectedTourPackage, invoice.winterPackageActivityChoice || "")} · `,
        `${selectedTourPackage.season} Package #${selectedTourPackage.id} · `,
      ] : [];
      const description = selectedTourPackage
        ? invoice.description.split(/\r?\n/)
          .filter((line) => !selectedPackagePrefixes.some((prefix) => line.startsWith(prefix)) && !line.startsWith("Included activities:"))
          .join("\n")
          .trim()
        : invoice.description;
      const linkedTour = tours.find((tour) => tour.id === invoice.tourId);
      updateInvoice("winterPackageId", "");
      updateInvoice("winterPackageDurationId", "");
      updateInvoice("winterPackageAccommodation", "");
      updateInvoice("winterPackageOccupancyId", "");
      updateInvoice("winterPackageRooms", []);
      updateInvoice("winterPackageActivityChoice", "");
      const remainingItems = invoice.items.filter((item) => {
        const legacyPackageLine = selectedPackagePrefixes.some((prefix) => item.description.startsWith(prefix));
        const isTourDescription = item.description.trim() === (linkedTour?.name || "").trim() || item.description.trim() === "Tour package";
        const generatedTourLine = !item.kind && isTourDescription && !item.unitPrice && !item.discount;
        return item.kind !== "package" && item.kind !== "included-activity" && !legacyPackageLine && !generatedTourLine;
      });
      updateItemsAndActivityDescription(remainingItems, withGuestCount(description, Math.max(1, Number(invoice.guestCount) || 1)));
      return;
    }
    const savedPackage = savedVersion?.winterPackageId === tourPackage.id ? savedVersion : undefined;
    const duration = tourPackage.durations.find((entry) => entry.id === savedPackage?.winterPackageDurationId) || tourPackage.durations[0];
    const accommodation = TOUR_PACKAGE_ACCOMMODATIONS.find((entry) => entry === savedPackage?.winterPackageAccommodation) || TOUR_PACKAGE_ACCOMMODATIONS[0];
    const rooms = accommodation === "No Accommodation" ? [] : invoice.winterPackageRooms || savedPackage?.winterPackageRooms || [];
    const activityChoice = tourPackage.activityAlternatives?.includes(savedPackage?.winterPackageActivityChoice || "")
      ? savedPackage!.winterPackageActivityChoice!
      : tourPackage.activityAlternatives?.[0] || "";
    const displayName = getTourPackageDisplayName(tourPackage, activityChoice);
    const packageTitle = formatPackageTitle(tourPackage, activityChoice);
    const guestCount = Math.max(1, Number(invoice.guestCount) || 1);
    const returningToSavedPackage = Boolean(savedPackage && invoice.periodStart === savedVersion!.periodStart);
    const savedPackageItems = returningToSavedPackage
      ? savedVersion!.items.filter((item) => item.kind === "included-activity")
      : [];
    const packageGearItem = savedPackageItems.find((item) => isSizedGearActivity(item.activityKey || item.description))
      || invoice.items.find((item) => item.kind === "included-activity" && isSizedGearActivity(item.activityKey || item.description));
    const packageIncludesSizedGear = tourPackage.activities.some(isSizedGearActivity);
    const packageIncludedActivities: InvoiceItem[] = [
      ...savedPackageItems.filter((item) => !isSizedGearActivity(item.activityKey || item.description)).map((item) => ({ ...item, quantity: guestCount })),
      ...(packageIncludesSizedGear ? [{
        id: packageGearItem?.id || newId(),
        description: PACKAGE_INCLUDED_WINTER_GEAR,
        quantity: Math.max(1, guestCount),
        unitPrice: 0,
        discount: 0,
        kind: "included-activity" as const,
        activityKey: PACKAGE_INCLUDED_WINTER_GEAR,
        gearSize: packageGearItem?.gearSize || "",
      }] : []),
    ];
    const packageItems: InvoiceItem[] = [
      ...packageRoomItems(rooms, packageTitle, duration.label, accommodation, tourPackage.id, duration.id, invoice.items, guestCount),
      ...packageIncludedActivities,
    ];
    const customItems = invoice.items.filter((item) =>
      item.kind === "custom" || (!item.kind && item.description.trim()),
    );
    updateInvoice("winterPackageId", tourPackage.id);
    updateInvoice("winterPackageDurationId", duration.id);
    updateInvoice("winterPackageAccommodation", accommodation);
    updateInvoice("winterPackageOccupancyId", undefined);
    updateInvoice("winterPackageRooms", rooms);
    updateInvoice("winterPackageActivityChoice", activityChoice);
    const departureDate = returningToSavedPackage ? savedVersion!.periodEnd : packageEndDate(invoice.periodStart, duration.id);
    updateInvoice("periodEnd", departureDate);
    if (returningToSavedPackage) {
      const savedDetails = { ...emptyInvoiceTourDetails(), ...savedVersion!.tourDetails };
      updateTourDetails({ departureDate: savedDetails.departureDate || departureDate, hotelStays: savedDetails.hotelStays });
    } else {
      updateTourDetails({ departureDate });
      updateTourNights(invoice.tourDetails?.arrivalDate || invoice.periodStart, departureDate);
    }
    const packageDescription = returningToSavedPackage
      ? savedVersion!.description
        .replace(`${tourPackage.season} Package #${tourPackage.id}`, `${tourPackage.season === "Autumn" ? "Tour Package" : "Winter Package"} #${tourPackage.id}`)
        .replace(tourPackage.name, displayName)
      : `${packageTitle} · ${duration.label}\nIncluded activities: ${[...tourPackage.activities, ...(activityChoice ? [activityChoice] : [])].join(", ")}`;
    updateItemsAndActivityDescription([...packageItems, ...customItems], withGuestCount(packageDescription, guestCount), guestCount);
  };
  const updatePackageGearSize = (index: number, size: string) => {
    const sizes = Array.from({ length: packageGearGuestCount }, (_, guestIndex) => packageGearSizes[guestIndex] || "");
    sizes[index] = size;
    const gearItem: InvoiceItem = {
      id: packageGearItem?.id || newId(),
      description: PACKAGE_INCLUDED_WINTER_GEAR,
      quantity: packageGearGuestCount,
      unitPrice: 0,
      discount: 0,
      kind: "included-activity",
      activityKey: PACKAGE_INCLUDED_WINTER_GEAR,
      gearSize: sizes.join(", "),
    };
    updateItemsAndActivityDescription([
      ...invoice.items.filter((item) => item.id !== packageGearItem?.id),
      gearItem,
    ]);
  };

  const updatePackageRooms = (rooms: TourPackageRoom[]) => {
    if (!packageUsesAccommodation) return;
    updateInvoice("winterPackageRooms", rooms);
    if (!selectedTourPackage || !selectedPackageDuration) return;
    const packageTitle = formatPackageTitle(selectedTourPackage, invoice.winterPackageActivityChoice || "");
    const roomItems = packageRoomItems(rooms, packageTitle, selectedPackageDuration.label, invoice.winterPackageAccommodation || "", selectedTourPackage.id, selectedPackageDuration.id, invoice.items, Number(invoice.guestCount) || 1);
    updateItemsAndActivityDescription([...roomItems, ...invoice.items.filter((item) => item.kind !== "package")]);
  };

  const updatePackageActivityChoice = (activityChoice: string) => {
    updateInvoice("winterPackageActivityChoice", activityChoice);
    if (selectedTourPackage && selectedPackageDuration) {
      const packageTitle = formatPackageTitle(selectedTourPackage, activityChoice);
      const roomItems = packageRoomItems(packageRooms, packageTitle, selectedPackageDuration.label, invoice.winterPackageAccommodation || "", selectedTourPackage.id, selectedPackageDuration.id, invoice.items, Number(invoice.guestCount) || 1);
      updateItemsAndActivityDescription([...roomItems, ...invoice.items.filter((item) => item.kind !== "package").map((item) => item.activityKey === "alternative" ? { ...item, description: activityChoice } : item)], withGuestCount(`${packageTitle} · ${selectedPackageDuration.label}\nIncluded activities: ${[...selectedTourPackage.activities, activityChoice].join(", ")}`, Number(invoice.guestCount) || 1));
    }
  };
  const updateCustomerNamePart = (part: "last" | "first", value: string) => {
    const lastName = part === "last" ? value : billToNameParts.lastName;
    const firstName = part === "first" ? value : billToNameParts.firstName;
    updateInvoice("customerLastName", lastName);
    updateInvoice("customerFirstName", firstName);
    updateInvoice("customerName", (splitCustomerNameFields ? [lastName, firstName] : [firstName, lastName]).filter((name) => name.trim()).join(" "));
  };

  const createInvoiceForTour = (tour: Tour, documentType: "invoice" | "quotation" = "invoice", inDialog = false) => {
    setDocumentStarted(!inDialog);
    setReadOnlyMode(false);
    setSplitCustomerNameFields(true);

    setSelectedSavedId("");
    setSelectedGuestId(tour.id);
    setInvoiceSaved(false);
    setInvoice((current) => ({
      ...current,
      id: newId(),
      documentType,
      quotationName: "",
      quotationNumber: "",
      status: documentType === "quotation" ? "draft" : undefined,
      convertedFromQuotationId: undefined,
      convertedToInvoiceId: undefined,
      tourId: tour.id,
      invoiceNumber: "",
      paymentCredit: 0,
      tips: 0,
      payments: [],
      winterPackageId: undefined,
      winterPackageDurationId: undefined,
      winterPackageAccommodation: undefined,
      winterPackageOccupancyId: undefined,
      winterPackageRooms: [],
      winterPackageActivityChoice: undefined,
      customerName: tourCustomerName(tour),
      customerFirstName: tour.leader_first_name || personNameParts(tourCustomerName(tour)).firstName,
      customerLastName: tour.leader_last_name || personNameParts(tourCustomerName(tour)).lastName,
      customerEmail: tour.email || "",
      guestCount: Math.max(1, Number(tour.pax) || 1),
      description: withGuestCount(`${tour.pax || 1} guest${tour.pax === 1 ? "" : "s"} — ${tour.name || "Tour package"}`, Math.max(1, Number(tour.pax) || 1)),
      periodStart: tour.start_date || "",
      periodEnd: datePart(tour.departure),
      tourDetails: tourDetailsFromTour(tour),
      items: [{
        id: newId(),
        description: tour.name || "Tour package",
        quantity: Math.max(1, Number(tour.pax) || 1),
        unitPrice: 0,
        discount: 0,
      }],
    }));
  };

  const handleTourSelect = (tourId: string) => {
    if (editingPresetId) return;
    const tour = tours.find((entry) => entry.id === tourId);
    if (!tour) return;
    if (workflowOpen && workflowIntent === "preset" && workflowSelectedPreset) {
      assignPresetToGuest(tour, workflowSelectedPreset);
      return;
    }
    setWorkflowGuest(tour);
    setWorkflowInvoiceMatches(findGuestInvoices(tour));
    setWorkflowQuotationMatches(savedInvoices.filter((entry) => entry.documentType === "quotation" && entry.tourId === tour.id));
    setWorkflowStep("action");
    setWorkflowOpen(true);
  };

  const scrollToInvoicePaper = () => {
    setEditorHighlighted(true);
    window.setTimeout(() => setEditorHighlighted(false), 1800);
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
      invoicePaperRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      invoicePaperRef.current?.focus({ preventScroll: true });
    }));
  };

  const openExistingGuestInvoice = (existingInvoice: InvoiceDocument) => {
    const linkedTour = tours.find((tour) => tour.id === existingInvoice.tourId);
    const hasSplitName = Boolean(existingInvoice.customerFirstName || existingInvoice.customerLastName || linkedTour?.leader_first_name || linkedTour?.leader_last_name);
    setSavedDocumentsDialog(null);
    setDocumentStarted(true);
    setReadOnlyMode(true);
    setSplitCustomerNameFields(hasSplitName);
    setInvoice({
      ...existingInvoice,
      customerFirstName: existingInvoice.customerFirstName || linkedTour?.leader_first_name || "",
      customerLastName: existingInvoice.customerLastName || linkedTour?.leader_last_name || "",
      tourDetails: existingInvoice.tourDetails || tourDetailsFromTour(linkedTour),
    });
    setStandalonePresetDraft(false);

    setSelectedGuestId(existingInvoice.tourId);
    setSelectedSavedId(existingInvoice.id);
    setInvoiceSaved(true);
    setWorkflowOpen(false);
    scrollToInvoicePaper();
  };

  const saveInvoice = async ({ successMessage, keepEditing = false, paymentsOverride }: { successMessage?: string; keepEditing?: boolean; paymentsOverride?: InvoicePayment[] } = {}) => {
    if (readOnlyMode) return null;
    if (!invoice.customerName.trim()) {
      toast.error(`Enter the customer name before saving the ${isQuotation ? "quotation" : "invoice"}`);
      return null;
    }
    if (selectedTourPackage && !packageRoomAllocationValid) {
      toast.error(`Assign guests to rooms of 1–4 people. Room guests must total ${Number(invoice.guestCount) || 0} pax.`);
      return null;
    }
    if (selectedTourPackage && !packageRoomRatesValid) {
      toast.error("A package rate is unavailable for one or more room choices.");
      return null;
    }
    if (!packageGearSizesValid) {
      toast.error("Enter one winter gear size for each guest included in the package");
      return null;
    }
    if (!hasRequiredInvoiceGearSizes(invoice.items)) {
      toast.error("Enter a size for each gear item before saving");
      return null;
    }
    const paymentsToSave = paymentsOverride || payments;
    if (!isQuotation && paymentsToSave.some((payment) => !Number.isFinite(Number(payment.amount)) || Number(payment.amount) === 0 || !payment.date || (payment.method === "Other" && !payment.otherMethod.trim()))) {
      toast.error("Complete each non-zero payment or refund amount, date, and method before saving");
      return null;
    }
    setSaving(true);
    try {
      const documentToSave = { ...invoice, tourDetails: { ...invoiceTourDetails, language: invoiceTourDetails.language || "English" }, payments: paymentsToSave, description: withGuestCount(invoice.description, Number(invoice.guestCount) || 1), gst: taxAmount, tips: 0, terms: CUSTOMER_TERMS_TEXT };
      const response = await fetch("/api/invoices", {
        method: "POST",
        headers: sessionHeaders(),
        body: JSON.stringify(documentToSave),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not save invoice");
      setInvoice(result);
      setDocumentStarted(true);
  
      setSelectedGuestId(result.tourId || "");
      setSelectedSavedId(result.id);
      setInvoiceSaved(true);
      if (result.documentType === "invoice") {
        try {
          const toursResponse = await fetch("/api/tours");
          if (!toursResponse.ok) throw new Error("Could not refresh Schedule tours");
          const latestTours = await toursResponse.json();
          setTours(Array.isArray(latestTours) ? latestTours.filter((tour: Tour) => !tour.is_cancelled) : []);
        } catch {
          toast.info("Invoice saved; refresh Schedule to load the updated tour details.");
        }
      }
      setSavedInvoices((current) => [
        result,
        ...current.filter((entry) => entry.id !== result.id).map((entry) => entry.id === result.convertedFromQuotationId
          ? { ...entry, convertedToInvoiceId: result.id, updatedAt: result.updatedAt }
          : entry),
      ]);
      window.dispatchEvent(new Event("invoice-saved"));
      toast.success(successMessage || (result.documentType === "invoice" && !invoice.tourId
        ? "Invoice saved and tour added to Schedule"
        : `${result.documentType === "quotation" ? "Quotation" : "Invoice"} saved`));
      if (!keepEditing && workflowOpen && workflowStep === "edit") {
        setTourSearch(result.customerName || result.quotationNumber || result.invoiceNumber);
        setDocumentStarted(false);
        setInvoice(createEmptyInvoice());
        setSelectedGuestId("");
        setSelectedSavedId("");
        setInvoiceSaved(false);
        closeGuestWorkflow();
      }
      return result as InvoiceDocument;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save invoice");
      return null;
    } finally {
      setSaving(false);
    }
  };

  const saveQuotationPreset = async () => {
    const name = presetName.trim();
    if (!name) {
      toast.error("Enter a name for this quotation preset");
      return;
    }
    const wasEditing = Boolean(editingPresetId);
    setSavingPreset(true);
    try {
      const response = await fetch("/api/quotation-presets", {
        method: "POST",
        headers: sessionHeaders(),
        body: JSON.stringify({ id: editingPresetId || newId(), name, document: { ...invoice, description: withGuestCount(invoice.description, Number(invoice.guestCount) || 1), gst: taxAmount, tips: 0, terms: CUSTOMER_TERMS_TEXT } }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not save quotation preset");
      setQuotationPresets((current) => {
        const updated = current.some((preset) => preset.id === result.id)
          ? current.map((preset) => preset.id === result.id ? result : preset)
          : [...current, result];
        return updated.sort((a, b) => a.name.localeCompare(b.name));
      });
      setEditingPresetId("");
      setPresetName("");
      setSavePresetDialogOpen(false);
      if (wasEditing || standalonePresetDraft) {
        setStandalonePresetDraft(false);
        setDocumentStarted(false);
        setInvoice(createEmptyInvoice());
        setSelectedGuestId("");
        setSelectedSavedId("");
        setInvoiceSaved(false);
        setTourSearch("");
        if (workflowOpen) closeGuestWorkflow();
      }
      toast.success(`Preset “${result.name}” saved`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save quotation preset");
    } finally {
      setSavingPreset(false);
    }
  };

  const assignPresetToGuest = (tour: Tour, preset: QuotationPreset) => {
    const presetDocument = normalizeInvoiceAdjustments(preset.document);
    const guestCount = Math.max(1, Number(tour.pax) || 1);
    setDocumentStarted(false);
    setEditingPresetId("");
    setReadOnlyMode(false);
    setInvoice({
      ...presetDocument,
      id: newId(),
      documentType: "quotation",
      quotationNumber: "",
      status: "draft",
      convertedFromQuotationId: undefined,
      convertedToInvoiceId: undefined,
      tourId: tour.id,
      invoiceNumber: "",
      invoiceDate: localDate(),
      customerName: tourCustomerName(tour),
      customerFirstName: tour.leader_first_name || personNameParts(tourCustomerName(tour)).firstName,
      customerLastName: tour.leader_last_name || personNameParts(tourCustomerName(tour)).lastName,
      customerEmail: tour.email || "",
      guestCount,
      tourDetails: tourDetailsFromTour(tour),
      description: withGuestCount(presetDocument.description || `${tour.pax || 1} guest${tour.pax === 1 ? "" : "s"} — ${tour.name || "Tour package"}`, guestCount),
      periodStart: tour.start_date || "",
      periodEnd: datePart(tour.departure),
      items: presetDocument.items.map((item) => ({
        ...item,
        id: newId(),
        ...(item.kind === "package" || item.kind === "included-activity" ? { quantity: Math.max(1, Number(tour.pax) || 1) } : {}),
      })),
      tips: 0,
    });
    setEditingPresetId("");

    setSelectedGuestId(tour.id);
    setSelectedSavedId("");
    setInvoiceSaved(false);
    setWorkflowGuest(tour);
    setWorkflowSelectedPreset(null);
    setWorkflowIntent("");
    setWorkflowStep("edit");
    setWorkflowOpen(true);
    setTourSearch(tourCustomerName(tour));
    toast.success(`Quotation draft prepared for ${tourCustomerName(tour)}`);
  };

  const editQuotationPreset = (preset: QuotationPreset) => {
    const presetDocument = normalizeInvoiceAdjustments(preset.document);
    setReadOnlyMode(false);
    setInvoice({
      ...presetDocument,
      id: newId(),
      documentType: "quotation",
      quotationNumber: "",
      status: "draft",
      convertedFromQuotationId: undefined,
      convertedToInvoiceId: undefined,
      tourId: "",
      invoiceNumber: "",
      invoiceDate: localDate(),
      customerName: "",
      customerEmail: "",
      periodStart: "",
      periodEnd: "",
      items: presetDocument.items.map((item) => ({ ...item, id: newId() })),
      tips: 0,
    });
    setEditingPresetId(preset.id);
    setPresetName(preset.name);
    setDocumentStarted(false);
    setSelectedGuestId("");
    setSelectedSavedId("");
    setInvoiceSaved(false);
    setWorkflowStep("edit");
    setWorkflowOpen(true);
  };

  const deleteQuotationPreset = async () => {
    if (!deletePresetId) return;
    setDeletingPreset(true);
    try {
      const response = await fetch(`/api/quotation-presets/${encodeURIComponent(deletePresetId)}`, { method: "DELETE", headers: sessionHeaders() });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not delete quotation preset");
      setQuotationPresets((current) => current.filter((preset) => preset.id !== deletePresetId));
      setWorkflowPresetResults((current) => current.filter((preset) => preset.id !== deletePresetId));
      setWorkflowPresetTotalCount((current) => Math.max(0, current - 1));
      if (editingPresetId === deletePresetId) {
        setEditingPresetId("");
        setDocumentStarted(false);
        setInvoice(createEmptyInvoice("quotation"));
      }
      setDeletePresetId("");
      toast.success("Quotation preset deleted");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete quotation preset");
    } finally {
      setDeletingPreset(false);
    }
  };

  const convertAcceptedQuotation = (quotation: InvoiceDocument, inDialog = false) => {
    const nameParts = personNameParts(quotation.customerName);
    setSavedDocumentsDialog(null);
    setSplitCustomerNameFields(true);
    setWorkflowOpen(inDialog);
    setDocumentStarted(!inDialog);

    setReadOnlyMode(false);
    setInvoice({
      ...quotation,
      tourDetails: quotation.tourDetails || tourDetailsFromTour(tours.find((tour) => tour.id === quotation.tourId)),
      customerFirstName: quotation.customerFirstName || nameParts.firstName,
      customerLastName: quotation.customerLastName || nameParts.lastName,
      id: newId(),
      documentType: "invoice",
      invoiceNumber: "",
      quotationNumber: "",
      status: undefined,
      convertedFromQuotationId: quotation.id,
      convertedToInvoiceId: undefined,
      paymentCredit: 0,
      payments: [],
    });
    setSelectedGuestId(quotation.tourId);
    setSelectedSavedId("");
    setInvoiceSaved(false);
    if (inDialog) {
      setWorkflowGuest(tours.find((tour) => tour.id === quotation.tourId) || null);
      setWorkflowStep("edit");
    }
    toast.info("Quotation copied to an invoice draft. An invoice number will be assigned when you save it.");
  };

  const markQuotationAccepted = async (quotation: InvoiceDocument) => {
    try {
      const response = await fetch(`/api/invoices/${encodeURIComponent(quotation.id)}/status`, {
        method: "PATCH",
        headers: sessionHeaders(),
        body: JSON.stringify({ status: "accepted" }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not update quotation");
      setSavedInvoices((current) => current.map((entry) => entry.id === result.id ? { ...entry, ...result } : entry));
      setWorkflowQuotationMatches((current) => current.map((entry) => entry.id === result.id ? { ...entry, ...result } : entry));
      if (invoice.id === result.id) setInvoice((current) => ({ ...current, ...result }));
      toast.success("Quotation marked accepted");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update quotation");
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
      const deletedDocument = savedInvoices.find((entry) => entry.id === deleteInvoiceId);
      const deletedQuotationIds = new Set<string>(result.deletedQuotationIds || []);
      const detachedInvoiceIds = new Set<string>(result.detachedInvoiceIds || []);
      const removedDocumentIds = new Set([deleteInvoiceId, ...deletedQuotationIds]);
      setSavedInvoices((current) => current
        .filter((entry) => !removedDocumentIds.has(entry.id))
        .map((entry) => detachedInvoiceIds.has(entry.id) ? { ...entry, tourId: "" } : entry));
      if (result.deletedTourId) setTours((current) => current.filter((tour) => tour.id !== result.deletedTourId));
      if (selectedSavedId && removedDocumentIds.has(selectedSavedId)) {
        setInvoice(createEmptyInvoice());
        setSelectedGuestId("");
        setSelectedSavedId("");
        setReadOnlyMode(false);
        setInvoiceSaved(false);
      } else if (selectedSavedId && detachedInvoiceIds.has(selectedSavedId)) {
        setInvoice((current) => ({ ...current, tourId: "" }));
        setSelectedGuestId("");
      }
      if (result.deletedTourId && selectedGuestId === result.deletedTourId) setSelectedGuestId("");
      toast.success(deletedDocument?.documentType === "invoice"
        ? `Invoice deleted${result.deletedTourId ? " with its Schedule tour and linked quotations" : ""}`
        : "Quotation deleted");
      setDeleteInvoiceId("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete invoice");
    } finally {
      setDeleting(false);
    }
  };

  const handlePrint = () => {
    if (!canPrintDocument) {
      toast.error(`Save the ${documentLabel.toLowerCase()} before printing or saving as PDF`);
      return;
    }
    const originalTitle = document.title;
    const safeName = invoice.customerName.trim().replace(/[^a-z0-9-_ ]/gi, "").replace(/\s+/g, "-") || "Guest";
    const safeNumber = documentReference.trim().replace(/[^a-z0-9-_]/gi, "") || documentLabel;
    document.title = `${safeNumber}-${safeName}`;
    window.print();
    window.setTimeout(() => { document.title = originalTitle; }, 1000);
  };

  const createInvoicePdf = async () => {
    const { jsPDF } = await import("jspdf");
    const pdf = new jsPDF({ orientation: "portrait", unit: "pt", format: "letter" });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const margin = 30;
    const contentWidth = pageWidth - margin * 2;
    const metaWidth = 230;
    const metaX = pageWidth - margin - metaWidth;
    const companyWidth = metaX - margin - 20;
    const ink: [number, number, number] = [29, 43, 54];
    const muted: [number, number, number] = [83, 99, 108];
    const teal: [number, number, number] = [36, 75, 96];
    const border: [number, number, number] = [197, 208, 214];
    const pale: [number, number, number] = [234, 241, 244];
    const cell = (x: number, y: number, width: number, height: number, fill?: [number, number, number]) => {
      pdf.setDrawColor(...border);
      pdf.setLineWidth(0.5);
      if (fill) {
        pdf.setFillColor(...fill);
        pdf.rect(x, y, width, height, "FD");
      } else {
        pdf.rect(x, y, width, height, "S");
      }
    };
    const text = (value: unknown, x: number, y: number, width: number, size = 8, bold = false, color: [number, number, number] = ink) => {
      pdf.setFont("helvetica", bold ? "bold" : "normal");
      pdf.setFontSize(size);
      pdf.setTextColor(...color);
      const lines = pdf.splitTextToSize(String(value ?? ""), width);
      pdf.text(lines, x, y);
      return Math.max(1, lines.length) * size * 1.25;
    };
    const rightText = (value: unknown, x: number, y: number, size = 8, bold = false, color: [number, number, number] = ink) => {
      pdf.setFont("helvetica", bold ? "bold" : "normal");
      pdf.setFontSize(size);
      pdf.setTextColor(...color);
      pdf.text(String(value ?? ""), x, y, { align: "right" });
    };

    const logo = invoicePaperRef.current?.querySelector<HTMLImageElement>(".invoice-logo");
    if (logo?.complete && logo.naturalWidth > 0) {
      const canvas = document.createElement("canvas");
      canvas.width = logo.naturalWidth;
      canvas.height = logo.naturalHeight;
      const context = canvas.getContext("2d");
      if (context) {
        context.drawImage(logo, 0, 0);
        pdf.addImage(canvas.toDataURL("image/png"), "PNG", margin, 23, 132, 42);
      }
    }
    text(invoice.companyName, margin, 78, companyWidth, 14, true);
    text(invoice.companyAddress, margin, 91, companyWidth, 8, false, muted);
    text(invoice.companyPhones, margin, 102, companyWidth, 8, false, muted);
    text(invoice.companyEmail, margin, 113, companyWidth, 8, false, muted);
    text(`GST No.: ${invoice.gstNumber}`, margin, 125, companyWidth, 8, true, muted);

    const metadata = [
      [`${documentLabel} Date`, invoice.invoiceDate],
      [isQuotation ? "Quotation #" : `${documentLabel} #`, documentReference],
      ["Your Ref", invoice.yourRef],
      ["O/Rep", invoice.orderRep],
      ["O/Ref", invoice.orderRef],
    ];
    metadata.forEach(([label, value], index) => {
      const y = 24 + index * 19;
      cell(metaX, y, 86, 19, pale);
      cell(metaX + 86, y, metaWidth - 86, 19, [255, 255, 255]);
      text(`${label}:`, metaX + 6, y + 12, 76, 7.5, true, muted);
      text(value, metaX + 92, y + 12, metaWidth - 100, 8, true);
    });

    pdf.setDrawColor(...teal);
    pdf.setLineWidth(1.2);
    pdf.line(margin, 140, pageWidth - margin, 140);
    text("BILL TO:", margin, 158, contentWidth, 8, true, muted);
    text(invoice.customerName, margin, 175, contentWidth, 12, true);
    if (invoice.customerEmail.trim()) text(invoice.customerEmail, margin, 188, contentWidth, 8, false, muted);
    if (invoice.customerPhone?.trim()) text(invoice.customerPhone, margin, 196, contentWidth, 8, false, muted);

    let y = 213;
    const descriptionWidth = contentWidth * 0.5;
    const dateWidth = (contentWidth - descriptionWidth) / 2;
    const topHeaders = [["Description", descriptionWidth], ["Period of Tour", dateWidth * 2]] as const;
    let headerX = margin;
    topHeaders.forEach(([label, width]) => {
      cell(headerX, y, width, 19, teal);
      text(label, headerX + 6, y + 13, width - 12, 8, true, [255, 255, 255]);
      headerX += width;
    });
    y += 19;
    const descriptionHeaders = [["Details", descriptionWidth], ["Arrival Date", dateWidth], ["Departure Date", dateWidth]] as const;
    headerX = margin;
    descriptionHeaders.forEach(([label, width]) => {
      cell(headerX, y, width, 18, pale);
      text(label, headerX + 6, y + 12, width - 12, 7.5, true, muted);
      headerX += width;
    });
    y += 18;
    const description = withGuestCount(invoice.description, Number(invoice.guestCount) || 1);
    const descriptionLines = pdf.splitTextToSize(description, descriptionWidth - 12);
    const detailsHeight = Math.max(44, descriptionLines.length * 10 + 10);
    cell(margin, y, descriptionWidth, detailsHeight);
    cell(margin + descriptionWidth, y, dateWidth, detailsHeight);
    cell(margin + descriptionWidth + dateWidth, y, dateWidth, detailsHeight);
    text(description, margin + 6, y + 14, descriptionWidth - 12, 8);
    text(invoice.periodStart, margin + descriptionWidth + 6, y + 16, dateWidth - 12, 8);
    text(invoice.periodEnd, margin + descriptionWidth + dateWidth + 6, y + 16, dateWidth - 12, 8);
    y += detailsHeight + 10;

    const itemColumns = [contentWidth * 0.47, contentWidth * 0.12, contentWidth * 0.17, contentWidth * 0.24];
    const itemHeaders = ["Items", "Unit", "Amount", "Net Amount (CAD)"];
    let columnX = margin;
    itemHeaders.forEach((label, index) => {
      cell(columnX, y, itemColumns[index], 21, teal);
      text(label, columnX + 5, y + 14, itemColumns[index] - 10, 7.5, true, [255, 255, 255]);
      columnX += itemColumns[index];
    });
    y += 21;
    for (const item of visibleInvoiceItems) {
      const itemLines = pdf.splitTextToSize(item.description, itemColumns[0] - 12);
      const rowHeight = Math.max(20, itemLines.length * 10 + 8);
      columnX = margin;
      itemColumns.forEach((width) => {
        cell(columnX, y, width, rowHeight);
        columnX += width;
      });
      text(item.description, margin + 6, y + 13, itemColumns[0] - 12, 8);
      rightText(item.quantity, margin + itemColumns[0] + itemColumns[1] - 6, y + 13, 8);
      rightText(currency(item.unitPrice), margin + itemColumns[0] + itemColumns[1] + itemColumns[2] - 6, y + 13, 8);
      rightText(currency(invoiceItemAmount(item)), margin + contentWidth - 6, y + 13, 8);
      y += rowHeight;
    }

    y += 8;
    const summaryTop = y;
    const remarkWidth = contentWidth * 0.54;
    const totalsWidth = contentWidth - remarkWidth;
    const totalRows = isQuotation ? [
      ["Sub Total", currency(subtotal), [255, 255, 255] as [number, number, number]],
      ["GST (5%)", currency(taxAmount), [255, 255, 255] as [number, number, number]],
      ["Estimated Total", currency(totalAfterTax), [226, 242, 210] as [number, number, number]],
    ] as const : [
      ["Sub Total", currency(subtotal), [255, 255, 255] as [number, number, number]],
      ["GST (5%)", currency(taxAmount), [255, 255, 255] as [number, number, number]],
      ["Total", currency(totalAfterTax), [255, 255, 255] as [number, number, number]],
      ["PAID", currency(amountPaid), [255, 255, 255] as [number, number, number]],
      ["Balance Due", currency(balanceDue), balanceDue < 0 ? [254, 226, 226] as [number, number, number] : [226, 242, 210] as [number, number, number]],
    ] as const;
    const summaryHeight = Math.max(78, totalRows.length * 17);
    cell(margin, summaryTop, remarkWidth, summaryHeight);
    text("Remarks:", margin + 7, summaryTop + 14, remarkWidth - 14, 8, true, muted);
    text(invoice.remarks, margin + 7, summaryTop + 27, remarkWidth - 14, 8);
    totalRows.forEach(([label, value, fill], index) => {
      const rowHeight = summaryHeight / totalRows.length;
      const rowY = summaryTop + index * rowHeight;
      cell(margin + remarkWidth, rowY, totalsWidth, rowHeight, fill);
      text(label, margin + remarkWidth + 8, rowY + rowHeight / 2 + 3, totalsWidth * 0.62, 8, true, muted);
      rightText(value, margin + contentWidth - 8, rowY + rowHeight / 2 + 3, 8, true);
    });

    addCustomerTermsPage(pdf);
    addThirdPartyTermsPage(pdf);
    addWinterGearTermsPage(pdf);
    return pdf.output("blob");
  };

  const openEmailDialog = () => {
    if (!canEmailDocument) {
      toast.error(`Save the ${documentLabel.toLowerCase()} before sending`);
      return;
    }
    setRecipientInput(invoice.customerEmail);
    setEmailMessage("");
    setSelectedStaff([]);
    setEmailOpen(true);
  };

  const openSavedInvoiceEmail = (savedInvoice: InvoiceDocument) => {
    setSavedDocumentsDialog(null);
    setSplitCustomerNameFields(false);
    setInvoice({ ...savedInvoice, tourDetails: savedInvoice.tourDetails || tourDetailsFromTour(tours.find((tour) => tour.id === savedInvoice.tourId)) });
    setReadOnlyMode(true);
    setSelectedSavedId(savedInvoice.id);
    setInvoiceSaved(true);
    setRecipientInput(savedInvoice.customerEmail);
    setEmailMessage("");
    setSelectedStaff([]);
    setEmailOpen(true);
  };

  const sendInvoice = async () => {
    if (!canEmailDocument) {
      toast.error(`Save the ${documentLabel.toLowerCase()} before sending`);
      return;
    }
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
      const saved = savedInvoices.find((entry) => entry.id === invoice.id);
      if (!saved) throw new Error("Save the invoice before sending");
      const pdfBlob = await createInvoicePdf();
      if (pdfBlob.size > 6 * 1024 * 1024) throw new Error("Invoice PDF exceeds the 6 MB email attachment limit");
      const pdfDataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(",")[1]);
        reader.onerror = () => reject(reader.error || new Error("Could not encode invoice PDF"));
        reader.readAsDataURL(pdfBlob);
      });
      const safeName = saved.customerName.trim().replace(/[^a-z0-9-_ ]/gi, "").replace(/\s+/g, "-") || "Guest";
      const isSavedQuotation = saved.documentType === "quotation";
      const savedReference = isSavedQuotation ? saved.quotationNumber : saved.invoiceNumber;
      const safeNumber = savedReference.trim().replace(/[^a-z0-9-_]/gi, "") || (isSavedQuotation ? "Quotation" : "Invoice");
      const response = await fetch("/api/invoices/send", {
        method: "POST",
        headers: sessionHeaders(),
        body: JSON.stringify({ invoiceId: saved.id, recipients, pdfBase64: pdfDataUrl, filename: `${safeNumber}-${safeName}.pdf`, message: emailMessage }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || `Could not send ${isSavedQuotation ? "quotation" : "invoice"}`);
      toast.success(`${isSavedQuotation ? "Quotation" : "Invoice"} emailed to ${recipients.length} recipient${recipients.length === 1 ? "" : "s"}`);
      if (isSavedQuotation && result.status) {
        setSavedInvoices((current) => current.map((entry) => entry.id === saved.id ? { ...entry, status: result.status } : entry));
        setInvoice((current) => current.id === saved.id ? { ...current, status: result.status } : current);
      }
      setEmailOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not send invoice");
    } finally {
      setSending(false);
    }
  };

  const renderSavedInvoiceRows = (entries: InvoiceDocument[]) => entries.map((entry) => {
    const active = selectedSavedId === entry.id;
    const isSavedQuotation = entry.documentType === "quotation";
    const reference = isSavedQuotation ? entry.quotationNumber : entry.invoiceNumber;
    const madeAt = entry.createdAt || entry.invoiceDate;
    const convertedInvoice = entry.convertedToInvoiceId ? savedInvoices.find((saved) => saved.id === entry.convertedToInvoiceId) : null;
    return <div key={entry.id} className={`flex items-center justify-between gap-3 rounded-md border p-3 ${active ? "border-emerald-300 bg-emerald-50" : "border-slate-200"}`}>
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-slate-900">{entry.customerName || entry.quotationName || "Unnamed customer"}{isSavedQuotation && entry.status === "accepted" && <span className="ml-2 inline-flex rounded-full bg-emerald-100 px-2 py-0.5 align-middle text-[10px] font-bold uppercase tracking-wide text-emerald-800">Accepted</span>}</p>
        <p className="truncate text-xs text-slate-600">{isSavedQuotation ? "Quotation" : "Invoice"} {reference || "Unnumbered"}{entry.description ? ` · ${entry.description}` : ""}</p>
        <p className="text-xs text-slate-500">{isSavedQuotation ? `Status: ${entry.status === "accepted" ? "Accepted" : entry.status || "Draft"} · Made ${formattedDocumentDate(madeAt)}` : "Invoice"}{entry.periodStart ? ` · Tour ${entry.periodStart}` : ""}{convertedInvoice ? ` · Converted to invoice ${convertedInvoice.invoiceNumber || "Unnumbered"}` : ""}</p>
      </div>
      <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">
        <Button size="sm" variant={active ? "secondary" : "outline"} onClick={() => openExistingGuestInvoice(entry)}>{active ? readOnlyMode ? "Viewing" : "Editing" : "View"}</Button>
        <Button size="sm" variant="outline" disabled={entry.documentType !== "quotation" && (!entry.tourId || !tours.some((tour) => tour.id === entry.tourId))} onClick={() => openSavedInvoiceEmail(entry)}><Mail /> Email</Button>
        {isSavedQuotation && entry.status !== "accepted" && !entry.convertedToInvoiceId && <Button size="sm" variant="outline" onClick={() => void markQuotationAccepted(entry)}>Mark accepted</Button>}
        {isSavedQuotation && entry.status === "accepted" && !entry.convertedToInvoiceId && <Button size="sm" onClick={() => convertAcceptedQuotation(entry)}>Convert to invoice</Button>}
        <Button size="icon" variant="ghost" aria-label={`Delete ${isSavedQuotation ? "quotation" : "invoice"} ${reference || "unnumbered"} for ${entry.customerName || "unnamed customer"}`} onClick={() => setDeleteInvoiceId(entry.id)} className="text-slate-500 hover:text-red-600"><Trash2 className="h-4 w-4" /></Button>
      </div>
    </div>;
  });

  const beginBlankDocument = (documentType: "invoice" | "quotation") => {
    setDocumentStarted(true);
    setReadOnlyMode(false);
    setStandalonePresetDraft(false);
    setSplitCustomerNameFields(true);
    setEditingPresetId("");
    const blankInvoice = createEmptyInvoice(documentType);
    blankInvoice.description = withGuestCount(blankInvoice.description, blankInvoice.guestCount);
    setInvoice(blankInvoice);
    setPresetName("");
    setSelectedGuestId("");
    setSelectedSavedId("");
    setInvoiceSaved(false);
  };

  const beginBlankPreset = () => {
    setDocumentStarted(true);
    setReadOnlyMode(false);
    setSplitCustomerNameFields(false);
    setStandalonePresetDraft(true);
    setEditingPresetId("");
    setInvoice(createEmptyInvoice("quotation"));
    setPresetName("");
    setSelectedGuestId("");
    setSelectedSavedId("");
    setInvoiceSaved(false);
  };

  const openPresetLibrary = () => {
    setWorkflowGuest(null);
    setWorkflowSelectedPreset(null);
    setWorkflowIntent("library");
    setWorkflowStep("presets");
    setWorkflowPresetSearch("");
    setWorkflowPresetPage(1);
    setWorkflowOpen(true);
  };

  const returnHome = () => {
    setWorkflowOpen(false);
    setSavePresetDialogOpen(false);
    setDocumentStarted(false);
    setSplitCustomerNameFields(false);
    setStandalonePresetDraft(false);
    setEditingPresetId("");
    setWorkflowGuest(null);
    setWorkflowSelectedPreset(null);
    setPresetPreview(null);
    setWorkflowIntent("");
    setWorkflowStep("guest");
    setWorkflowInvoiceMatches([]);
    setWorkflowQuotationMatches([]);
    setInvoice(createEmptyInvoice());
    setSelectedGuestId("");
    setSelectedSavedId("");
    setReadOnlyMode(false);
    setInvoiceSaved(false);
    setTourSearch("");
  };

  const requestHome = () => {
    if (documentStarted && !documentSaved) {
      setLeaveWithUnsavedChangesOpen(true);
      return;
    }
    returnHome();
  };

  const closeGuestWorkflow = () => {
    setWorkflowOpen(false);
    setWorkflowGuest(null);
    setWorkflowStep("guest");
    setWorkflowIntent("");
    setWorkflowSelectedPreset(null);
    setPresetPreview(null);
    setWorkflowInvoiceMatches([]);
    setWorkflowQuotationMatches([]);
    if (editingPresetId) {
      setEditingPresetId("");
      setInvoice(createEmptyInvoice());
      setDocumentStarted(false);
    }
  };

  const findGuestInvoices = (tour: Tour) => {
    const customerName = tourCustomerName(tour).trim().toLowerCase();
    const customerEmail = (tour.email || "").trim().toLowerCase();
    return savedInvoices.filter((entry) => entry.documentType !== "quotation" && (
      entry.tourId === tour.id ||
      (customerEmail && entry.customerEmail.trim().toLowerCase() === customerEmail) ||
      (customerName && entry.customerName.trim().toLowerCase() === customerName)
    ));
  };

  const editDocumentInWorkflow = (document: InvoiceDocument) => {
    openExistingGuestInvoice(document);
  };

  const selectPresetInWorkflow = (preset: QuotationPreset) => {
    if (workflowGuest) {
      assignPresetToGuest(workflowGuest, preset);
      return;
    }
    setWorkflowSelectedPreset(preset);
    setWorkflowIntent("preset");
    setWorkflowStep("guest");
    setTourSearch("");
  };

  const cancelWorkflowEdit = () => {
    if (editingPresetId) {
      setEditingPresetId("");
      setInvoice(createEmptyInvoice());
      setWorkflowStep("presets");
      return;
    }
    const savedDocument = savedInvoices.find((entry) => entry.id === selectedSavedId);
    setInvoice(savedDocument || createEmptyInvoice());
    setInvoiceSaved(Boolean(savedDocument));
    setSelectedSavedId(savedDocument?.id || "");
    setWorkflowSelectedPreset(null);
    setWorkflowStep("action");
  };

  const previewPresetInWorkflow = (preset: QuotationPreset) => {
    setPresetPreview(preset);
    setWorkflowStep("preview");
  };

  const goBackInWorkflow = () => {
    if (workflowStep === "preview") {
      setWorkflowStep("presets");
      return;
    }
    if (workflowStep === "presets") {
      if (workflowGuest) setWorkflowStep("action");
      else closeGuestWorkflow();
      return;
    }
    if (workflowStep === "invoices") {
      setWorkflowStep("action");
      return;
    }
    if (workflowStep === "edit") {
      cancelWorkflowEdit();
      return;
    }
    setWorkflowStep("guest");
  };

  const startWorkflowPresetSearch = () => {
    setWorkflowPresetSearch("");
    setWorkflowPresetPage(1);
    setWorkflowStep("presets");
  };

  const visibleInvoiceItems = invoice.items.filter((item) => item.kind !== "included-activity");
  const openActivityPicker = (item?: InvoiceItem) => {
    const itemKey = item ? item.activityKey === "custom" ? CUSTOM_ACTIVITY_VALUE : item.activityKey || item.description : "";
    setActivityEditItemId(item?.id || "");
    setNewActivityKey(itemKey);
    setSelectedActivityKeys(item ? [itemKey] : []);
    setActivityGearSizes(item && item.gearSize ? { [itemKey]: item.gearSize } : {});
    setCustomActivityName(item?.activityKey === "custom" ? item.description : "");
    setActivityCategory(!item ? "activities" : item.adjustmentType ? "adjustments" : item.activityKey === "custom" ? "custom" : MEAL_VOUCHER_ACTIVITY_OPTIONS.includes(itemKey) ? "vouchers" : PRICED_RENTAL_OPTIONS.some((entry) => entry.value === itemKey) ? "rentals" : "activities");
    setActivitySearch("");
    setActivityPickerOpen(true);
  };
  const addItem = () => openActivityPicker();
  const confirmAddItem = () => {
    if (activityEditItemId) {
      const isCustom = newActivityKey === CUSTOM_ACTIVITY_VALUE;
      const description = isCustom ? customActivityName.trim() : newActivityKey;
      if (!description) return;
      if (isSizedGearActivity(newActivityKey) && !activityGearSizes[newActivityKey]?.trim()) {
        toast.error("Enter one gear size per quantity before adding this activity");
        return;
      }
      updateActivityItem(activityEditItemId, newActivityKey, isCustom ? description : "", activityGearSizes[newActivityKey] || "");
    } else {
      const activities = selectedActivityKeys
        .map((activityKey) => ({
          activityKey,
          description: activityKey === CUSTOM_ACTIVITY_VALUE ? customActivityName.trim() : activityKey,
        }))
        .filter((activity) => activity.description);
      if (!activities.length) return;
      if (activities.some(({ activityKey }) => isSizedGearActivity(activityKey) && !activityGearSizes[activityKey]?.trim())) {
        toast.error("Enter one size per quantity for each selected gear item");
        return;
      }
      const newItems = activities.map(({ activityKey, description }) => {
        const isDiscount = activityKey === DISCOUNT_ACTIVITY_VALUE;
        const isTip = activityKey === TIP_ACTIVITY_VALUE;
        return {
          id: newId(),
          description: isDiscount ? "Discount" : isTip ? "Tip" : description,
          quantity: isDiscount || isTip ? 1 : Math.max(1, Number(invoice.guestCount) || 1),
          unitPrice: isDiscount || isTip || activityKey === CUSTOM_ACTIVITY_VALUE ? 0 : getInvoiceSuggestedPrice(description) || 0,
          discount: 0,
          kind: "custom" as const,
          activityKey: activityKey === CUSTOM_ACTIVITY_VALUE ? "custom" : activityKey,
          ...(isSizedGearActivity(activityKey) ? { gearSize: activityGearSizes[activityKey].trim() } : {}),
          adjustmentType: isDiscount ? "discount" as const : isTip ? "tip" as const : undefined,
        };
      });
      const emptyItemIndex = invoice.items.findIndex((item) => !item.description.trim() && !item.unitPrice && !item.discount);
      const nextItems = emptyItemIndex < 0
        ? [...invoice.items, ...newItems]
        : invoice.items.map((item, index) => index === emptyItemIndex ? newItems[0] : item).concat(newItems.slice(1));
      updateItemsAndActivityDescription(nextItems);
    }
    setActivityPickerOpen(false);
    setActivityEditItemId("");
    setSelectedActivityKeys([]);
  };
  const updateItem = (id: string, key: keyof InvoiceItem, value: string | number) =>
    updateItemsAndActivityDescription(invoice.items.map((item) => item.id === id ? { ...item, [key]: value } : item));
  const updateActivityItem = (id: string, activityKey: string, customName = "", gearSize = "") =>
    updateItemsAndActivityDescription(invoice.items.map((item) => {
      if (item.id !== id) return item;
      const isDiscount = activityKey === DISCOUNT_ACTIVITY_VALUE;
      const isTip = activityKey === TIP_ACTIVITY_VALUE;
      const suggestedPrice = activityKey === CUSTOM_ACTIVITY_VALUE || isDiscount || isTip ? undefined : getInvoiceSuggestedPrice(activityKey);
      return {
        ...item,
        activityKey: activityKey === CUSTOM_ACTIVITY_VALUE ? "custom" : activityKey,
        description: activityKey === CUSTOM_ACTIVITY_VALUE ? customName : isDiscount ? "Discount" : isTip ? "Tip" : activityKey,
        adjustmentType: isDiscount ? "discount" : isTip ? "tip" : undefined,
        gearSize: isSizedGearActivity(activityKey) ? gearSize.trim() : undefined,
        ...(activityKey === item.activityKey ? {} : { unitPrice: suggestedPrice ?? 0 }),
      };
    }));
  const filteredPricedTours = PRICED_TOUR_OPTIONS.filter((entry) => `${entry.description} ${entry.duration}`.toLowerCase().includes(activitySearch.trim().toLowerCase()));
  const filteredRentals = PRICED_RENTAL_OPTIONS.filter((entry) => `${entry.description} ${entry.duration}`.toLowerCase().includes(activitySearch.trim().toLowerCase()));
  const filteredTourActivities = TOUR_ACTIVITY_OPTIONS.filter((activity) => activity.toLowerCase().includes(activitySearch.trim().toLowerCase()));
  const filteredMealVouchers = MEAL_VOUCHER_ACTIVITY_OPTIONS.filter((activity) => activity.toLowerCase().includes(activitySearch.trim().toLowerCase()));
  const filteredAdjustments = [
    { value: DISCOUNT_ACTIVITY_VALUE, label: "Discount" },
    { value: TIP_ACTIVITY_VALUE, label: "Tip" },
  ].filter(({ label }) => label.toLowerCase().includes(activitySearch.trim().toLowerCase()));
  const activityCategoryTabs = [
    { value: "activities" as const, label: "Activities", count: filteredPricedTours.length + filteredTourActivities.length },
    { value: "rentals" as const, label: "Rentals", count: filteredRentals.length },
    { value: "vouchers" as const, label: "Vouchers", count: filteredMealVouchers.length },
    { value: "adjustments" as const, label: "Adjustments", count: filteredAdjustments.length },
    { value: "custom" as const, label: "Custom", count: 1 },
  ];
  const visibleActivityOptions = activityCategory === "activities"
    ? [
      ...filteredPricedTours.map((entry) => ({ value: entry.value, title: entry.description, details: `${entry.duration} · $${entry.beforeGst.toFixed(2)} before GST` })),
      ...filteredTourActivities.map((activity) => ({ value: activity, title: activity, details: "Manual price" })),
    ]
    : activityCategory === "rentals"
      ? filteredRentals.map((entry) => ({ value: entry.value, title: entry.description, details: `${entry.duration} · $${entry.beforeGst.toFixed(2)} before GST` }))
      : activityCategory === "vouchers"
        ? filteredMealVouchers.map((activity) => ({ value: activity, title: activity, details: "Manual price" }))
        : activityCategory === "adjustments"
          ? filteredAdjustments.map(({ value, label }) => ({ value, title: label, details: "Set the amount in the invoice row" }))
          : [{ value: CUSTOM_ACTIVITY_VALUE, title: "Custom activity", details: "Enter your own name and amount" }];
  const descriptionRows = (description: string) => description.split(/\r?\n/).reduce(
    (rows, line) => rows + Math.max(1, Math.ceil(line.length / 36)),
    0,
  );
  const selectedSizedGear = (activityEditItemId ? [newActivityKey] : selectedActivityKeys).filter(isSizedGearActivity);
  const editingActivityItem = invoice.items.find((item) => item.id === activityEditItemId);
  const activityGearQuantity = editingActivityItem?.quantity ?? Math.max(1, Number(invoice.guestCount) || 1);
  const missingGearSizes = selectedSizedGear.some((activityKey) => !hasRequiredInvoiceGearSizes([{
    activityKey,
    quantity: activityGearQuantity,
    gearSize: activityGearSizes[activityKey] || "",
  }]));
  const renderActivityOption = (value: string, title: string, details: string) => {
    const selected = activityEditItemId ? newActivityKey === value : selectedActivityKeys.includes(value);
    return <button
      key={value}
      type="button"
      aria-pressed={selected}
      onClick={() => {
        if (activityEditItemId) {
          if (value === CUSTOM_ACTIVITY_VALUE && newActivityKey !== CUSTOM_ACTIVITY_VALUE) setCustomActivityName("");
          setNewActivityKey(value);
          if (isSizedGearActivity(value) && activityGearSizes[value] === undefined) setActivityGearSizes((current) => ({ ...current, [value]: "" }));
          return;
        }
        const next = selectedActivityKeys.includes(value)
          ? selectedActivityKeys.filter((key) => key !== value)
          : [...selectedActivityKeys, value];
        setSelectedActivityKeys(next);
        setNewActivityKey(next.includes(value) ? value : next[next.length - 1] || "");
        if (isSizedGearActivity(value) && !selectedActivityKeys.includes(value) && activityGearSizes[value] === undefined) setActivityGearSizes((current) => ({ ...current, [value]: "" }));
        if (value === CUSTOM_ACTIVITY_VALUE && !selectedActivityKeys.includes(value)) setCustomActivityName("");
      }}
      className={`flex min-h-12 w-full items-center gap-3 border-b px-3 py-2 text-left transition-colors ${selected ? "bg-sky-50" : "bg-white hover:bg-slate-50"}`}
    >
      <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${selected ? "border-sky-600 bg-sky-600 text-white" : "border-slate-300 bg-white"}`}>{selected && <Check className="h-3 w-3" />}</span>
      <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-900">{title}</span>
      <span className="shrink-0 text-right text-xs text-slate-500">{details}</span>
    </button>;
  };
  const renderActivityInput = (item: InvoiceItem) => <>
    <div className="no-print">
      {item.kind === "package" ? <span className="block py-1 text-xs font-semibold text-slate-800">{item.description}</span> : item.kind === "custom" ? <div className="grid min-w-0 gap-2 py-1">
        <div className="flex min-w-0 items-center justify-between gap-2">
          <span className="truncate text-xs font-semibold text-slate-800" title={item.description}>{item.description || (item.activityKey === "custom" ? "Custom activity" : "Select an activity")}</span>
          <Button type="button" size="sm" variant="outline" className="h-7 shrink-0 px-2 text-[10px]" onClick={() => openActivityPicker(item)}><Search className="h-3 w-3" /> Browse</Button>
        </div>
        {item.activityKey === "custom" && <label className="block min-w-0">
          <span className="mb-1 block text-[9px] font-bold uppercase tracking-wide text-slate-500">Custom activity name</span>
          <textarea aria-label="Custom activity name" rows={descriptionRows(item.description)} value={item.description} onChange={(event) => updateItem(item.id, "description", event.target.value)} className="invoice-field invoice-item-description rounded border !border-slate-300 bg-white px-2 py-1 text-xs" placeholder="Type activity" />
        </label>}
      </div> : <textarea aria-label="Item description" rows={descriptionRows(item.description)} value={item.description} onChange={(event) => updateItem(item.id, "description", event.target.value)} className="invoice-field invoice-item-description text-xs" placeholder="Item description" />}
    </div>
    {item.description.trim() && <span className="invoice-print-text invoice-item-print-text">{item.description}</span>}
  </>;
  const removeItem = (id: string) => updateItemsAndActivityDescription(invoice.items.filter((item) => item.id !== id));

  return (
    <main className="invoice-page min-h-[calc(100vh-72px)] bg-sky-50 px-4 pt-3 pb-6 sm:px-6">
      <style>{`
        body:has(.invoice-page) { background-color: #f0f9ff; }
        .invoice-paper { box-sizing: border-box; width: min(100%, 960px); margin: 0 auto; padding: 20px; background: white; color: #171717; box-shadow: 0 12px 40px rgba(15, 23, 42, .12); font-family: Arial, Helvetica, sans-serif; font-size: 11px; }
        .invoice-field { min-width: 0; width: 100%; border: 1px solid transparent; background: transparent; padding: 1px 3px; color: inherit; font: inherit; outline: none; }
        .invoice-field:hover, .invoice-field:focus { border-color: #aab7c6; background: #f8fafc; }
        .invoice-item-description { display: block; box-sizing: border-box; height: auto; min-height: 1.4em; white-space: pre-wrap; overflow-wrap: anywhere; line-height: 1.25; resize: vertical; }
        .invoice-print-text { display: none; white-space: pre-wrap; overflow-wrap: anywhere; }
        .invoice-head { grid-template-columns: minmax(0, 1.15fr) minmax(290px, .85fr); align-items: center; gap: 28px; margin-bottom: 14px; padding-bottom: 14px; border-bottom: 2px solid #0284c7; }
        .invoice-company-block { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; }
        .invoice-company-block .invoice-logo { width: 220px; height: 68px; flex: 0 0 68px; object-fit: contain; object-position: left center; }
        .invoice-company-details { width: 100%; color: #53636c; font-size: 10px; line-height: 1.4; }
        .invoice-company-details .invoice-company-name { color: #1d2b36; font-size: 20px; line-height: 1.15; }
        .invoice-cell { border: 1px solid #555; padding: 2px 4px; vertical-align: middle; }
        .invoice-meta-box { overflow: hidden; border: 1px solid #cbd8df; border-radius: 8px; background: #f8fafb; box-shadow: 0 3px 10px rgba(31, 61, 76, .08); }
        .invoice-meta-label { border-right: 1px solid #d7e0e5; border-bottom: 1px solid #d7e0e5; background: #edf3f6; color: #405867; padding: 7px 9px; font-size: 9px; letter-spacing: .035em; text-transform: uppercase; }
        .invoice-meta-input { min-height: 34px; border: 0 !important; border-bottom: 1px solid #d7e0e5 !important; background: white !important; padding: 6px 9px !important; color: #1d2b36; font-size: 10px; font-weight: 600; }
        .invoice-meta-row:last-child .invoice-meta-label, .invoice-meta-row:last-child .invoice-meta-input { border-bottom: 0 !important; }
        .invoice-table { width: 100%; border-collapse: collapse; table-layout: fixed; }
        .invoice-table th { background: #f3f4f6; border: 1px solid #555; padding: 4px; font-size: 10px; text-align: center; }
        .invoice-table td { border: 1px solid #555; padding: 1px 3px; }
        .invoice-total-row td { border: 1px solid #555; padding: 3px 6px; font-weight: 700; }
        .invoice-page input[type=number]::-webkit-inner-spin-button, .invoice-page input[type=number]::-webkit-outer-spin-button { appearance: none; margin: 0; }
        .invoice-home-workspace { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(340px, .75fr); gap: 22px; max-width: 1540px; margin: 0 auto; }
        .invoice-home-workspace > section, .invoice-home-workspace aside > section { border-color: #dce4ed; box-shadow: 0 8px 24px rgba(15, 35, 55, .045); }
        .invoice-workspace { display: grid; grid-template-columns: 208px minmax(0, 1fr) 280px; align-items: start; gap: 20px; max-width: 1600px; margin: 0 auto; }
        .invoice-workspace-rail, .invoice-workspace-summary { position: sticky; top: 92px; max-height: calc(100dvh - 112px); overflow-y: auto; scrollbar-width: thin; }
        .invoice-workspace-rail { border-color: #dce4ed; box-shadow: 0 8px 24px rgba(15, 35, 55, .045); }
        .invoice-workspace-rail nav button { min-height: 44px; }
        .invoice-workspace-summary > section { border-color: #dce4ed; box-shadow: 0 8px 24px rgba(15, 35, 55, .045); }
        .invoice-workspace-main { min-width: 0; width: 100%; }
        .invoice-table-scroll { max-width: 100%; min-width: 0; }
        .invoice-workspace .invoice-paper { width: 100%; border: 1px solid #dce4ed; border-radius: 14px; padding: 28px; box-shadow: 0 14px 40px rgba(15, 35, 55, .08); }
        .invoice-workspace .invoice-field:hover, .invoice-workspace .invoice-field:focus { border-color: #7dd3fc; background: #f0f9ff; }
        .invoice-page > .invoice-toolbar header { border-color: #dce4ed; box-shadow: 0 8px 24px rgba(15, 35, 55, .045); }
        .invoice-page > .invoice-toolbar header h1 { letter-spacing: -.035em; }
        .invoice-page input:focus, .invoice-page textarea:focus, .invoice-page select:focus { outline-color: #0284c7; }
        @media (max-width: 1380px) { .invoice-workspace { grid-template-columns: 188px minmax(0, 1fr) 250px; gap: 14px; } .invoice-workspace .invoice-paper { padding: 22px; } }
        @media (max-width: 1120px) { .invoice-workspace { grid-template-columns: minmax(0, 1fr) 250px; } .invoice-workspace-rail { position: static; grid-column: 1 / -1; max-height: none; } .invoice-workspace-rail nav { display: flex; overflow-x: auto; } }
        @media (max-width: 820px) { .invoice-home-workspace, .invoice-workspace { grid-template-columns: minmax(0, 1fr); } .invoice-workspace-rail, .invoice-workspace-summary { position: static; grid-column: auto; max-height: none; } .invoice-workspace-rail nav { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); } .invoice-workspace .invoice-paper { padding: 18px; } }
        @media (max-width: 700px) { .invoice-table-scroll { overflow-x: auto; overscroll-behavior-x: contain; } .invoice-table-scroll .invoice-table { min-width: 520px; } .invoice-summary-grid { grid-template-columns: minmax(0, 1fr) !important; } }
        @media (max-width: 520px) { .invoice-workspace-rail nav { grid-template-columns: repeat(2, minmax(0, 1fr)); } .invoice-workspace-rail nav button { min-width: 0; justify-content: flex-start; padding: 8px; } .invoice-workspace-rail { padding: 12px; } .invoice-home-workspace { gap: 14px; } .invoice-workspace .invoice-paper { padding: 12px; } }
        .invoice-terms-page { display: none; }
        @media (max-width: 700px) { .invoice-paper { padding: 16px; } .invoice-head { grid-template-columns: 1fr !important; align-items: start; gap: 16px; } }
        @media print {
          @page { size: letter portrait; margin: .2in .35in .35in; }
          html, body { width: 100%; margin: 0 !important; background: white !important; }
          body * { visibility: hidden !important; }
          #invoice-print-root, #invoice-print-root * { visibility: visible !important; }
          .invoice-page { min-height: 0 !important; margin: 0 !important; padding: 0 !important; background: white !important; }
          .invoice-table-scroll { overflow: visible !important; }
          #invoice-print-root { position: static; width: 100%; margin: 0; }
          #invoice-paper { position: static; box-sizing: border-box; width: 100%; margin: 0; padding: 0; border: 0; border-radius: 0; box-shadow: none; color: #1d2b36; font-size: 10px; line-height: 1.3; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
          .invoice-toolbar, .invoice-page > style, .no-print { display: none !important; }
          .invoice-workspace { display: block !important; max-width: none !important; }
          .invoice-workspace-rail, .invoice-workspace-summary { display: none !important; }
          .invoice-workspace-main { display: block !important; }
          .invoice-field { border-color: transparent !important; background: transparent !important; padding-left: 0; padding-right: 0; }
          .invoice-head { grid-template-columns: minmax(0, 1.15fr) minmax(250px, .85fr) !important; align-items: start; column-gap: 24px; row-gap: 0; margin-top: 0; margin-bottom: 14px; padding-bottom: 12px; border-bottom: 2px solid #244b60; }
          .invoice-company-block { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; min-width: 0; }
          .invoice-company-block .invoice-logo { width: 190px; height: 56px; flex: 0 0 56px; object-position: left center; }
          .invoice-company-details { width: 100%; min-width: 0; color: #53636c; font-size: 9px; line-height: 1.35; }
          .invoice-company-details .invoice-field { font-size: 9px; line-height: 1.35; }
          .invoice-company-details .invoice-company-name { display: block; color: #1d2b36; font-size: 14px; font-weight: 700; }
          .invoice-company-details > div { white-space: nowrap; }
          .invoice-meta-box { grid-column: 2; grid-row: auto; grid-template-columns: 94px minmax(0, 1fr); align-self: start; overflow: visible; border: 0; border-radius: 0; background: transparent; box-shadow: none; }
          .invoice-meta-label { border-right: 0; border-color: #e1e7eb; background: transparent; color: #52616a; padding: 4px 6px 4px 0; font-size: 7.5px; letter-spacing: .035em; text-transform: uppercase; }
          .invoice-meta-input { min-height: 25px; border-bottom: 1px solid #e1e7eb !important; padding: 3px 7px !important; font-size: 9px; font-weight: 600; }
          .invoice-meta-row:last-child .invoice-meta-label, .invoice-meta-row:last-child .invoice-meta-input { border-bottom: 0 !important; }
          #invoice-paper > section:first-of-type { margin: 0 0 10px !important; }
          #invoice-paper > section:first-of-type h2 { margin-bottom: 2px; color: #536a78; font-size: 8px; letter-spacing: .08em; }
          .invoice-print-text.invoice-print-name { display: inline !important; color: #172d3a; font-size: 12px; letter-spacing: .01em; }
          .invoice-page input[type=date]::-webkit-calendar-picker-indicator { display: none !important; }
          .invoice-item-remove { display: none !important; }
          .invoice-item-description { resize: none !important; }
          .invoice-item-print-text { font-size: 9px; line-height: 1.25; }
          .invoice-screen-textarea { display: none !important; }
          .invoice-print-text { display: block !important; }
          .invoice-description-print { font-size: 9px; line-height: 1.35; }
          .invoice-terms-page { box-sizing: border-box; width: min(100%, 960px); margin: 20px auto 0; padding: 28px; background: white; color: #1d2b36; font-family: Arial, Helvetica, sans-serif; }
          .invoice-terms-page-header { display: flex; flex-direction: column; gap: 3px; border-bottom: 2px solid #244b60; padding-bottom: 10px; margin-bottom: 15px; color: #53636c; font-size: 10px; }
          .invoice-terms-page-header strong { color: #1d2b36; font-size: 20px; }
          .invoice-terms-page h2 { margin: 0 0 6px; color: #1d2b36; font-size: 16px; font-weight: 700; }
          .invoice-terms-page h3 { margin: 0 0 12px; color: #536a78; font-size: 11px; font-weight: 700; }
          .invoice-terms-columns { column-count: 2; column-gap: 24px; }
          .invoice-terms-section { break-inside: avoid; margin-bottom: 10px; }
          .invoice-terms-section h4 { margin: 0 0 4px; color: #243f4e; font-size: 10px; font-weight: 700; }
          .invoice-terms-section p, .invoice-terms-section li, .invoice-terms-acceptance-notice, .invoice-terms-acceptance-points li { color: #354b57; font-size: 9px; line-height: 1.35; }
          .invoice-terms-section p { margin: 0 0 5px; }
          .invoice-terms-section ul, .invoice-terms-acceptance-points { margin: 4px 0 7px; padding-left: 18px; }
          .invoice-terms-ack-title { margin: 14px 0 5px !important; padding-top: 10px; border-top: 1px solid #cbd5e1; }
          .invoice-terms-acceptance-notice { margin: 0 0 6px; }
          .invoice-terms-acceptance-points { display: grid; grid-template-columns: 1fr 1fr; gap: 5px 20px; }
          .invoice-terms-page-footer { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 5px 14px; margin-top: 15px; padding-top: 9px; border-top: 1px solid #cbd5e1; color: #53636c; font-size: 9px; }
          .invoice-terms-page { display: block !important; box-sizing: border-box; break-before: page; page-break-before: always; margin: 0 !important; padding: 0 !important; box-shadow: none !important; }
          .invoice-terms-page-header { flex-direction: row; justify-content: space-between; font-size: 9.5px; }
          .invoice-terms-page-header strong { font-size: 17px; }
          .invoice-terms-page h2 { font-size: 13px; }
          .invoice-terms-page h3 { margin-bottom: 11px; font-size: 9.5px; }
          .invoice-terms-columns { column-gap: 16px; }
          .invoice-terms-section { margin-bottom: 8px; }
          .invoice-terms-section h4 { margin-bottom: 2px; font-size: 9.3px; }
          .invoice-terms-section p, .invoice-terms-section li, .invoice-terms-acceptance-notice, .invoice-terms-acceptance-points li { font-size: 9.4px; line-height: 1.3; }
          .invoice-terms-section p { margin-bottom: 4.5px; }
          .invoice-terms-section ul, .invoice-terms-acceptance-points { margin: 4px 0 7px; padding-left: 17px; }
          .invoice-terms-ack-title { margin: 10px 0 5px !important; padding-top: 8px; }
          .invoice-terms-acceptance-notice { margin-bottom: 5px; }
          .invoice-terms-acceptance-points { gap: 5px 15px; }
          .invoice-terms-page-footer { margin-top: 11px; padding-top: 8px; font-size: 8px; }
          .invoice-third-party-terms-page { display: grid !important; box-sizing: border-box; height: 10in; grid-template-rows: auto auto auto minmax(0, 1fr) auto auto auto; row-gap: 3px; break-inside: avoid; page-break-inside: avoid; }
          .invoice-third-party-terms-page .invoice-terms-page-header { margin-bottom: 0; padding-bottom: 6px; }
          .invoice-third-party-terms-page h2 { margin: 0; font-size: 14px; }
          .invoice-third-party-terms-page h3 { margin: 0; font-size: 10px; }
          .invoice-third-party-terms-page .invoice-third-party-terms-columns { display: grid; min-height: 0; grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 24px; }
          .invoice-third-party-terms-page .invoice-third-party-terms-column { display: flex; min-height: 0; flex-direction: column; justify-content: space-between; }
          .invoice-third-party-terms-page .invoice-terms-section { margin: 0; break-inside: avoid; }
          .invoice-third-party-terms-page .invoice-terms-section h4 { margin: 0 0 4px; font-size: 9px; }
          .invoice-third-party-terms-page .invoice-terms-section p { margin: 0; font-size: 10px; line-height: 1.3; }
          .invoice-third-party-terms-page .invoice-terms-ack-title { margin: 0 !important; padding-top: 6px; }
          .invoice-third-party-terms-page .invoice-terms-acceptance-notice { margin: 0; font-size: 10px; line-height: 1.3; }
          .invoice-third-party-terms-page .invoice-terms-page-footer { margin-top: 0; }
          .invoice-winter-gear-terms-page { display: grid !important; box-sizing: border-box; height: 10in; grid-template-rows: auto auto auto minmax(0, 1fr) auto; row-gap: 5px; break-inside: avoid; page-break-inside: avoid; }
          .invoice-winter-gear-terms-page .invoice-terms-page-header { margin-bottom: 0; padding-bottom: 6px; }
          .invoice-winter-gear-terms-page h2 { margin: 0; font-size: 14px; }
          .invoice-winter-gear-terms-page h3 { margin: 0; font-size: 10px; }
          .invoice-winter-gear-terms-page .invoice-winter-gear-terms-columns { display: grid; min-height: 0; grid-template-columns: minmax(0, 1fr); row-gap: 12px; }
          .invoice-winter-gear-terms-page .invoice-winter-gear-terms-column { display: flex; min-height: 0; flex-direction: column; justify-content: flex-start; gap: 12px; }
          .invoice-winter-gear-terms-page .invoice-terms-section { margin: 0; break-inside: avoid; }
          .invoice-winter-gear-terms-page .invoice-terms-section h4 { margin: 0 0 4px; font-size: 11px; }
          .invoice-winter-gear-terms-page .invoice-terms-section p { margin: 0; font-size: 12px; line-height: 1.45; }
          .invoice-winter-gear-terms-page .invoice-terms-page-footer { margin-top: 0; }
          .invoice-remarks-print { font-size: 9px; line-height: 1.3; }
          .invoice-remarks-box { border-color: #b8c6cf !important; border-radius: 3px; padding: 6px !important; }
          .invoice-table { margin-top: 7px; }
          .invoice-table tr { break-inside: avoid; }
          .invoice-table th { padding: 5px 6px; border-color: #aebdc7; background: #eaf1f4 !important; color: #304957; font-size: 8px; letter-spacing: .035em; text-transform: uppercase; }
          .invoice-table thead tr:first-child th { border-color: #244b60; background: #244b60 !important; color: white; }
          .invoice-cell, .invoice-table td { border-color: #c5d0d6; padding: 4px 6px; }
          .invoice-total-row td { border-color: #c5d0d6; padding: 5px 7px; }
          .invoice-total-row td:first-child { background: #f5f8f9; color: #364e5b; }
          .invoice-total-row:last-child td { border-top: 1px solid #8ca2ae; background: #e9f2ec; color: #1b4932; font-size: 10px; font-weight: 700; }
        }
      `}</style>

      {!documentStarted && !loading && <div className="invoice-toolbar mx-auto mb-5 max-w-[1500px] space-y-4">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-sky-700">Tour Manager · Finance</p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-950">Invoices &amp; quotations</h1>
            <p className="mt-1 text-sm text-slate-600">Find a guest, continue a saved document, or start a new one.</p>
          </div>
          {!editingPresetId && !standalonePresetDraft && <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => beginBlankDocument("quotation")}><FilePlus2 /> New quotation</Button>
            <Button onClick={() => beginBlankDocument("invoice")}><FilePlus2 /> New invoice</Button>
          </div>}
        </header>
        {!standalonePresetDraft && !editingPresetId && <div className="invoice-home-workspace">
          <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" aria-label="Search guests and saved documents">
            <div className="mb-4">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Workspace</p>
              <h2 className="mt-1 text-lg font-semibold text-slate-950">Find a guest or document</h2>
              <p className="mt-1 text-sm text-slate-600">Search by customer, email, tour, date, group, invoice, or quotation number.</p>
            </div>
            <div className="relative">
              <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <Input autoFocus value={tourSearch} onChange={(event) => setTourSearch(event.target.value)} className="h-11 bg-slate-50 pl-10" placeholder="Start typing a name or reference…" aria-label="Search guests and saved documents" />
            </div>
            {normalizedSearch ? <div className="mt-4 space-y-4">
              {matchingTours.length > 0 && <div>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Scheduled guests</h3>
                <div className="max-h-[32vh] space-y-2 overflow-y-auto pr-1">
                  {matchingTours.map((tour) => {
                    const invoiceNumbers = tourInvoiceNumbers(tour, savedInvoices);
                    const quotations = savedInvoices.filter((entry) => entry.documentType === "quotation" && entry.tourId === tour.id);
                    return <button key={tour.id} type="button" onClick={() => handleTourSelect(tour.id)} className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 text-left transition hover:border-sky-300 hover:bg-sky-50/60">
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-slate-900">{tourCustomerName(tour) || "Unnamed guest"}</span>
                        <span className="mt-0.5 block truncate text-xs text-slate-600">{tour.name || "Tour"} · {tour.start_date || "Date not set"} · {tour.pax || 1} guest{tour.pax === 1 ? "" : "s"}{tour.email ? ` · ${tour.email}` : ""}</span>
                        {invoiceNumbers.length > 0 && <span className="mt-1 block truncate text-xs font-medium text-emerald-700">Invoice {invoiceNumbers.join(", ")}</span>}
                        {quotations.length > 0 && <span className="mt-1 block truncate text-xs font-medium text-amber-700">{quotations.length} saved quotation{quotations.length === 1 ? "" : "s"}</span>}
                      </span>
                      <span className="shrink-0 rounded-lg bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-800">Open guest</span>
                    </button>;
                  })}
                </div>
              </div>}
              {matchingInvoices.length > 0 && <div>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Matching documents</h3>
                <div className="max-h-[32vh] space-y-2 overflow-y-auto pr-1">{renderSavedInvoiceRows(matchingInvoices)}</div>
              </div>}
              {!matchingTours.length && !matchingInvoices.length && <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">No guests or saved documents match “{tourSearch.trim()}”.</p>}
            </div> : <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-5 text-center">
              <Search className="mx-auto h-5 w-5 text-slate-400" />
              <p className="mt-2 text-sm font-medium text-slate-700">Search your guest records</p>
              <p className="mt-1 text-xs text-slate-500">Choose a scheduled guest to create a quotation or invoice, or open a saved document.</p>
            </div>}
          </section>
          <aside className="space-y-4">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div><p className="text-xs font-bold uppercase tracking-wide text-slate-500">Recent work</p><h2 className="mt-1 text-lg font-semibold text-slate-950">Saved documents</h2></div>
                <div className="flex rounded-lg bg-slate-100 p-1">
                  {(["invoice", "quotation"] as const).map((type) => <button key={type} type="button" onClick={() => setHomeSavedType(type)} className={`rounded-md px-2.5 py-1.5 text-xs font-semibold ${homeSavedType === type ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}>{type === "invoice" ? "Invoices" : "Quotes"}</button>)}
                </div>
              </div>
              <div className="mt-4 space-y-2">
                {savedInvoicesByDate.filter((entry) => entry.documentType === homeSavedType).slice(0, 5).length
                  ? renderSavedInvoiceRows(savedInvoicesByDate.filter((entry) => entry.documentType === homeSavedType).slice(0, 5))
                  : <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">No saved {homeSavedType === "invoice" ? "invoices" : "quotations"} yet.</p>}
              </div>
              <Button type="button" variant="outline" className="mt-4 w-full" onClick={() => { setAllSavedSearch(""); setAllSavedDate(""); setSavedDocumentsDialog(homeSavedType === "invoice" ? "invoices" : "quotations"); void refreshSavedInvoices(true); }}>
                Browse all {homeSavedType === "invoice" ? "invoices" : "quotations"}
              </Button>
            </section>
            <section className="rounded-2xl border border-sky-100 bg-sky-50/70 p-5">
              <p className="text-xs font-bold uppercase tracking-wide text-sky-700">Quick start</p>
              <h2 className="mt-1 text-base font-semibold text-slate-950">Start with a guest</h2>
              <p className="mt-1 text-sm text-slate-600">Selecting a scheduled guest fills in their booking details automatically.</p>
              <Button type="button" variant="outline" className="mt-3 w-full border-sky-200 bg-white" onClick={() => { setWorkflowStep("guest"); setWorkflowOpen(true); }}><Search /> Browse scheduled guests</Button>
            </section>
          </aside>
        </div>}
      </div>}

      {documentStarted && <div className="invoice-toolbar sticky top-14 z-20 mx-auto mb-3 max-w-[1500px] bg-slate-100/95 py-2">
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white/95 p-2 shadow-sm backdrop-blur">
          <Button variant="outline" onClick={requestHome}><Home /> Invoice desk</Button>
          {editingPresetId && <Button variant="outline" onClick={() => { setEditingPresetId(""); setDocumentStarted(false); setInvoice(createEmptyInvoice("quotation")); setPresetName(""); }}>
            Cancel preset edit
          </Button>}
          {isEditingSavedDocument && <Button variant="outline" onClick={() => setReadOnlyMode((current) => !current)} disabled={!readOnlyMode && !documentSaved} className={readOnlyMode ? "border-amber-500 bg-amber-50 font-semibold text-amber-950 hover:bg-amber-100" : undefined} title={!readOnlyMode && !documentSaved ? "Save or undo changes before switching to view-only mode" : undefined}>{readOnlyMode ? "Switch to edit" : "View only"}</Button>}
          {!standalonePresetDraft && !editingPresetId && !readOnlyMode && isQuotation && documentSaved && !invoice.convertedToInvoiceId && invoice.status !== "accepted" && <Button variant="outline" onClick={() => void markQuotationAccepted(invoice)}>Mark accepted</Button>}
          {!standalonePresetDraft && !editingPresetId && !readOnlyMode && isQuotation && documentSaved && invoice.status === "accepted" && !invoice.convertedToInvoiceId && <Button onClick={() => convertAcceptedQuotation(invoice)}>Convert to invoice</Button>}
          {!editingPresetId && !standalonePresetDraft && !readOnlyMode && <Button variant="outline" onClick={() => void saveInvoice()} disabled={saving}>
            {saving ? <Loader2 className="animate-spin" /> : <Save />} Save {documentLabel.toLowerCase()}
          </Button>}
          {!isQuotation && !editingPresetId && !standalonePresetDraft && <Button variant="outline" onClick={() => document.getElementById("invoice-payments")?.scrollIntoView({ behavior: "smooth", block: "start" })}>
            <CreditCard /> Payments
          </Button>}
          <Button variant="outline" onClick={handlePrint} disabled={!canPrintDocument} title={!canPrintDocument ? `Save the ${documentLabel.toLowerCase()} before printing or saving as PDF` : undefined}>
            <Printer /> Print / Save PDF
          </Button>
          {!editingPresetId && !standalonePresetDraft && <Button onClick={openEmailDialog} disabled={!canEmailDocument || sending} title={!documentSaved ? `Save the ${documentLabel.toLowerCase()} before sending` : undefined}>
            <Mail /> Email {documentLabel.toLowerCase()}
          </Button>}
          {isEditingSavedDocument && !readOnlyMode && !documentSaved && <Button type="button" variant="outline" onClick={() => setUndoAllChangesOpen(true)} className="ml-auto border-amber-400 text-amber-950 hover:bg-amber-100">Undo all changes</Button>}
        </div>
      </div>}
      {documentStarted && !loading && <section className={`invoice-toolbar mx-auto mb-3 flex w-full max-w-[960px] flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 ${readOnlyMode ? "border-amber-400 bg-amber-50" : documentSaved ? "border-emerald-200 bg-emerald-50" : "border-amber-300 bg-amber-50"}`}>
        <div>
          <p className={`text-xs font-semibold uppercase tracking-wide ${readOnlyMode ? "text-amber-950" : documentSaved ? "text-emerald-800" : "text-amber-900"}`}>
            {readOnlyMode && <span className="mr-2 rounded-full bg-amber-200 px-2 py-1 font-extrabold">VIEW ONLY</span>}
            {readOnlyMode ? `Viewing saved ${documentLabel.toLowerCase()} · ${invoice.customerName || "Customer"}` : isEditingSavedDocument ? `Editing saved ${documentLabel.toLowerCase()} · ${invoice.customerName || "Customer"}` : `Editing new ${documentLabel.toLowerCase()}`}
          </p>
          <p className="mt-1 text-sm text-slate-700">
            {readOnlyMode ? "This document is view-only. Select “Switch to edit” above to make changes." : documentSaved ? "No unsaved changes. This matches the last saved version." : isEditingSavedDocument ? "Changes detected since the last save. Review your edits, additions, and removals, then save to keep them." : `New unsaved draft. Save this ${documentLabel.toLowerCase()} to keep your changes.`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {documentSaved
            ? <span className="rounded-full bg-emerald-200 px-2.5 py-1 text-xs font-bold text-emerald-950">NO UNSAVED CHANGES</span>
            : <button type="button" onClick={() => setChangeReviewOpen(true)} className="rounded-full bg-amber-200 px-2.5 py-1 text-xs font-bold text-amber-950 underline decoration-amber-700 underline-offset-2 hover:bg-amber-300">UNSAVED CHANGES · REVIEW</button>}
        </div>
      </section>}

      <Dialog open={activityPickerOpen} onOpenChange={(open) => { setActivityPickerOpen(open); if (!open) { setActivityEditItemId(""); setSelectedActivityKeys([]); } }}>
        <DialogContent className="flex max-h-[90vh] max-w-2xl flex-col gap-0 overflow-hidden p-0">
          <div className="space-y-4 border-b bg-slate-50/80 p-5">
            <DialogHeader>
              <DialogTitle>{activityEditItemId ? "Change invoice item" : "Add invoice items"}</DialogTitle>
              <DialogDescription>{activityEditItemId ? "Pick one replacement for this line item." : "Choose one or more items, then add them together."} Prices are editable on the invoice.</DialogDescription>
            </DialogHeader>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <Input autoFocus value={activitySearch} onChange={(event) => setActivitySearch(event.target.value)} className="h-10 bg-white pl-9 pr-9" placeholder="Search by name or duration" aria-label="Search invoice activities" />
              {activitySearch && <button type="button" aria-label="Clear search" onClick={() => setActivitySearch("")} className="absolute right-3 top-3 text-slate-400 hover:text-slate-700"><X className="h-4 w-4" /></button>}
            </div>
            <div className="flex gap-1 overflow-x-auto rounded-lg bg-slate-200/70 p-1" role="tablist" aria-label="Invoice item categories">
              {activityCategoryTabs.map((tab) => <button key={tab.value} type="button" role="tab" aria-selected={activityCategory === tab.value} onClick={() => setActivityCategory(tab.value)} className={`flex shrink-0 items-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition-colors ${activityCategory === tab.value ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}>
                {tab.label}<span className={`rounded-full px-1.5 py-0.5 text-[10px] ${activityCategory === tab.value ? "bg-sky-100 text-sky-800" : "bg-white/70 text-slate-500"}`}>{tab.count}</span>
              </button>)}
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {visibleActivityOptions.length > 0 ? visibleActivityOptions.map((option) => renderActivityOption(option.value, option.title, option.details)) : <div className="p-8 text-center text-sm text-slate-500">No matches in {activityCategoryTabs.find((tab) => tab.value === activityCategory)?.label.toLowerCase()}. Try another category or clear your search.</div>}
          </div>
          {selectedSizedGear.map((activityKey) => <label key={activityKey} className="border-t border-slate-200 bg-sky-50/60 px-5 py-3 text-sm font-medium text-slate-700">
            <span className="block font-semibold">{activityKey}</span>
            <span className="mt-0.5 block text-xs text-slate-500">Enter {activityGearQuantity} size{activityGearQuantity === 1 ? "" : "s"}, one for each quantity.</span>
            <Input className="mt-2 bg-white" value={activityGearSizes[activityKey] || ""} onChange={(event) => setActivityGearSizes((current) => ({ ...current, [activityKey]: event.target.value }))} placeholder={activityGearQuantity === 1 ? "For example, M" : "Comma-separated, e.g. S, M, L"} />
          </label>)}
          {(activityEditItemId ? newActivityKey === CUSTOM_ACTIVITY_VALUE : selectedActivityKeys.includes(CUSTOM_ACTIVITY_VALUE)) && <label className="border-t px-5 py-3 text-sm font-medium text-slate-700">Custom activity name
            <Input className="mt-2" value={customActivityName} onChange={(event) => setCustomActivityName(event.target.value)} placeholder="Enter activity name" />
          </label>}
          <div className="border-t bg-white p-4">
            <div className="mb-3 flex min-h-8 items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-slate-500">{activityEditItemId ? "Selected item" : `Selected items (${selectedActivityKeys.length})`}</p>
                {(activityEditItemId ? (newActivityKey ? [newActivityKey] : []) : selectedActivityKeys).length > 0
                  ? <div className="flex flex-wrap gap-1.5">{(activityEditItemId ? [newActivityKey] : selectedActivityKeys).map((key) => {
                    const label = key === CUSTOM_ACTIVITY_VALUE ? customActivityName || "Custom activity" : key === DISCOUNT_ACTIVITY_VALUE ? "Discount" : key === TIP_ACTIVITY_VALUE ? "Tip" : key;
                    return <span key={key} className="inline-flex max-w-full items-center gap-1 rounded-full bg-sky-50 px-2.5 py-1 text-xs font-medium text-sky-900"><span className="truncate">{label}</span>{!activityEditItemId && <button type="button" aria-label={`Remove ${label}`} onClick={() => setSelectedActivityKeys((current) => current.filter((selectedKey) => selectedKey !== key))} className="shrink-0 rounded-full p-0.5 hover:bg-sky-100"><X className="h-3 w-3" /></button>}</span>;
                  })}</div>
                  : <p className="text-xs text-slate-400">Nothing selected yet</p>}
              </div>
            </div>
            <DialogFooter className="gap-2 sm:gap-2">
              <Button type="button" variant="outline" onClick={() => { setActivityPickerOpen(false); setActivityEditItemId(""); setSelectedActivityKeys([]); }}>Cancel</Button>
              <Button type="button" onClick={confirmAddItem} disabled={activityEditItemId ? !newActivityKey || (newActivityKey === CUSTOM_ACTIVITY_VALUE && !customActivityName.trim()) || missingGearSizes : !selectedActivityKeys.length || (selectedActivityKeys.includes(CUSTOM_ACTIVITY_VALUE) && !customActivityName.trim()) || missingGearSizes}><Plus className="h-4 w-4" /> {activityEditItemId ? "Update item" : selectedActivityKeys.length ? `Add ${selectedActivityKeys.length} item${selectedActivityKeys.length === 1 ? "" : "s"}` : "Select items"}</Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={leaveWithUnsavedChangesOpen} onOpenChange={setLeaveWithUnsavedChangesOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Leave without saving?</AlertDialogTitle>
            <AlertDialogDescription>Your {documentLabel.toLowerCase()} has unsaved changes. If you leave now, they will not be stored.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Stay and keep editing</AlertDialogCancel>
            <AlertDialogAction onClick={returnHome} className="bg-red-600 text-white hover:bg-red-700">Leave without saving</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={undoAllChangesOpen} onOpenChange={setUndoAllChangesOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Undo all unsaved changes?</AlertDialogTitle>
            <AlertDialogDescription>This restores the invoice to its last saved version and discards every unsaved edit.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction onClick={(event) => { event.preventDefault(); if (savedVersion) { setInvoice(savedVersion); setInvoiceSaved(true); } setUndoAllChangesOpen(false); }} className="bg-amber-700 text-white hover:bg-amber-800">Undo all changes</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={changeReviewOpen} onOpenChange={setChangeReviewOpen}>
        <DialogContent className="max-h-[80vh] max-w-xl">
          <DialogHeader>
            <DialogTitle>Review changes to this {documentLabel.toLowerCase()}</DialogTitle>
            <DialogDescription>
              {savedVersion ? "This list compares your current document with its last saved version." : "This is a new draft, compared with a blank document. Review these details before saving."}
            </DialogDescription>
          </DialogHeader>
          {pendingChanges.length ? <ul className="max-h-[50vh] list-disc space-y-2 overflow-y-auto rounded-md border bg-slate-50 p-4 pl-8 text-sm text-slate-700">
            {pendingChanges.map((change, index) => <li key={`${index}-${change}`}>{change}</li>)}
          </ul> : <p className="rounded-md border bg-slate-50 p-4 text-sm text-slate-600">No document changes were detected against the comparison version.</p>}
          <DialogFooter><Button type="button" variant="outline" onClick={() => setChangeReviewOpen(false)}>Close review</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={workflowOpen} onOpenChange={(open) => { if (!open) closeGuestWorkflow(); }}>
        <DialogContent className="max-h-[90vh] max-w-2xl">
          <DialogHeader>
            <DialogTitle>{workflowStep === "guest" ? "Step 1 · Choose a guest" : workflowStep === "action" ? `Step 2 · What would you like to do with ${tourCustomerName(workflowGuest || ({} as Tour))}?` : workflowStep === "presets" ? "Quotation preset library" : workflowStep === "preview" ? `Preset · ${presetPreview?.name || "Details"}` : workflowStep === "invoices" ? "Existing invoices for this guest" : `Edit ${documentLabel.toLowerCase()} · ${workflowGuest ? tourCustomerName(workflowGuest) : invoice.customerName}`}</DialogTitle>
            <DialogDescription>
              {workflowStep === "guest"
                ? workflowSelectedPreset ? `Choose a guest to assign “${workflowSelectedPreset.name}”. You can edit the quotation before saving.` : "Search for a scheduled guest, then choose an action for them."
                : workflowStep === "action"
                  ? workflowInvoiceMatches.length || workflowGuest?.invoice.trim() || workflowQuotationMatches.length
                    ? `${workflowInvoiceMatches.length || workflowGuest?.invoice.trim() ? "An invoice is already assigned to this guest. View or change a saved invoice, or create another." : ""}${(workflowInvoiceMatches.length || workflowGuest?.invoice.trim()) && workflowQuotationMatches.length ? " " : ""}${workflowQuotationMatches.length ? "A quotation is already assigned to this guest. View or change it, convert it when accepted, or start another document." : ""}`
                    : "Choose an action. The document editor will stay in this dialog until you save or close it."
                  : workflowStep === "presets"
                    ? workflowGuest ? "Choose a preset to create a new guest-specific quotation. Existing presets remain unchanged." : "Browse, view, edit, or assign a reusable quotation preset."
                    : workflowStep === "preview"
                      ? "Review the package items and estimated total."
                      : workflowStep === "invoices"
                        ? "Choose an existing invoice to view or change it, or create another invoice."
                        : "Edit the document below. Saving closes this dialog and returns you to the invoice page."}
            </DialogDescription>
          </DialogHeader>

          {workflowStep === "guest" && <>
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input autoFocus value={tourSearch} onChange={(event) => setTourSearch(event.target.value)} className="pl-9" placeholder="Search guest name, email, invoice, or tour" aria-label="Search scheduled guests" />
            </div>
            <div className="max-h-[50vh] space-y-2 overflow-y-auto pr-1">
              {!tourSearch.trim() ? <p className="rounded-md bg-slate-50 p-3 text-sm text-slate-500">Type a name, email, invoice number, or tour to find a scheduled guest.</p> : matchingTours.length ? matchingTours.map((tour) => <button key={tour.id} type="button" onClick={() => handleTourSelect(tour.id)} className="flex w-full items-center justify-between gap-3 rounded-md border p-3 text-left hover:border-sky-300 hover:bg-sky-50">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-slate-900">{tourCustomerName(tour) || "Unnamed guest"}</span>
                  <span className="block truncate text-xs text-slate-600">{tour.name || "Tour"} · {tour.start_date || "Date not set"} · {tour.pax || 1} guest{tour.pax === 1 ? "" : "s"}{tour.email ? ` · ${tour.email}` : ""}</span>
                  {tourInvoiceNumbers(tour, savedInvoices).length > 0 && <span className="block truncate text-xs font-medium text-emerald-700">Invoice already assigned: {tourInvoiceNumbers(tour, savedInvoices).join(", ")}</span>}
                  {savedInvoices.some((entry) => entry.documentType === "quotation" && entry.tourId === tour.id) && <span className="block truncate text-xs font-medium text-amber-700">Quotation already assigned: {savedInvoices.filter((entry) => entry.documentType === "quotation" && entry.tourId === tour.id).map((entry) => `Quotation ${entry.quotationNumber || "Draft"} · Made ${formattedDocumentDate(entry.createdAt || entry.invoiceDate)}`).join("; ")}</span>}
                </span>
                <span className="shrink-0 text-sm font-medium text-sky-700">Select guest</span>
              </button>) : <p className="rounded-md bg-slate-50 p-3 text-sm text-slate-500">No matching scheduled guests found.</p>}
            </div>
          </>}

          {workflowStep === "action" && workflowGuest && <div className="space-y-4">
            <div className="rounded-md border border-sky-200 bg-sky-50 p-3">
              <p className="font-semibold text-slate-900">{tourCustomerName(workflowGuest)}</p>
              <p className="mt-1 text-sm text-slate-600">{workflowGuest.name || "Tour"} · {workflowGuest.start_date || "Date not set"}{workflowGuest.email ? ` · ${workflowGuest.email}` : ""}</p>
            </div>
            {(workflowInvoiceMatches.length > 0 || workflowGuest.invoice.trim()) && <section className="space-y-2 rounded-md border border-emerald-200 bg-emerald-50 p-3">
              <div>
                <h3 className="text-sm font-semibold text-emerald-950">Invoice already assigned</h3>
                <p className="text-xs text-emerald-900">{workflowInvoiceMatches.length ? `This guest already has ${workflowInvoiceMatches.length === 1 ? "an invoice" : `${workflowInvoiceMatches.length} invoices`}. View or change a saved invoice below, or create another.` : `Invoice ${workflowGuest.invoice} is assigned on the schedule, but no saved invoice document was found.`}</p>
              </div>
              {workflowInvoiceMatches.length > 0 && <div className="max-h-48 space-y-2 overflow-y-auto">
                {workflowInvoiceMatches.map((existingInvoice) => <div key={existingInvoice.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-emerald-200 bg-white p-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">Invoice {existingInvoice.invoiceNumber || "Unnumbered"}</p>
                    <p className="truncate text-xs text-slate-500">{existingInvoice.invoiceDate || "No date"} · {existingInvoice.description || "No description"}</p>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => editDocumentInWorkflow(existingInvoice)}>View / change</Button>
                </div>)}
              </div>}
            </section>}
            {workflowQuotationMatches.length > 0 && <section className="space-y-2 rounded-md border border-amber-200 bg-amber-50 p-3">
              <div>
                <h3 className="text-sm font-semibold text-amber-950">Quotations for this guest</h3>
                <p className="text-xs text-amber-900">Open an existing quotation or create another one for this guest.</p>
              </div>
              <div className="max-h-48 space-y-2 overflow-y-auto">
                {workflowQuotationMatches.map((quotation) => <div key={quotation.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-200 bg-white p-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{quotation.customerName || quotation.quotationName || "Customer"} · Quotation {quotation.quotationNumber || "Unnumbered"} · {quotation.convertedToInvoiceId ? "Converted" : quotation.status || "Draft"}</p>
                    <p className="truncate text-xs text-slate-500">Made {formattedDocumentDate(quotation.createdAt || quotation.invoiceDate)} · {quotation.description || "No description"}</p>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <Button size="sm" variant="outline" onClick={() => editDocumentInWorkflow(quotation)}>View / change</Button>
                    {!quotation.convertedToInvoiceId && quotation.status === "accepted" && <Button size="sm" onClick={() => convertAcceptedQuotation(quotation)}>Convert to invoice</Button>}
                    {!quotation.convertedToInvoiceId && quotation.status !== "accepted" && <Button size="sm" variant="outline" onClick={() => void markQuotationAccepted(quotation)}>Mark accepted</Button>}
                  </div>
                </div>)}
              </div>
            </section>}
            <div className="grid gap-2 sm:grid-cols-2">
              <Button className="h-auto min-h-20 flex-col items-start whitespace-normal p-3 text-left" onClick={() => { if (workflowGuest) { createInvoiceForTour(workflowGuest, "invoice", true); setWorkflowStep("edit"); } }}>
                <span className="font-semibold">{workflowInvoiceMatches.length || workflowGuest.invoice.trim() ? "Create another invoice" : "Assign an invoice"}</span><span className="text-xs font-normal opacity-80">{workflowInvoiceMatches.length || workflowGuest.invoice.trim() ? "Start a separate invoice for this guest" : "Create an invoice for this guest"}</span>
              </Button>
              <Button variant="outline" className="h-auto min-h-20 flex-col items-start whitespace-normal p-3 text-left" onClick={() => { if (workflowGuest) { createInvoiceForTour(workflowGuest, "quotation", true); setWorkflowStep("edit"); } }}>
                <span className="font-semibold">Create another quotation</span><span className="text-xs font-normal">Add a new quotation for this guest with a new reference and date</span>
              </Button>
            </div>
          </div>}

          {workflowStep === "edit" && <div className="max-h-[65vh] space-y-4 overflow-y-auto pr-1">
            <div className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950">
              <p className="font-semibold">Editing {documentLabel.toLowerCase()} · Save before closing.</p>
              <p className="mt-1 text-xs">{documentSaved ? "Your document is currently saved; further edits will need saving again." : "This draft has unsaved changes."}</p>
            </div>
            {!editingPresetId && <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-medium">Guest name<Input className="mt-1" value={invoice.customerName} onChange={(event) => updateInvoice("customerName", event.target.value)} /></label>
              <label className="text-sm font-medium">Guest email<Input className="mt-1" type="email" value={invoice.customerEmail} onChange={(event) => updateInvoice("customerEmail", event.target.value)} /></label>
              <label className="text-sm font-medium">Guest phone (optional)<Input className="mt-1" type="tel" value={invoice.customerPhone || ""} onChange={(event) => updateInvoice("customerPhone", event.target.value)} /></label>
              <label className="text-sm font-medium">Document date<Input className="mt-1" type="date" value={invoice.invoiceDate} onChange={(event) => updateInvoice("invoiceDate", event.target.value)} /></label>
              <label className="text-sm font-medium">Arrival date<Input className="mt-1" type="date" value={invoice.periodStart} onChange={(event) => updateArrivalDate(event.target.value)} /></label>
              <label className="text-sm font-medium">{selectedPackageDuration ? "Departure date (calculated)" : "Departure date"}<Input className="mt-1" type={selectedPackageDuration ? "text" : "date"} value={invoice.periodEnd} readOnly={Boolean(selectedPackageDuration)} onChange={(event) => updateInvoice("periodEnd", event.target.value)} /></label>
              <label className="text-sm font-medium">Your reference<Input className="mt-1" value={invoice.yourRef} onChange={(event) => updateInvoice("yourRef", event.target.value)} /></label>
              <label className="text-sm font-medium">Order representative<Input className="mt-1" value={invoice.orderRep} onChange={(event) => updateInvoice("orderRep", event.target.value)} /></label>
              <label className="text-sm font-medium">Order reference<Input className="mt-1" value={invoice.orderRef} onChange={(event) => updateInvoice("orderRef", event.target.value)} /></label>
            </div>}
            <details className="rounded-md border p-3">
              <summary className="cursor-pointer text-sm font-semibold">Company details</summary>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className="text-sm font-medium">Company name<Input className="mt-1" value={invoice.companyName} onChange={(event) => updateInvoice("companyName", event.target.value)} /></label>
                <label className="text-sm font-medium">Company email<Input className="mt-1" value={invoice.companyEmail} onChange={(event) => updateInvoice("companyEmail", event.target.value)} /></label>
                <label className="text-sm font-medium">Company address<Input className="mt-1" value={invoice.companyAddress} onChange={(event) => updateInvoice("companyAddress", event.target.value)} /></label>
                <label className="text-sm font-medium">Phone numbers<Input className="mt-1" value={invoice.companyPhones} onChange={(event) => updateInvoice("companyPhones", event.target.value)} /></label>
                <label className="text-sm font-medium">GST number<Input className="mt-1" value={invoice.gstNumber} onChange={(event) => updateInvoice("gstNumber", event.target.value)} /></label>
              </div>
            </details>
            <label className="block text-sm font-medium">Tour and package description<textarea className="mt-1 min-h-20 w-full rounded-md border bg-background px-3 py-2 text-sm" value={withGuestCount(invoice.description, Number(invoice.guestCount) || 1)} onChange={(event) => updateInvoice("description", withGuestCount(event.target.value, Number(invoice.guestCount) || 1))} /></label>
            <div className="space-y-2">
              <div className="grid grid-cols-[1fr_64px_100px_36px] gap-2 text-xs font-semibold text-slate-600"><span>Item</span><span>Qty</span><span>Amount</span><span /></div>
              {visibleInvoiceItems.map((item) => <div key={item.id} className="grid grid-cols-[1fr_64px_100px_36px] gap-2">
                <div className="min-w-0">{renderActivityInput(item)}</div>
                <Input aria-label="Quantity" type="number" min="0" value={item.quantity} readOnly={item.kind === "package"} onChange={(event) => updateItem(item.id, "quantity", invoiceNumberValue(event.currentTarget))} />
                <Input aria-label="Item amount" type="number" min="0" step="0.01" value={item.unitPrice} readOnly={item.kind === "package"} onChange={(event) => updateItem(item.id, "unitPrice", invoiceNumberValue(event.currentTarget))} />
                {item.kind === "package" ? <span /> : <Button type="button" variant="ghost" size="icon" aria-label="Remove item" onClick={() => removeItem(item.id)}><Trash2 className="h-4 w-4" /></Button>}
              </div>)}
              <Button type="button" variant="outline" size="sm" onClick={addItem}><Plus className="h-4 w-4" /> Add activity</Button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="text-sm font-medium">GST (5%)<div className="mt-1 rounded-md border bg-slate-50 px-3 py-2 font-normal">{currency(taxAmount)}</div></div>
              <div className="self-end rounded-md bg-lime-50 p-2 text-right text-sm font-semibold">Estimated total: {currency(totalAfterTax)}</div>
            </div>
            <label className="block text-sm font-medium">Remarks<textarea className="mt-1 min-h-16 w-full rounded-md border bg-background px-3 py-2 text-sm" value={invoice.remarks} onChange={(event) => updateInvoice("remarks", event.target.value)} /></label>
            <div className="rounded-xl border border-sky-100 bg-sky-50/70 p-4 text-sm text-slate-700 sm:col-span-2"><p className="font-semibold text-slate-900">Customer terms are included on page 2</p><p className="mt-1">Booking confirmation or participation means the customer accepts the terms. No signature is required.</p></div>
          </div>}

          {workflowStep === "invoices" && <div className="max-h-[50vh] space-y-2 overflow-y-auto pr-1">
            {workflowInvoiceMatches.map((entry) => <div key={entry.id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">Invoice {entry.invoiceNumber || "Unnumbered"}</p>
                <p className="truncate text-xs text-slate-500">{entry.invoiceDate || "No date"} · {entry.description || "No description"}</p>
              </div>
              <Button size="sm" variant="outline" onClick={() => editDocumentInWorkflow(entry)}>View / edit</Button>
            </div>)}
            <Button onClick={() => { if (workflowGuest) { createInvoiceForTour(workflowGuest, "invoice", true); setWorkflowStep("edit"); } }}><FilePlus2 /> Create another invoice</Button>
          </div>}

          <DialogFooter className="flex-row justify-between sm:justify-between">
            {workflowStep === "guest" ? <Button variant="outline" onClick={closeGuestWorkflow}>Cancel</Button> : <Button variant="outline" onClick={goBackInWorkflow}>Back</Button>}
            <Button variant="ghost" onClick={requestHome}><Home /> Home</Button>
            {workflowStep === "edit" && <Button onClick={() => void saveInvoice()} disabled={saving}>
              {saving ? <Loader2 className="animate-spin" /> : <Save />} Save {documentLabel.toLowerCase()}
            </Button>}
            {workflowStep !== "guest" && <Button variant="ghost" onClick={closeGuestWorkflow}>Close</Button>}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={savedDocumentsDialog !== null} onOpenChange={(open) => { if (!open) setSavedDocumentsDialog(null); }}>
        <DialogContent className="max-h-[90vh] max-w-5xl">
          <DialogHeader>
            <DialogTitle>{savedDocumentsDialog === "quotations" ? "All saved quotations" : "All saved invoices"}</DialogTitle>
            <DialogDescription>Browse {savedDocumentsDialog === "quotations" ? "saved quotations" : "saved invoices"}, ordered by most recently saved or edited.</DialogDescription>
          </DialogHeader>
          <div className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_240px]">
            <label className="block min-w-0 text-sm font-medium">Search documents
              <div className="relative mt-1">
                <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <Input autoFocus value={allSavedSearch} onChange={(event) => setAllSavedSearch(event.target.value)} className="h-10 pl-9" placeholder="Name, group, email, invoice or quotation number" aria-label="Search all saved documents" />
              </div>
            </label>
            <label className="block text-sm font-medium">Document date
              <Input type="date" value={allSavedDate} onChange={(event) => setAllSavedDate(event.target.value)} className="mt-1 h-10" aria-label="Filter saved documents by document date" />
            </label>
          </div>
          {invoiceLoadError && <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            <span>Saved invoices could not be loaded: {invoiceLoadError}</span>
            <Button size="sm" variant="outline" onClick={() => void refreshSavedInvoices(true)} disabled={refreshingInvoices}>
              {refreshingInvoices ? <Loader2 className="animate-spin" /> : "Retry"}
            </Button>
          </div>}
          <div className="max-h-[65vh] space-y-2 overflow-y-auto pr-1">
            {(savedDocumentsDialog === "quotations" ? savedQuotations : savedInvoicesOnly).length
              ? renderSavedInvoiceRows(savedDocumentsDialog === "quotations" ? savedQuotations : savedInvoicesOnly)
              : <p className="rounded-md bg-slate-50 p-3 text-sm text-slate-500">{refreshingInvoices ? "Loading saved documents…" : invoiceLoadError ? "Saved documents are unavailable until they load successfully." : `No saved ${savedDocumentsDialog === "quotations" ? "quotations" : "invoices"} match this search.`}</p>}
          </div>
        </DialogContent>
      </Dialog>

      {loading ? <div className="mx-auto max-w-[960px] rounded-lg bg-white p-8 text-center text-slate-500">Loading invoice data…</div> : !documentStarted ? null : (
        <div id="invoice-print-root">
        <div className="invoice-workspace">
          <aside className="invoice-workspace-rail invoice-toolbar rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="px-2 text-xs font-bold uppercase tracking-wide text-slate-500">Document workflow</p>
            <nav className="mt-3 space-y-1" aria-label="Invoice sections">
              {[
                ["invoice-section-customer", "1", "Guest details"],
                ["invoice-section-registration", "2", "Schedule details"],
                ["invoice-section-package", "3", "Tour package"],
                ["invoice-section-items", "4", "Activities & pricing"],
                ...(!isQuotation ? [["invoice-payments", "5", "Payments"]] : []),
              ].map(([target, number, label]) => <button key={target} type="button" onClick={() => document.getElementById(target)?.scrollIntoView({ behavior: "smooth", block: "start" })} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-slate-700 transition hover:bg-sky-50 hover:text-sky-800">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs font-bold text-slate-600">{number}</span>{label}
              </button>)}
            </nav>
            <div className="mt-4 rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
              {readOnlyMode ? "This saved document is view-only." : documentSaved ? "All changes are saved." : "Work through each section, then save your document."}
            </div>
          </aside>
          <div className="invoice-workspace-main min-w-0">
        <article id="invoice-paper" ref={invoicePaperRef} tabIndex={-1} className={`invoice-paper scroll-mt-6 transition-shadow duration-500 focus:outline-none ${editorHighlighted ? "ring-1 ring-sky-400 ring-offset-1" : ""}`}>
          <fieldset disabled={readOnlyMode} className="m-0 min-w-0 border-0 p-0">
          <div className="invoice-head grid grid-cols-[1fr_1fr] gap-4">
            <div className="invoice-company-block">
              <img crossOrigin="anonymous" src="https://cdn.builder.io/api/v1/image/assets%2F009a270434b94ee6bd377e5857c4f325%2Fe258920ba0ea4a8e95e9472be8b9c602?format=webp&width=800" alt="JiGuang Tour logo" className="invoice-logo h-[56px] w-[190px] object-contain object-left" />
              <div className="invoice-company-details min-w-0">
                <input aria-label="Company name" value={invoice.companyName} onChange={(event) => updateInvoice("companyName", event.target.value)} className={`invoice-field invoice-company-name ${invoice.companyName.trim().toLowerCase() === "jiguang tour" ? "no-print" : ""} !p-0 text-xl font-extrabold tracking-tight`} />
                <input aria-label="Company address" value={invoice.companyAddress} onChange={(event) => updateInvoice("companyAddress", event.target.value)} className="invoice-field !p-0 text-xs" />
                <input aria-label="Company phone numbers" value={invoice.companyPhones} onChange={(event) => updateInvoice("companyPhones", event.target.value)} className="invoice-field !p-0 text-xs" />
                <input aria-label="Company email" value={invoice.companyEmail} onChange={(event) => updateInvoice("companyEmail", event.target.value)} className="invoice-field !p-0 text-xs" />
                <div className="mt-1 flex items-center gap-1 text-[9px] font-semibold">GST No.: <input aria-label="GST number" value={invoice.gstNumber} onChange={(event) => updateInvoice("gstNumber", event.target.value)} className="invoice-field !p-0" /></div>
              </div>
            </div>
            <div className="invoice-meta-box grid grid-cols-[105px_1fr] self-start text-xs">
              {([
                [`${documentLabel} Date`, "invoiceDate", "date"],
                [isQuotation ? "Quotation #" : `${documentLabel} #`, isQuotation ? "quotationNumber" : "invoiceNumber", "text"],
                ["Your Ref", "yourRef", "text"],
                ["O/Rep", "orderRep", "text"],
                ["O/Ref", "orderRef", "text"],
              ] as const).map(([label, key, type]) => (
                <div key={key} className="invoice-meta-row contents">
                  <strong className="invoice-meta-label">{label}:</strong>
                  <input type={type} value={invoice[key]} readOnly={key === "invoiceNumber" || (isQuotation && key === "quotationNumber")} placeholder={(key === "invoiceNumber" || isQuotation && key === "quotationNumber") && !invoice[key] ? "Assigned when saved" : undefined} onChange={(event) => updateInvoice(key, event.target.value)} className="invoice-field invoice-meta-input read-only:cursor-default" />
                </div>
              ))}
            </div>
          </div>

          <section id="invoice-section-customer" className="mt-2 scroll-mt-28">
            {standalonePresetDraft ? <div className="rounded border border-dashed border-slate-400 px-3 py-2 text-xs font-semibold uppercase text-slate-600">Reusable quotation preset · guest details are added when assigned</div> : <>
              <h2 className="text-base font-extrabold uppercase">Bill To:</h2>
              <div className="no-print mt-2 grid max-w-2xl grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-slate-600">Last name
                  <input aria-label="Customer last name" value={billToNameParts.lastName} onChange={(event) => updateCustomerNamePart("last", event.target.value)} placeholder="Last name" className="mt-1 h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-base font-semibold uppercase text-slate-900 shadow-sm outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100" />
                </label>
                <label className="block text-xs font-semibold text-slate-600">First name
                  <input aria-label="Customer first name" value={billToNameParts.firstName} onChange={(event) => updateCustomerNamePart("first", event.target.value)} placeholder="First name" className="mt-1 h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-base font-semibold uppercase text-slate-900 shadow-sm outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100" />
                </label>
                <label className="block text-xs font-semibold text-slate-600 sm:col-span-2">Email
                  <input aria-label="Customer email" type="email" value={invoice.customerEmail} onChange={(event) => updateInvoice("customerEmail", event.target.value)} placeholder="Customer email (optional)" className="mt-1 h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-base font-normal text-slate-900 shadow-sm outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100" />
                </label>
                <label className="block text-xs font-semibold text-slate-600 sm:col-span-2">Phone number
                  <input aria-label="Customer phone number" type="tel" value={invoice.customerPhone || ""} onChange={(event) => updateInvoice("customerPhone", event.target.value)} placeholder="Phone number (optional)" className="mt-1 h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-base font-normal text-slate-900 shadow-sm outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100" />
                </label>
              </div>
              <span className="invoice-print-text invoice-print-name text-sm font-bold uppercase">{splitCustomerNameFields ? [invoice.customerLastName, invoice.customerFirstName].filter((name) => name?.trim()).join(",") : invoice.customerName}</span>
              {invoice.customerEmail.trim() && <span className="invoice-print-text mt-0.5 text-xs text-slate-600">{invoice.customerEmail}</span>}
              {invoice.customerPhone?.trim() && <span className="invoice-print-text mt-0.5 text-xs text-slate-600">{invoice.customerPhone}</span>}
            </>}
          </section>

          <section id="invoice-section-package" className="no-print mb-2 scroll-mt-28 rounded-md border border-sky-200 bg-sky-50/70 p-2">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800">Tour package</h3>
                <p className="text-[10px] text-slate-600">Selecting a package fills its included activities and per-person package price.</p>
              </div>
              {selectedTourPackage && <span className="text-xs font-semibold text-slate-700">{currency(packageTotal)} package total</span>}
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="text-xs font-semibold">Package
                <select aria-label="Choose tour package" className="mt-1 h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs font-normal" value={invoice.winterPackageId || ""} onChange={(event) => selectTourPackage(event.target.value)}>
                  <option value="">No package</option>
                  {TOUR_PACKAGES.map((tourPackage) => <option key={`${tourPackage.season}-${tourPackage.id}`} value={tourPackage.id}>{tourPackage.season === "Autumn" ? "Tour Package" : "Winter Package"} #{tourPackage.id} · {getTourPackageDisplayName(tourPackage, tourPackage.id === selectedTourPackage?.id ? invoice.winterPackageActivityChoice || "" : "")}</option>)}
                </select>
              </label>
              {selectedTourPackage && <label className="text-xs font-semibold">Duration
                <select aria-label="Package duration" className="mt-1 h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs font-normal" value={invoice.winterPackageDurationId || ""} onChange={(event) => updatePackageConfiguration("winterPackageDurationId", event.target.value)}>
                  {selectedTourPackage.durations.map((duration) => <option key={duration.id} value={duration.id}>{duration.label}</option>)}
                </select>
              </label>}
              {selectedTourPackage && <label className="text-xs font-semibold">Accommodation
                <select aria-label="Package accommodation" className="mt-1 h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs font-normal" value={invoice.winterPackageAccommodation || ""} onChange={(event) => updatePackageConfiguration("winterPackageAccommodation", event.target.value)}>
                  {TOUR_PACKAGE_ACCOMMODATIONS.map((accommodation) => <option key={accommodation} value={accommodation}>{accommodation}</option>)}
                </select>
              </label>}
              <label className="text-xs font-semibold">Pax
                <Input aria-label="Pax" className="mt-1 h-8 w-full bg-white text-xs font-normal" type="number" min="1" value={invoice.guestCount || ""} onChange={(event) => updateGuestCount(invoiceNumberValue(event.currentTarget))} />
              </label>
              {packageIncludesSizedGear && <div className="sm:col-span-2 rounded border border-sky-200 bg-white p-2">
                <div className="mb-2">
                  <p className="text-xs font-semibold text-slate-800">Winter gear sizes · included in package</p>
                  <p className="text-[10px] text-slate-500">Enter one size per guest. This is saved for staff and does not appear on the invoice or quotation.</p>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {Array.from({ length: packageGearGuestCount }, (_, index) => {
                    const guestName = index === 0 ? invoice.customerName.trim() : invoice.tourDetails?.members?.[index - 1]?.trim();
                    return <label key={index} className="text-[11px] font-semibold text-slate-700">{guestName || `Guest ${index + 1}`}
                      <Input aria-label={`Winter gear size for guest ${index + 1}`} className="mt-1 h-8 bg-white text-xs font-normal" value={packageGearSizes[index] || ""} onChange={(event) => updatePackageGearSize(index, event.target.value)} placeholder="Enter size" />
                    </label>;
                  })}
                </div>
              </div>}
              {selectedTourPackage && packageUsesAccommodation && <div className="sm:col-span-2 rounded border border-slate-200 bg-white p-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-slate-800">Room allocation</p>
                    <p className="text-[10px] text-slate-500">Choose how guests share rooms. Each room can have 1–4 guests.</p>
                  </div>
                  <Button type="button" variant="outline" size="sm" className="h-7 px-2 text-[10px]" onClick={() => updatePackageRooms([...packageRooms, { id: newId(), guestCount: 1 }])}><Plus className="h-3 w-3" /> Add room</Button>
                </div>
                <div className="mt-2 space-y-2">
                  {packageRooms.map((room, index) => {
                    const occupancy = TOUR_PACKAGE_OCCUPANCIES[room.guestCount - 1];
                    const unitPrice = getTourPackageRoomPrice(invoice.winterPackageId || "", invoice.winterPackageDurationId || "", room.guestCount, invoice.winterPackageAccommodation || "");
                    return <div key={room.id} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 rounded border border-slate-100 px-2 py-1.5">
                      <label className="text-[11px] font-semibold">Room {index + 1}
                        <select aria-label={`Room ${index + 1} guest count`} className="ml-2 h-7 rounded border border-slate-300 bg-white px-2 text-[11px] font-normal" value={room.guestCount} onChange={(event) => updatePackageRooms(packageRooms.map((entry) => entry.id === room.id ? { ...entry, guestCount: Number(event.target.value) } : entry))}>
                          {[1, 2, 3, 4].map((count) => <option key={count} value={count}>{count} guest{count === 1 ? "" : "s"} · {TOUR_PACKAGE_OCCUPANCIES[count - 1].label}</option>)}
                        </select>
                      </label>
                      <span className="text-[10px] text-slate-600">{currency(unitPrice)} × {room.guestCount} = {currency(unitPrice * room.guestCount)}</span>
                      <Button type="button" variant="ghost" size="icon" aria-label={`Remove room ${index + 1}`} className="h-7 w-7" onClick={() => updatePackageRooms(packageRooms.filter((entry) => entry.id !== room.id))}><Trash2 className="h-3.5 w-3.5" /></Button>
                    </div>;
                  })}
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10px]">
                  <span className={packageRoomAllocationValid ? "font-semibold text-emerald-700" : "font-semibold text-amber-700"}>Assigned {allocatedPackageGuests} of {Number(invoice.guestCount) || 0} pax</span>
                  <span className="font-semibold text-slate-700">Room package total: {currency(packageTotal)}</span>
                </div>
              </div>}
              {selectedTourPackage?.activityAlternatives && <label className="text-xs font-semibold">Choose included activity
                <select aria-label="Choose package activity" className="mt-1 h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs font-normal" value={invoice.winterPackageActivityChoice || ""} onChange={(event) => updatePackageActivityChoice(event.target.value)}>
                  {selectedTourPackage.activityAlternatives.map((activity) => <option key={activity} value={activity}>{activity}</option>)}
                </select>
              </label>}
            </div>
            {selectedTourPackage && <p className="mt-2 text-[10px] text-slate-700">Included activities: {[...selectedTourPackage.activities, ...(invoice.winterPackageActivityChoice ? [invoice.winterPackageActivityChoice] : [])].join(" · ")}</p>}
          </section>

          <div id="invoice-section-registration" className="scroll-mt-28">
          <InvoiceScheduleDetailsFields
            details={invoiceTourDetails}
            groupTours={tours}
            currentTourId={invoice.tourId}
            hideAccommodation={Boolean(selectedTourPackage && invoice.winterPackageAccommodation && invoice.winterPackageAccommodation !== "No Accommodation")}
            guestCount={Math.max(1, Number(invoice.guestCount) || 1)}
            onChange={updateTourDetails}
            onArrivalDateChange={updateArrivalDate}
            onDepartureDateChange={(departureDate) => {
              updateTourDetails({ departureDate });
              updateTourNights(invoice.tourDetails?.arrivalDate || invoice.periodStart, departureDate);
            }}
          />
          </div>

          <div className="invoice-table-scroll"><table id="invoice-section-items" className="invoice-table mt-2 scroll-mt-28">
            <thead>
              <tr><th colSpan={2}>Description</th><th colSpan={2}>Period of Tour</th></tr>
              <tr><th colSpan={2} className="!bg-white">Details</th><th className="!bg-white">Arrival Date</th><th className="!bg-white">Departure Date</th></tr>
            </thead>
            <tbody>
              <tr>
                <td colSpan={2} className="invoice-cell h-[56px] align-top"><textarea value={invoice.description.replace(/\n?Guests:\s*\d+\s*$/i, "")} onChange={(event) => updateInvoice("description", event.target.value)} className="invoice-field invoice-screen-textarea h-full resize-y align-top" placeholder="Tour description, package, guest count, and inclusions" /><div className="invoice-print-text invoice-description-print">{withGuestCount(invoice.description, Number(invoice.guestCount) || 1)}</div></td>
                <td className="invoice-cell text-center"><input type="date" value={invoice.periodStart} onChange={(event) => updateArrivalDate(event.target.value)} className="invoice-field text-center text-[11px]" /></td>
                <td className="invoice-cell text-center">{selectedPackageDuration ? <input type="text" value={invoice.periodEnd} readOnly className="invoice-field text-center text-[11px]" /> : <input type="date" value={invoice.periodEnd} onChange={(event) => updateDepartureDate(event.target.value)} className="invoice-field text-center text-[11px]" />}</td>
              </tr>
            </tbody>
          </table></div>

          <div className="invoice-table-scroll"><table className="invoice-table mt-2">
            <thead><tr><th colSpan={2}>Items</th><th>Unit</th><th>Amount (editable)</th><th>Net Amount (CAD)</th></tr></thead>
            <tbody>
              {visibleInvoiceItems.map((item) => {
      const net = invoiceItemAmount(item);
                return <tr key={item.id}>
                  <td colSpan={2} className="invoice-cell">
                    {renderActivityInput(item)}
                  </td>
                  <td className="invoice-cell"><input type="number" min="0" value={item.quantity} readOnly={item.kind === "package"} onChange={(event) => updateItem(item.id, "quantity", invoiceNumberValue(event.currentTarget))} className="invoice-field text-center text-xs" /></td>
                  <td className="invoice-cell"><input type="number" min="0" step="0.01" value={item.unitPrice} readOnly={item.kind === "package"} onChange={(event) => updateItem(item.id, "unitPrice", invoiceNumberValue(event.currentTarget))} className="invoice-field text-right text-xs" /></td>
                  <td className="invoice-cell text-right text-xs">{currency(net)} {item.kind !== "package" && <button type="button" aria-label="Remove item" onClick={() => removeItem(item.id)} className="invoice-item-remove ml-1 text-slate-400 hover:text-red-600"><Trash2 size={13} /></button>}</td>
                </tr>;
              })}
              {Array.from({ length: Math.max(0, 3 - invoice.items.length) }).map((_, index) => <tr key={`blank-${index}`} className="no-print h-4"><td colSpan={2} className="invoice-cell" /><td className="invoice-cell" /><td className="invoice-cell" /><td className="invoice-cell" /></tr>)}
              <tr className="no-print">
                <td colSpan={2} className="invoice-cell"><Button type="button" variant="ghost" size="sm" className="no-print h-7 px-2 text-xs" onClick={addItem}><Plus size={14} /> Add activity</Button></td>
                <td colSpan={2} className="invoice-cell" /><td className="invoice-cell" />
              </tr>
            </tbody>
          </table></div>

          <div className="invoice-summary-grid mt-0 grid grid-cols-[1.35fr_1fr]">
            <label className="invoice-remarks-box border border-slate-600 p-1 text-[9px] font-bold">Remarks:
              <textarea value={invoice.remarks} onChange={(event) => updateInvoice("remarks", event.target.value)} className="invoice-field invoice-screen-textarea invoice-remarks mt-1 h-[42px] resize-y align-top font-normal" /><div className="invoice-print-text invoice-remarks-print mt-1">{invoice.remarks}</div>
            </label>
            <table className="invoice-table">
              <tbody>
                <tr className="invoice-total-row"><td>Sub Total</td><td className="w-[38%] text-right">{currency(subtotal)}</td></tr>
                <tr className="invoice-total-row"><td>GST (5%)</td><td className="text-right">{currency(taxAmount)}</td></tr>
                {isQuotation ? (
                  <tr className="invoice-total-row"><td>Estimated Total</td><td className="bg-lime-500 text-right">{currency(totalAfterTax)}</td></tr>
                ) : (
                  <>
                    <tr className="invoice-total-row"><td>Total</td><td className="text-right">{currency(totalAfterTax)}</td></tr>
                    <tr className="invoice-total-row"><td>PAID</td><td className="text-right">{currency(amountPaid)}</td></tr>
                    <tr className="invoice-total-row"><td>Balance Due</td><td className={`${balanceDue < 0 ? "bg-red-500 text-white" : "bg-lime-500"} text-right`}>{currency(balanceDue)}</td></tr>
                  </>
                )}
              </tbody>
            </table>
          </div>


          {!isQuotation && <InvoicePaymentsEditor
            invoiceId={invoice.id}
            payments={payments}
            balanceDue={balanceDue}
            legacyCredit={Number(invoice.paymentCredit) || 0}
            onChange={(nextPayments) => updateInvoice("payments", nextPayments)}
            onSavePayment={async (paymentsOverride, successMessage) => Boolean(await saveInvoice({ successMessage, keepEditing: true, paymentsOverride }))}
          />}
          </fieldset>
        </article>
          </div>
          <aside className="invoice-workspace-summary invoice-toolbar space-y-3">
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-sky-50 px-2.5 py-1 text-xs font-bold capitalize text-sky-800">{documentLabel}</span>
                <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ${readOnlyMode ? "bg-amber-100 text-amber-900" : documentSaved ? "bg-emerald-100 text-emerald-800" : "bg-orange-100 text-orange-800"}`}>{readOnlyMode ? "View only" : documentSaved ? "Saved" : "Draft"}</span>
              </div>
              <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-slate-500">Customer</p>
              <p className="mt-1 truncate text-sm font-semibold text-slate-950">{invoice.customerName || "Guest not selected"}</p>
              <p className="mt-1 text-xs text-slate-500">{isQuotation ? `Quotation ${invoice.quotationNumber || "Assigned on save"}` : `Invoice ${invoice.invoiceNumber || "Assigned on save"}`}</p>
              <div className="mt-4 space-y-2 border-t border-slate-100 pt-3 text-sm">
                <div className="flex justify-between gap-3 text-slate-600"><span>Subtotal</span><span className="font-medium text-slate-900">{currency(subtotal)}</span></div>
                <div className="flex justify-between gap-3 text-slate-600"><span>GST</span><span className="font-medium text-slate-900">{currency(taxAmount)}</span></div>
                <div className="flex justify-between gap-3 border-t border-slate-100 pt-2 font-bold text-slate-950"><span>{isQuotation ? "Estimated total" : "Total"}</span><span>{currency(totalAfterTax)}</span></div>
                {!isQuotation && <>
                  <div className="flex justify-between gap-3 text-slate-600"><span>Paid</span><span className="font-medium text-slate-900">{currency(amountPaid)}</span></div>
                  <div className={`flex justify-between gap-3 rounded-lg px-3 py-2 font-bold ${balanceDue > 0 ? "bg-amber-50 text-amber-900" : "bg-emerald-50 text-emerald-900"}`}><span>Remaining</span><span>{currency(balanceDue)}</span></div>
                </>}
              </div>
              {!readOnlyMode && !standalonePresetDraft && !editingPresetId && <Button type="button" className="mt-4 w-full" onClick={() => void saveInvoice()} disabled={saving}>
                {saving ? <Loader2 className="animate-spin" /> : <Save />} Save {documentLabel.toLowerCase()}
              </Button>}
              <Button type="button" variant="outline" className="mt-2 w-full" onClick={handlePrint} disabled={!canPrintDocument}><Printer /> Print / save PDF</Button>
              {!editingPresetId && !standalonePresetDraft && <Button type="button" variant="outline" className="mt-2 w-full" onClick={openEmailDialog} disabled={!canEmailDocument || sending}><Mail /> Email {documentLabel.toLowerCase()}</Button>}
            </section>
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">At a glance</p>
              <p className="mt-2 text-sm font-semibold text-slate-900">{invoice.guestCount} guest{invoice.guestCount === 1 ? "" : "s"}</p>
              <p className="mt-1 text-xs text-slate-600">{invoice.periodStart || "Arrival not set"}{invoice.periodEnd ? ` → ${invoice.periodEnd}` : ""}</p>
              <p className="mt-2 text-xs text-slate-600">{visibleInvoiceItems.length} line item{visibleInvoiceItems.length === 1 ? "" : "s"}</p>
            </section>
          </aside>
        </div>
        <div className="invoice-print-terms"><CustomerTermsPage />
        <ThirdPartyTermsPage />
        <WinterGearTermsPage /></div>
        </div>
      )}


      <AlertDialog open={Boolean(deletePresetId)} onOpenChange={(open) => { if (!open && !deletingPreset) setDeletePresetId(""); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this quotation preset?</AlertDialogTitle>
            <AlertDialogDescription>This removes “{quotationPresets.find((preset) => preset.id === deletePresetId)?.name}” from the reusable preset list. Existing guest quotations will not be changed.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingPreset}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={(event) => { event.preventDefault(); void deleteQuotationPreset(); }} disabled={deletingPreset} className="bg-red-600 text-white hover:bg-red-700">{deletingPreset ? "Deleting…" : "Delete preset"}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={Boolean(deleteInvoiceId)} onOpenChange={(open) => { if (!open && !deleting) setDeleteInvoiceId(""); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{savedInvoices.find((entry) => entry.id === deleteInvoiceId)?.documentType === "invoice" ? "Delete invoice and linked Schedule tour?" : "Delete this saved quotation?"}</AlertDialogTitle>
          <AlertDialogDescription>{savedInvoices.find((entry) => entry.id === deleteInvoiceId)?.documentType === "invoice"
            ? `This permanently removes the invoice for ${savedInvoices.find((entry) => entry.id === deleteInvoiceId)?.customerName || "this customer"}, its Schedule tour, and quotations linked to that tour. Other invoices will remain saved but will no longer be linked to Schedule.`
            : `This permanently removes the quotation for ${savedInvoices.find((entry) => entry.id === deleteInvoiceId)?.customerName || "this customer"}. This cannot be undone.`}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={(event) => { event.preventDefault(); void deleteSavedInvoice(); }} disabled={deleting} className="bg-red-600 text-white hover:bg-red-700">{deleting ? "Deleting…" : "Delete document"}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={emailOpen} onOpenChange={setEmailOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Email {documentLabel.toLowerCase()}</DialogTitle>
            <DialogDescription>Send this {documentLabel.toLowerCase()} as a PDF attachment to the customer, staff, or both.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <label className="block text-sm font-medium">Customer or other email addresses
              <Input className="mt-1" type="text" value={recipientInput} onChange={(event) => setRecipientInput(event.target.value)} placeholder="customer@example.com; another@example.com" />
            </label>
            <label className="block text-sm font-medium">Email message (optional)
              <textarea className="mt-1 min-h-24 w-full rounded-md border bg-background px-3 py-2 text-sm" value={emailMessage} onChange={(event) => setEmailMessage(event.target.value)} placeholder={invoice.documentType === "quotation" ? "Please find the attached quotation for your review." : "Please find your invoice attached as a PDF."} />
              <span className="mt-1 block text-xs font-normal text-slate-500">Leave blank to use the default {invoice.documentType} message.</span>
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
            <p className="rounded-md bg-sky-50 p-3 text-xs text-sky-900">The {documentLabel.toLowerCase()} is saved before sending, and its PDF is attached to the email.</p>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={requestHome} disabled={sending}><Home /> Home</Button>
            <Button variant="outline" onClick={() => setEmailOpen(false)} disabled={sending}>Cancel</Button>
            <Button onClick={sendInvoice} disabled={!canEmailDocument || sending}>{sending ? <Loader2 className="animate-spin" /> : <Mail />} Send {documentLabel.toLowerCase()}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}
