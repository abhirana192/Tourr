import { useState, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus, Trash2, Edit2, Search, AlertTriangle, RotateCcw, Printer, FileSpreadsheet, Download, Mail, BookOpen } from "lucide-react";
import TourModal from "@/components/TourModal";
import { EmailRecipientsDialog } from "@/components/EmailRecipientsDialog";
import { toast } from "sonner";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import { useAuth } from "@/hooks/useAuth";
import { getAgentDisplayName } from "@/lib/tourOptions";
import { useToday } from "@/hooks/useToday";
import { getStayProgress } from "@/lib/tourStay";
import { formatScheduleMemberName, getTourFlightDetails, getTourFlightGroups } from "@/lib/flightGroups";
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
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { calculateInvoiceBalanceDue, invoicePaymentTotal } from "../../shared/invoicePayments";
import { addCustomerTermsPage, addThirdPartyTermsPage, addWinterGearTermsPage } from "@/lib/customerTermsPdf";

const createWalkInInvoicePdf = async (invoice: Record<string, any>) => {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ orientation: "portrait", unit: "pt", format: "letter" });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const margin = 30;
  const width = pageWidth - margin * 2;
  const metaWidth = 230;
  const metaX = pageWidth - margin - metaWidth;
  const companyWidth = metaX - margin - 20;
  const ink: [number, number, number] = [29, 43, 54];
  const muted: [number, number, number] = [83, 99, 108];
  const teal: [number, number, number] = [36, 75, 96];
  const border: [number, number, number] = [197, 208, 214];
  const pale: [number, number, number] = [234, 241, 244];
  const formatMoney = (value: number) => new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" }).format(Number.isFinite(value) ? value : 0);
  const cell = (x: number, y: number, cellWidth: number, height: number, fill?: [number, number, number]) => {
    pdf.setDrawColor(...border);
    pdf.setLineWidth(0.5);
    if (fill) {
      pdf.setFillColor(...fill);
      pdf.rect(x, y, cellWidth, height, "FD");
    } else {
      pdf.rect(x, y, cellWidth, height, "S");
    }
  };
  const text = (value: unknown, x: number, y: number, maxWidth: number, size = 8, bold = false, color: [number, number, number] = ink) => {
    pdf.setFont("helvetica", bold ? "bold" : "normal");
    pdf.setFontSize(size);
    pdf.setTextColor(...color);
    const lines = pdf.splitTextToSize(String(value ?? ""), maxWidth);
    pdf.text(lines, x, y);
    return Math.max(1, lines.length) * size * 1.25;
  };
  const rightText = (value: unknown, x: number, y: number, size = 8, bold = false, color: [number, number, number] = ink) => {
    pdf.setFont("helvetica", bold ? "bold" : "normal");
    pdf.setFontSize(size);
    pdf.setTextColor(...color);
    pdf.text(String(value ?? ""), x, y, { align: "right" });
  };

  text(invoice.companyName || "JiGuang Tour", margin, 37, companyWidth, 16, true);
  text(invoice.companyAddress, margin, 54, companyWidth, 8, false, muted);
  text(invoice.companyPhones, margin, 65, companyWidth, 8, false, muted);
  text(invoice.companyEmail, margin, 76, companyWidth, 8, false, muted);
  text(`GST No.: ${invoice.gstNumber || ""}`, margin, 88, companyWidth, 8, true, muted);
  const metadata = [["Invoice Date", invoice.invoiceDate], ["Invoice #", invoice.invoiceNumber || "Pending"]];
  metadata.forEach(([label, value], index) => {
    const y = 24 + index * 21;
    cell(metaX, y, 86, 21, pale);
    cell(metaX + 86, y, metaWidth - 86, 21, [255, 255, 255]);
    text(`${label}:`, metaX + 6, y + 13, 76, 8, true, muted);
    text(value, metaX + 92, y + 13, metaWidth - 100, 8, true);
  });
  pdf.setDrawColor(...teal);
  pdf.setLineWidth(1.2);
  pdf.line(margin, 104, pageWidth - margin, 104);
  text("BILL TO:", margin, 123, width, 8, true, muted);
  text(invoice.customerName || "", margin, 141, width, 12, true);
  if (invoice.customerEmail) text(invoice.customerEmail, margin, 153, width, 8, false, muted);

  let y = 171;
  const description = String(invoice.description || "").trim().toLowerCase() === "walk-in booking" ? "" : String(invoice.description || "");
  const detailsColumns = [width * 0.5, width * 0.25, width * 0.25];
  const detailsHeaders = ["Details", "Arrival Date", "Departure Date"];
  let x = margin;
  detailsHeaders.forEach((label, index) => {
    cell(x, y, detailsColumns[index], 20, teal);
    text(label, x + 6, y + 13, detailsColumns[index] - 12, 8, true, [255, 255, 255]);
    x += detailsColumns[index];
  });
  y += 20;
  const descriptionLines = pdf.splitTextToSize(description, detailsColumns[0] - 12);
  const detailsHeight = Math.max(40, descriptionLines.length * 10 + 10);
  cell(margin, y, detailsColumns[0], detailsHeight);
  cell(margin + detailsColumns[0], y, detailsColumns[1], detailsHeight);
  cell(margin + detailsColumns[0] + detailsColumns[1], y, detailsColumns[2], detailsHeight);
  text(description, margin + 6, y + 14, detailsColumns[0] - 12, 8);
  text(invoice.periodStart || "", margin + detailsColumns[0] + 6, y + 16, detailsColumns[1] - 12, 8);
  text(invoice.periodEnd || "", margin + detailsColumns[0] + detailsColumns[1] + 6, y + 16, detailsColumns[2] - 12, 8);
  y += detailsHeight + 10;

  const columns = [width * 0.47, width * 0.12, width * 0.17, width * 0.24];
  const headers = ["Items", "Unit", "Amount", "Net Amount (CAD)"];
  let subtotal = 0;
  let taxableSubtotal = 0;
  const items = (invoice.items || []).filter((item: any) => item.kind !== "included-activity");
  const drawRow = (values: string[], height: number, header = false) => {
    let rowX = margin;
    values.forEach((value, index) => {
      cell(rowX, y, columns[index], height, header ? teal : undefined);
      const lines = index === 0 ? pdf.splitTextToSize(value, columns[index] - 12) : [value];
      pdf.setFont("helvetica", header ? "bold" : "normal");
      pdf.setFontSize(8);
      pdf.setTextColor(...(header ? [255, 255, 255] as [number, number, number] : ink));
      const isLabel = index === 0;
      pdf.text(lines, isLabel ? rowX + 6 : rowX + columns[index] - 6, y + 13, { align: isLabel ? "left" : "right" });
      rowX += columns[index];
    });
    y += height;
  };
  drawRow(headers, 21, true);
  for (const item of items) {
    const amount = Math.max(0, Number(item.quantity) || 0) * (Number(item.unitPrice) || 0);
    const net = item.adjustmentType === "discount" ? -Math.abs(amount) : item.adjustmentType === "tip" ? Math.abs(amount) : amount - (Number(item.discount) || 0);
    subtotal += net;
    if (!item.adjustmentType) taxableSubtotal += net;
    const itemName = String(item.description || "");
    const itemLines = pdf.splitTextToSize(itemName, columns[0] - 12);
    drawRow([itemName, String(item.quantity || 0), formatMoney(Number(item.unitPrice) || 0), `${net < 0 ? "−" : ""}${formatMoney(Math.abs(net))}`], Math.max(20, itemLines.length * 10 + 8));
  }
  const gst = Number(invoice.gst) || Math.round(Math.max(0, taxableSubtotal) * 0.05 * 100) / 100;
  const total = subtotal + gst;
  const paymentCredit = Number(invoice.paymentCredit) || 0;
  const paid = paymentCredit + invoicePaymentTotal(invoice.payments);
  const balanceDue = calculateInvoiceBalanceDue(total, paymentCredit, invoice.payments);
  const totals = [["Sub Total", subtotal, [255, 255, 255] as [number, number, number]], ["GST (5%)", gst, [255, 255, 255] as [number, number, number]], ["Total", total, [255, 255, 255] as [number, number, number]], ["PAID", paid, [255, 255, 255] as [number, number, number]], ["Balance Due", balanceDue, balanceDue < 0 ? [254, 226, 226] as [number, number, number] : [226, 242, 210] as [number, number, number]]] as const;
  y += 8;
  const summaryHeight = 85;
  const remarkWidth = width * 0.54;
  const totalsWidth = width - remarkWidth;
  cell(margin, y, remarkWidth, summaryHeight);
  text("Remarks:", margin + 7, y + 14, remarkWidth - 14, 8, true, muted);
  text(invoice.remarks || "", margin + 7, y + 27, remarkWidth - 14, 8);
  totals.forEach(([label, amount, fill], index) => {
    const rowHeight = summaryHeight / totals.length;
    const rowY = y + index * rowHeight;
    cell(margin + remarkWidth, rowY, totalsWidth, rowHeight, fill);
    text(label, margin + remarkWidth + 8, rowY + rowHeight / 2 + 3, totalsWidth * 0.62, 8, true, muted);
    rightText(formatMoney(amount), margin + width - 8, rowY + rowHeight / 2 + 3, 8, true);
  });
  addCustomerTermsPage(pdf);
  addThirdPartyTermsPage(pdf);
  addWinterGearTermsPage(pdf);
  return pdf;
};

interface ScheduleView {
  selectedTourId: string | null;
  showTodayArrivals: boolean;
  searchDateFrom: string;
  searchDateTo: string;
  searchInvoice: string;
  searchName: string;
}

interface Tour {
  id: string;
  created_at?: string;
  start_date: string;
  invoice: string;
  language: string;
  name: string;
  pax: number;
  group_id: string;
  dnr: string;
  td: string;
  agent: string;
  arrival: string;
  departure: string;
  flight_groups?: string;
  schedule_start_date?: string;
  accommodation: string;
  hotel_stays?: string;
  gears: string;
  snowshoe: string;
  nlt: string;
  city_tour: string;
  hiking: string;
  fishing: string;
  dog_sledging: string;
  snowmobile_atv: string;
  aurora_village: string;
  aurora_village_activity: string;
  payment: string;
  reservation_number: string;
  remarks: string;
  activity_schedule?: string;
  leader: string;
  leader_first_name?: string;
  leader_last_name?: string;
  email: string;
  members?: string;
  is_cancelled?: boolean;
}

const bookingDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Yellowknife",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const getBookingDate = (tour: Tour) => tour.created_at ? bookingDateFormatter.format(new Date(tour.created_at)) : "-";

const getHotelStaySummary = (tour: Tour) => {
  try {
    const stays = JSON.parse(tour.hotel_stays || "[]");
    if (Array.isArray(stays)) {
      const validStays = stays.filter((stay) => typeof stay?.date === "string" && typeof stay?.hotel === "string");
      const datedStays = validStays.filter((stay) => stay.hotel.trim());
      if (validStays.length > 0) {
        return datedStays.length > 0
          ? datedStays.map((stay) => `${stay.date}: ${stay.hotel}`).join("; ")
          : "Not set";
      }
    }
  } catch {
    return tour.accommodation || "-";
  }
  return tour.accommodation || "-";
};

const formatGearNotes = (value: string) => value.trim()
  ? value.split(";").map((note) => {
    const separator = note.indexOf(":");
    return separator < 0
      ? note.trim()
      : `${note.slice(0, separator).trim()} · Sizes: ${note.slice(separator + 1).trim()}`;
  }).join("; ")
  : "-";

const paymentStatus = (value?: string | null, paidAmount = 0) => {
  const payment = String(value ?? "").trim();
  if (!payment) return "-";
  const amount = Number(payment);
  if (!Number.isFinite(amount)) return payment;
  const paid = Number(paidAmount) || 0;
  const paidLabel = paid > 0 ? `Paid $${paid.toFixed(2)} · ` : paid < 0 ? `Net refunded $${Math.abs(paid).toFixed(2)} · ` : "";
  if (amount > 0) return `${paidLabel}Still needs to pay $${amount.toFixed(2)}`;
  if (amount < 0) return `${paidLabel}Credit balance $${Math.abs(amount).toFixed(2)}`;
  return paid > 0 ? `${paidLabel}Paid in full` : "No balance due";
};

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (character) => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  "\"": "&quot;",
  "'": "&#39;",
})[character] || character);

const getLeaderNameParts = (tour: Tour) => {
  const groups = getTourFlightGroups(tour);
  if (groups.length === 1 && groups[0].id === "primary") {
    const nameParts = (tour.leader || tour.name || "").trim().split(/\s+/);
    return {
      firstName: (tour.leader_first_name?.trim() || nameParts[0] || "").toUpperCase(),
      lastName: (tour.leader_last_name?.trim() || nameParts.slice(1).join(" ")).toUpperCase(),
    };
  }
  const leaders = groups.map((group) => {
    const parts = group.leader.trim().split(/\s+/);
    return { firstName: parts[0] || "", lastName: parts.slice(1).join(" ") };
  });
  return {
    firstName: leaders.map((leader) => leader.firstName).filter(Boolean).join(" / ").toUpperCase(),
    lastName: leaders.map((leader) => leader.lastName).filter(Boolean).join(" / ").toUpperCase(),
  };
};

const getTourMembers = (tour: Tour) => getTourFlightGroups(tour)
  .flatMap((group) => group.members.split(","))
  .map((member) => formatScheduleMemberName(member.trim()))
  .filter(Boolean);

type SavedInvoice = { id: string; tourId: string; invoiceNumber: string; customerName: string; customerEmail: string; paidAmount: number; isWalkIn: boolean; scheduleActionsAvailable: boolean };

const getTourPaidAmount = (tour: Tour, invoices: SavedInvoice[]) => invoices
  .filter((invoice) => invoice.tourId === tour.id)
  .reduce((total, invoice) => total + (Number(invoice.paidAmount) || 0), 0);

const getTourInvoiceNumbers = (tour: Tour, invoices: SavedInvoice[]) => {
  const customerName = `${tour.leader_first_name || ""} ${tour.leader_last_name || ""}`.trim().toLowerCase() || (tour.leader || tour.name || "").trim().toLowerCase();
  const customerEmail = (tour.email || "").trim().toLowerCase();
  return [...new Set([
    tour.invoice,
    ...invoices.filter((invoice) =>
      invoice.tourId === tour.id ||
      (customerEmail && invoice.customerEmail.trim().toLowerCase() === customerEmail) ||
      (customerName && invoice.customerName.trim().toLowerCase() === customerName),
    ).map((invoice) => invoice.invoiceNumber),
  ].map((number) => number.trim()).filter(Boolean))];
};

const activityNameToKey: { [key: string]: string } = {
  "City Tour": "city_tour",
  "Ice Fishing": "fishing",
  "Dog Sledging": "dog_sledging",
  "Snowmobile": "snowmobile_atv",
  "Cameron Fall Hiking": "hiking",
  "Ice Lake Tour": "aurora_village",
  "Aurora Viewing": "nlt",
  "Aurora Village": "aurora_village_activity",
};

const getDayLabel = (dayIndex: number): string => {
  if (dayIndex === 0) return "Arrival";
  if (dayIndex === 1) return "Day 1";
  if (dayIndex === 2) return "Day 2";
  if (dayIndex === 3) return "Day 3";
  return `Day ${dayIndex}`;
};

const getActivityDetails = (tour: Tour, activityKey: string): { text: string; notes?: string } => {
  if (!tour.activity_schedule) {
    const value = tour[activityKey as keyof Tour] as string;
    if (value === "Yes") {
      return { text: "Activity scheduled (timing not fixed)" };
    }
    return { text: value || "No" };
  }

  try {
    const schedule = JSON.parse(tour.activity_schedule);
    const activityName = Object.keys(activityNameToKey).find(
      (name) => activityNameToKey[name] === activityKey
    );

    if (!activityName) {
      const value = tour[activityKey as keyof Tour] as string;
      if (value === "Yes") {
        return { text: "Activity scheduled (timing not fixed)" };
      }
      return { text: value || "No" };
    }

    const dayDetails: string[] = [];
    const allNotes: string[] = [];

    for (const dayIndex in schedule) {
      const dayNum = parseInt(dayIndex);
      const dayData = schedule[dayNum];

      if (!dayData) continue;

      const allActivities = [
        ...(dayData.plannedActivities || []),
        ...(dayData.arrivalActivities || []),
        ...(dayData.hotelActivities || []),
      ];

      const matchingActivities = allActivities.filter(
        (activity: any) => activity.name === activityName
      );

      if (matchingActivities.length > 0) {
        const dayLabel = getDayLabel(dayNum);
        for (const activity of matchingActivities) {
          if (activity.timings && activity.timings.length > 0 && activity.timings[0]) {
            const timing = activity.timings[0];
            dayDetails.push(`${dayLabel}: ${timing}`);
          } else {
            dayDetails.push(dayLabel);
          }
          if (activity.notes) {
            allNotes.push(activity.notes);
          }
        }
      }
    }

    const activityFlag = tour[activityKey as keyof Tour] as string;
    return {
      text: dayDetails.length > 0 ? dayDetails.join(", ") : activityFlag === "Yes" ? "Activity scheduled (timing not fixed)" : "No",
      notes: allNotes.length > 0 ? allNotes.join(" | ") : undefined,
    };
  } catch (error) {
    const value = tour[activityKey as keyof Tour] as string;
    if (value === "Yes") {
      return { text: "Activity scheduled (timing not fixed)" };
    }
    return { text: value || "No" };
  }
};

export default function Schedule() {
  const today = useToday();
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const location = useLocation();
  const navigate = useNavigate();
  const restoredView = (location.state as { scheduleView?: ScheduleView } | null)?.scheduleView;
  const [tours, setTours] = useState<Tour[]>([]);
  const [selectedTourId, setSelectedTourId] = useState<string | null>(restoredView?.selectedTourId ?? null);
  const [showTodayArrivals, setShowTodayArrivals] = useState(restoredView?.showTodayArrivals ?? false);
  const [savedInvoices, setSavedInvoices] = useState<SavedInvoice[]>([]);
  const [searchDateFrom, setSearchDateFrom] = useState(restoredView?.searchDateFrom ?? "");
  const [searchDateTo, setSearchDateTo] = useState(restoredView?.searchDateTo ?? "");
  const [searchInvoice, setSearchInvoice] = useState(restoredView?.searchInvoice ?? "");
  const [searchName, setSearchName] = useState(restoredView?.searchName ?? "");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTour, setEditingTour] = useState<Tour | null>(null);
  const [editingWalkInInvoice, setEditingWalkInInvoice] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(true);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [tourToDelete, setTourToDelete] = useState<string | null>(null);
  const [isTourActionInProgress, setIsTourActionInProgress] = useState(false);
  const [printDialogOpen, setPrintDialogOpen] = useState(false);
  const [printDateFrom, setPrintDateFrom] = useState("");
  const [printDateTo, setPrintDateTo] = useState("");
  const [exportPreviewOpen, setExportPreviewOpen] = useState(false);
  const [emailDialogOpen, setEmailDialogOpen] = useState(false);
  const [pendingTourData, setPendingTourData] = useState<{
    tourData: Omit<Tour, "id" | "invoice">;
    tourId?: string;
    operation: "create" | "update";
    tourName?: string;
    walkInInvoice?: Record<string, unknown>;
  } | null>(null);
  const [pendingStatusChange, setPendingStatusChange] = useState<{
    tour: Tour;
    is_cancelled: boolean;
  } | null>(null);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [savedWalkInInvoice, setSavedWalkInInvoice] = useState<Record<string, any> | null>(null);
  const [walkInInvoiceActionsOpen, setWalkInInvoiceActionsOpen] = useState(false);
  const [walkInInvoiceRecipient, setWalkInInvoiceRecipient] = useState("");
  const [walkInInvoiceMessage, setWalkInInvoiceMessage] = useState("");
  const [sendingWalkInInvoice, setSendingWalkInInvoice] = useState(false);
  const [loadingWalkInInvoiceId, setLoadingWalkInInvoiceId] = useState("");

  // Ensure tours is always an array
  const safeTours = Array.isArray(tours) ? tours : [];

  // Subscribe to real-time changes
  useRealtimeSync({
    table: "tours",
    onInsert: (newTour) => {
      toast.success(`New tour added: ${newTour.name || newTour.invoice}`);
      fetchTours(searchDateFrom, searchDateTo, searchInvoice, searchName);
    },
    onUpdate: (updatedTour) => {
      setTours((prevTours) =>
        prevTours.map((tour) =>
          tour.id === updatedTour.id ? updatedTour : tour
        )
      );
      toast.success(`Tour updated: ${updatedTour.name || updatedTour.invoice}`);
    },
    onDelete: (deletedTour) => {
      setTours((prevTours) =>
        prevTours.filter((tour) => tour.id !== deletedTour.id)
      );
      toast.success(`Tour deleted: ${deletedTour.name || deletedTour.invoice}`);
    },
  });

  useEffect(() => {
    fetchTours(searchDateFrom, searchDateTo, searchInvoice, searchName);
    fetchSavedInvoices();
  }, []);

  const fetchSavedInvoices = async () => {
    try {
      const token = localStorage.getItem("sessionToken");
      const response = await fetch("/api/invoice-references", { headers: token ? { Authorization: `Bearer ${token}` } : {} });
      if (!response.ok) return;
      const data = await response.json();
      setSavedInvoices(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error("Error fetching invoices:", error);
    }
  };

  const fetchTours = async (dateFrom = "", dateTo = "", invoice = "", name = "") => {
    try {
      const params = new URLSearchParams();
      if (dateFrom) params.append("dateFrom", dateFrom);
      if (dateTo) params.append("dateTo", dateTo);
      if (invoice) params.append("invoice", invoice);
      if (name) params.append("name", name);

      const url = `/api/tours${params.toString() ? `?${params.toString()}` : ""}`;
      const response = await fetch(url);

      if (!response.ok) {
        console.error("Error response from API:", response.status);
        setTours([]);
        setLoading(false);
        return;
      }

      const data = await response.json();

      // Ensure data is an array
      setTours(Array.isArray(data) ? data : []);

      setLoading(false);
    } catch (error) {
      console.error("Error fetching tours:", error);
      setTours([]);
      setLoading(false);
    }
  };

  useEffect(() => {
    const refreshTours = () => {
      void fetchTours(searchDateFrom, searchDateTo, searchInvoice, searchName);
    };
    window.addEventListener("invoice-saved", refreshTours);
    window.addEventListener("focus", refreshTours);
    return () => {
      window.removeEventListener("invoice-saved", refreshTours);
      window.removeEventListener("focus", refreshTours);
    };
  }, [searchDateFrom, searchDateTo, searchInvoice, searchName]);

  const handleDateFromChange = (value: string) => {
    setSearchDateFrom(value);
    fetchTours(value, searchDateTo, searchInvoice, searchName);
  };

  const handleDateToChange = (value: string) => {
    setSearchDateTo(value);
    fetchTours(searchDateFrom, value, searchInvoice, searchName);
  };

  const handleInvoiceChange = (value: string) => {
    setSearchInvoice(value);
    fetchTours(searchDateFrom, searchDateTo, value, searchName);
  };

  const handleNameChange = (value: string) => {
    setSearchName(value);
    fetchTours(searchDateFrom, searchDateTo, searchInvoice, value);
  };

  const handleRefresh = () => {
    setSearchDateFrom("");
    setSearchDateTo("");
    setSearchInvoice("");
    setSearchName("");
    fetchTours("", "", "", "");
  };

  const handleAddTour = async (tourData: Omit<Tour, "id" | "invoice">, walkInInvoice?: Record<string, unknown>) => {
    setPendingStatusChange(null);
    setEditingWalkInInvoice(null);
    setIsModalOpen(false);
    setPendingTourData({
      tourData,
      walkInInvoice,
      operation: "create",
      tourName: tourData.name,
    });
    setEmailDialogOpen(true);
  };

  const handleUpdateTour = async (id: string, tourData: Omit<Tour, "id" | "invoice">, walkInInvoice?: Record<string, unknown>) => {
    setPendingStatusChange(null);
    setIsModalOpen(false);
    setPendingTourData({
      tourData,
      walkInInvoice,
      tourId: id,
      operation: "update",
      tourName: tourData.name,
    });
    setEmailDialogOpen(true);
  };

  const handleConfirmEmailRecipients = async (recipients: string[]) => {
    if (!pendingTourData && !pendingStatusChange) return;

    try {
      setSendingEmail(true);
      const sessionToken = localStorage.getItem("sessionToken");
      const headers: HeadersInit = { "Content-Type": "application/json" };
      if (sessionToken) {
        headers["Authorization"] = `Bearer ${sessionToken}`;
      }

      if (pendingStatusChange) {
        const response = await fetch(`/api/tours/${pendingStatusChange.tour.id}`, {
          method: "PATCH",
          headers,
          body: JSON.stringify({
            is_cancelled: pendingStatusChange.is_cancelled,
            customRecipients: recipients,
          }),
        });
        if (!response.ok) throw new Error("Failed to update tour status");

        const result = await response.json();
        setTours((currentTours) =>
          currentTours.map((tour) =>
            tour.id === pendingStatusChange.tour.id ? result : tour,
          ),
        );

        const action = pendingStatusChange.is_cancelled ? "canceled" : "restored";
        if (result.emailSent) {
          const emailTime = new Date(result.emailSent.timestamp).toLocaleTimeString();
          toast.success(`Email sent to ${result.emailSent.recipientCount} staff members at ${emailTime}`, {
            description: `${result.emailSent.senderName} notified that the tour was ${action}`,
          });
        } else {
          toast.success(`Tour ${action}`, {
            description: recipients.length === 0 ? "No email notification was sent." : "The status was updated without an email notification.",
          });
        }
      } else if (pendingTourData) {
        const payload = {
          ...pendingTourData.tourData,
          customRecipients: recipients,
        };

        let response;
        if (pendingTourData.operation === "create" && pendingTourData.walkInInvoice) {
          response = await fetch("/api/walk-in-invoices", {
            method: "POST",
            headers,
            body: JSON.stringify({ tour: payload, invoice: pendingTourData.walkInInvoice }),
          });
        } else if (pendingTourData.operation === "create") {
          response = await fetch("/api/tours", {
            method: "POST",
            headers,
            body: JSON.stringify(payload),
          });
        } else if (pendingTourData.walkInInvoice) {
          response = await fetch(`/api/walk-in-invoices/${encodeURIComponent(String(pendingTourData.walkInInvoice.id || ""))}`, {
            method: "PUT",
            headers,
            body: JSON.stringify({ tour: payload, invoice: pendingTourData.walkInInvoice }),
          });
        } else {
          response = await fetch(`/api/tours/${pendingTourData.tourId}`, {
            method: "PUT",
            headers,
            body: JSON.stringify(payload),
          });
        }

        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Failed to save tour");
        await fetchSavedInvoices();
        if (pendingTourData.walkInInvoice && result.invoice) {
          setSavedWalkInInvoice(result.invoice);
          setWalkInInvoiceRecipient(result.invoice.customerEmail || "");
          setWalkInInvoiceMessage("");
          setWalkInInvoiceActionsOpen(true);
        }

        if (pendingTourData.operation === "create" && pendingTourData.walkInInvoice) {
          setTours((current) => [...current, result.tour]);
        } else if (pendingTourData.operation === "create") {
          setTours((current) => [...current, result]);
        } else if (pendingTourData.walkInInvoice && result.tour) {
          setTours((current) => current.map((tour) => tour.id === pendingTourData.tourId ? result.tour : tour));
        } else {
          setTours((current) => current.map((tour) => (tour.id === pendingTourData.tourId ? result : tour)));
        }

        if (result.emailSent) {
          const emailTime = new Date(result.emailSent.timestamp).toLocaleTimeString();
          const action = pendingTourData.operation === "create" ? "created" : "updated";
          toast.success(`Email sent to ${result.emailSent.recipientCount} staff members at ${emailTime}`, {
            description: `From: ${result.emailSent.senderName} - Tour ${action}`,
          });
        } else {
          const action = pendingTourData.operation === "create" ? "created" : "updated";
          toast.success(pendingTourData.walkInInvoice ? `Tour and invoice ${action} successfully` : `Tour ${action} successfully`, {
            description: pendingTourData.walkInInvoice ? `Invoice ${result.invoice.invoiceNumber} · ${result.invoice.customerName}` : "No email recipients were selected",
          });
        }
      }

      setEmailDialogOpen(false);
      setPendingTourData(null);
      setPendingStatusChange(null);
    } catch (error) {
      console.error("Error processing tour:", error);
      toast.error(error instanceof Error ? error.message : "Failed to process tour");
    } finally {
      setSendingEmail(false);
    }
  };

  const openWalkInInvoiceActions = async (invoiceId: string) => {
    setLoadingWalkInInvoiceId(invoiceId);
    try {
      const token = localStorage.getItem("sessionToken");
      const response = await fetch(`/api/walk-in-invoices/${encodeURIComponent(invoiceId)}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const invoice = await response.json();
      if (!response.ok) throw new Error(invoice.error || "Could not load invoice");
      setSavedWalkInInvoice(invoice);
      setWalkInInvoiceRecipient(invoice.customerEmail || "");
      setWalkInInvoiceMessage("");
      setWalkInInvoiceActionsOpen(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not load invoice");
    } finally {
      setLoadingWalkInInvoiceId("");
    }
  };

  const editSavedWalkInInvoice = () => {
    if (!savedWalkInInvoice) return;
    const linkedTour = tours.find((tour) => tour.id === String(savedWalkInInvoice.tourId || ""));
    if (!linkedTour) {
      toast.error("The linked Schedule tour could not be found");
      return;
    }
    setWalkInInvoiceActionsOpen(false);
    setEditingTour(linkedTour);
    setEditingWalkInInvoice(savedWalkInInvoice);
    setIsModalOpen(true);
  };

  const downloadWalkInInvoice = async () => {
    if (!savedWalkInInvoice) return;
    try {
      const pdf = await createWalkInInvoicePdf(savedWalkInInvoice);
      const filename = `Invoice-${String(savedWalkInInvoice.invoiceNumber || "Walk-in").replace(/[^a-z0-9-_]/gi, "")}.pdf`;
      pdf.save(filename);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create invoice PDF");
    }
  };

  const printWalkInInvoice = async () => {
    if (!savedWalkInInvoice) return;
    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      toast.error("Allow pop-ups to print this invoice");
      return;
    }
    try {
      const pdf = await createWalkInInvoicePdf(savedWalkInInvoice);
      pdf.autoPrint();
      printWindow.location.href = String(pdf.output("bloburl"));
    } catch (error) {
      printWindow.close();
      toast.error(error instanceof Error ? error.message : "Could not prepare invoice for printing");
    }
  };

  const emailWalkInInvoice = async () => {
    if (!savedWalkInInvoice || !walkInInvoiceRecipient.trim()) return;
    setSendingWalkInInvoice(true);
    try {
      const pdf = await createWalkInInvoicePdf(savedWalkInInvoice);
      const dataUrl = pdf.output("datauristring");
      const token = localStorage.getItem("sessionToken");
      const response = await fetch("/api/invoices/send", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({
          invoiceId: savedWalkInInvoice.id,
          recipients: [walkInInvoiceRecipient.trim()],
          pdfBase64: dataUrl.slice(dataUrl.indexOf(",") + 1),
          filename: `Invoice-${String(savedWalkInInvoice.invoiceNumber || "Walk-in").replace(/[^a-z0-9-_]/gi, "")}.pdf`,
          message: walkInInvoiceMessage,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not send invoice");
      toast.success(`Invoice ${savedWalkInInvoice.invoiceNumber} emailed to ${walkInInvoiceRecipient.trim()}`);
      setWalkInInvoiceActionsOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not send invoice");
    } finally {
      setSendingWalkInInvoice(false);
    }
  };

  const requestTourStatusChange = (tour: Tour, isCancelled: boolean) => {
    if (isTourActionInProgress) return;

    setPendingTourData(null);
    setPendingStatusChange({ tour, is_cancelled: isCancelled });
    setEmailDialogOpen(true);
  };

  const handleRestoreTour = (tour: Tour) => {
    if (!tour.is_cancelled) return;
    requestTourStatusChange(tour, false);
  };

  const handleDeleteClick = (tour: Tour) => {
    if (!tour.is_cancelled) {
      requestTourStatusChange(tour, true);
      return;
    }

    setTourToDelete(tour.id);
    setDeleteConfirmOpen(true);
  };

  const confirmDelete = async () => {
    if (!tourToDelete || isTourActionInProgress) return;

    setIsTourActionInProgress(true);
    try {
      const sessionToken = localStorage.getItem("sessionToken");
      const headers: HeadersInit = {};
      if (sessionToken) {
        headers["Authorization"] = `Bearer ${sessionToken}`;
      }

      const response = await fetch(`/api/tours/${tourToDelete}`, {
        method: "DELETE",
        headers,
      });
      if (!response.ok) throw new Error("Failed to delete tour");

      const result = await response.json();
      setTours((currentTours) => currentTours.filter((tour) => tour.id !== tourToDelete));

      if (result.emailSent) {
        const emailTime = new Date(result.emailSent.timestamp).toLocaleTimeString();
        toast.success(`Email sent to ${result.emailSent.recipientCount} staff members at ${emailTime}`, {
          description: `From: ${result.emailSent.senderName} - Tour permanently deleted`,
        });
      } else {
        toast.success("Tour permanently deleted", {
          description: "The canceled tour and its information were removed from the system.",
        });
      }
      setDeleteConfirmOpen(false);
      setTourToDelete(null);
    } catch (error) {
      console.error("Error deleting tour:", error);
      toast.error("Failed to permanently delete tour", {
        description: "The tour information was not removed. Please try again.",
      });
    } finally {
      setIsTourActionInProgress(false);
    }
  };

  const cancelDelete = () => {
    setDeleteConfirmOpen(false);
    setTourToDelete(null);
  };

  const handleEditClick = (tour: Tour) => {
    setEditingWalkInInvoice(null);
    setEditingTour(tour);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setEditingTour(null);
    setEditingWalkInInvoice(null);
  };

  const handlePrintClick = () => {
    setPrintDialogOpen(true);
  };

  const handleConfirmPrint = () => {
    if (!printDateFrom || !printDateTo) {
      toast.error("Please select both from and to dates");
      return;
    }

    if (new Date(printDateFrom) > new Date(printDateTo)) {
      toast.error("'From' date must be before 'To' date");
      return;
    }

    const filteredTours = sortedTours.filter((tour) => {
      return tour.start_date >= printDateFrom && tour.start_date <= printDateTo;
    });

    const printWindow = window.open("", "", "height=900,width=1200");
    if (!printWindow) {
      toast.error("Failed to open print window");
      return;
    }

    const tableRows = filteredTours
      .map(
        (tour) => `
        <tr>
          <td style="padding: 4px; font-size: 9px; border: 1px solid #ccc;">${getBookingDate(tour)}</td>
          <td style="padding: 4px; font-size: 9px; border: 1px solid #ccc;">${escapeHtml(getTourInvoiceNumbers(tour, savedInvoices).join(", ") || "Not assigned yet")}</td>
          <td style="padding: 4px; font-size: 9px; border: 1px solid #ccc;">${tour.language}</td>
          <td style="padding: 4px; font-size: 9px; border: 1px solid #ccc;">${getLeaderNameParts(tour).firstName}</td>
          <td style="padding: 4px; font-size: 9px; border: 1px solid #ccc;">${getLeaderNameParts(tour).lastName}</td>
          <td style="padding: 4px; font-size: 9px; border: 1px solid #ccc;">${escapeHtml(tour.email || "-")}</td>
          <td style="padding: 4px; font-size: 9px; border: 1px solid #ccc; text-align: center;">${tour.pax}</td>
          <td style="padding: 4px; font-size: 9px; border: 1px solid #ccc;">${escapeHtml(getTourMembers(tour).join(", ") || "-")}</td>
          <td style="padding: 4px; font-size: 9px; border: 1px solid #ccc;">${tour.group_id}</td>
          <td style="padding: 4px; font-size: 9px; border: 1px solid #ccc;">${tour.dnr}</td>
          <td style="padding: 4px; font-size: 9px; border: 1px solid #ccc;">${getStayProgress(tour.arrival, tour.departure, tour.activity_schedule, tour.td, today)}</td>
          <td style="padding: 4px; font-size: 9px; border: 1px solid #ccc;">${escapeHtml(getAgentDisplayName(tour.agent, isAdmin))}</td>
          <td style="padding: 4px; font-size: 9px; border: 1px solid #ccc;">${escapeHtml(getTourFlightDetails(tour, "arrival"))}</td>
          <td style="padding: 4px; font-size: 9px; border: 1px solid #ccc;">${escapeHtml(getTourFlightDetails(tour, "departure"))}</td>
          <td style="padding: 4px; font-size: 9px; border: 1px solid #ccc;">${escapeHtml(getHotelStaySummary(tour))}</td>
          <td style="padding: 4px; font-size: 9px; border: 1px solid #ccc;">${escapeHtml(formatGearNotes(tour.gears || ""))}</td>
          <td style="padding: 4px; font-size: 9px; border: 1px solid #ccc; text-align: center;">${tour.snowshoe}</td>
          <td style="padding: 4px; font-size: 9px; border: 1px solid #ccc; text-align: center;">${tour.nlt}</td>
          <td style="padding: 4px; font-size: 9px; border: 1px solid #ccc; text-align: center;">${tour.city_tour}</td>
          <td style="padding: 4px; font-size: 9px; border: 1px solid #ccc; text-align: center;">${tour.hiking}</td>
          <td style="padding: 4px; font-size: 9px; border: 1px solid #ccc; text-align: center;">${tour.fishing}</td>
          <td style="padding: 4px; font-size: 9px; border: 1px solid #ccc; text-align: center;">${tour.dog_sledging}</td>
          <td style="padding: 4px; font-size: 9px; border: 1px solid #ccc; text-align: center;">${tour.snowmobile_atv}</td>
          <td style="padding: 4px; font-size: 9px; border: 1px solid #ccc; text-align: center;">${tour.aurora_village}</td>
          <td style="padding: 4px; font-size: 9px; border: 1px solid #ccc;">${escapeHtml(paymentStatus(tour.payment, getTourPaidAmount(tour, savedInvoices)))}</td>
          <td style="padding: 4px; font-size: 9px; border: 1px solid #ccc;">${tour.reservation_number}</td>
          <td style="padding: 4px; font-size: 9px; border: 1px solid #ccc;">${tour.remarks}</td>
        </tr>
      `
      )
      .join("");

    const htmlContent = `
      <html>
        <head>
          <title>Tour Schedule Report</title>
          <style>
            @page { size: landscape; margin: 10mm; }
            html { zoom: 67%; }
            body { font-family: 'Segoe UI', Arial, sans-serif; margin: 20px; background: white; }
            h1 { font-size: 20px; margin-bottom: 10px; color: #1e40af; text-align: center; font-weight: bold; }
            .date-range { color: #666; font-size: 12px; margin-bottom: 20px; text-align: center; font-style: italic; }
            table { width: 100%; border-collapse: collapse; margin-bottom: 30px; font-size: 9px; }
            th { background: linear-gradient(135deg, #3b82f6 0%, #2563eb 100%); color: white; font-weight: bold; padding: 4px; text-align: left; border: 1px solid #1e40af; }
            @media print {
              body { margin: 0; padding: 10mm; }
              html { zoom: 67%; }
              th { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            }
          </style>
        </head>
        <body>
          <h1>Tour Schedule Report</h1>
          <p class="date-range">Tour period: ${new Date(printDateFrom).toLocaleDateString("en-US", {
            year: "numeric",
            month: "short",
            day: "numeric",
          })} to ${new Date(printDateTo).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    })}</p>
          <p style="color: #666; font-size: 12px; margin-bottom: 20px;">Total Tours: ${filteredTours.length}</p>
          <table>
            <thead>
              <tr>
                <th>BOOKED</th>
                <th>INV</th>
                <th>LANG</th>
                <th>FIRST NAME</th>
                <th>LAST NAME</th>
                <th>EMAIL</th>
                <th>PAX</th>
                <th>MEMBERS</th>
                <th>GRP</th>
                <th>DNR</th>
                <th>T/D</th>
                <th>AGT</th>
                <th>ARR</th>
                <th>DEP</th>
                <th>HOTEL STAYS</th>
                <th>GRS</th>
                <th>SNW</th>
                <th>NLT</th>
                <th>CTR</th>
                <th>HIK</th>
                <th>FSH</th>
                <th>DOG</th>
                <th>SLD</th>
                <th>AUR</th>
                <th>PAY</th>
                <th>RES#</th>
                <th>RMK</th>
              </tr>
            </thead>
            <tbody>
              ${tableRows}
            </tbody>
          </table>
        </body>
      </html>
    `;

    printWindow.document.write(htmlContent);
    printWindow.document.close();
    setPrintDialogOpen(false);
    setPrintDateFrom("");
    setPrintDateTo("");
    setTimeout(() => {
      printWindow.print();
    }, 250);
  };

  const handleCancelPrint = () => {
    setPrintDialogOpen(false);
    setPrintDateFrom("");
    setPrintDateTo("");
  };

  const sortedTours = [...safeTours].sort((a, b) => {
    const bookingDateA = getBookingDate(a);
    const bookingDateB = getBookingDate(b);
    if (bookingDateA === "-") return bookingDateB === "-" ? 0 : 1;
    if (bookingDateB === "-") return -1;
    return bookingDateA.localeCompare(bookingDateB);
  });
  const todayArrivalDate = bookingDateFormatter.format(today);
  const todayArrivalTours = sortedTours.filter((tour) =>
    getTourFlightGroups(tour).some((group) => group.arrival.split("|")[0].trim() === todayArrivalDate),
  );
  const displayedTours = showTodayArrivals ? todayArrivalTours : sortedTours;

  const handleToggleTodayArrivals = () => {
    if (!showTodayArrivals && todayArrivalTours.length === 0) {
      toast.info("No tours are arriving today.");
      return;
    }
    setShowTodayArrivals((showing) => !showing);
  };

  const exportPreviewTours = sortedTours.filter(
    (tour) => tour.start_date >= searchDateFrom && tour.start_date <= searchDateTo,
  );

  const handleExportExcel = () => {
    if (!searchDateFrom || !searchDateTo) {
      toast.error("Please select both From Date and To Date before exporting.");
      return;
    }
    if (searchDateFrom > searchDateTo) {
      toast.error("From Date must be before or equal to To Date.");
      return;
    }
    if (exportPreviewTours.length === 0) {
      toast.error("No tours found in the selected date range.");
      return;
    }
    setExportPreviewOpen(true);
  };

  const handleConfirmExportExcel = async () => {
    const XLSX = await import("xlsx-js-style");
    const headers = [
      "BOOKED", "INV", "LANG", "FIRST NAME", "LAST NAME", "EMAIL", "PAX", "MEMBERS", "GRP", "DNR", "T/D", "AGT", "ARR", "DEP", "HOTEL STAYS", "GEAR / SIZE", "Snowshoe",
      "Aurora Viewing", "City Tour", "Cameron Fall Hiking", "Ice Fishing", "Dog Sledging", "Snowmobile", "Ice Lake Tour", "Aurora Village", "PAY", "RES#", "RMK", "STATUS",
    ];
    const rows = exportPreviewTours.map((tour) => {
      const { firstName, lastName } = getLeaderNameParts(tour);
      const activityCell = (key: string) => {
        const details = getActivityDetails(tour, key);
        return details.notes ? `${details.text} | Note: ${details.notes}` : details.text;
      };

      return [
        getBookingDate(tour),
        getTourInvoiceNumbers(tour, savedInvoices).join(", ") || "Not assigned yet",
        tour.language,
        firstName,
        lastName,
        tour.email || "",
        tour.pax,
        getTourMembers(tour).join(", "),
        tour.group_id,
        tour.dnr,
        getStayProgress(tour.arrival, tour.departure, tour.activity_schedule, tour.td, today),
        getAgentDisplayName(tour.agent, isAdmin),
        tour.arrival,
        tour.departure,
        getHotelStaySummary(tour),
        formatGearNotes(tour.gears || ""),
        tour.snowshoe,
        activityCell("nlt"),
        activityCell("city_tour"),
        activityCell("hiking"),
        activityCell("fishing"),
        activityCell("dog_sledging"),
        activityCell("snowmobile_atv"),
        activityCell("aurora_village"),
        activityCell("aurora_village_activity"),
        paymentStatus(tour.payment, getTourPaidAmount(tour, savedInvoices)),
        tour.reservation_number,
        tour.remarks,
        tour.is_cancelled ? "CANCELLED" : "Active",
      ];
    });
    const activeCount = rows.filter((row) => row[28] === "Active").length;
    const cancelledCount = rows.length - activeCount;
    const worksheet = XLSX.utils.aoa_to_sheet([
      ["TOUR SCHEDULE"],
      ["TOUR DATE RANGE", searchDateFrom, "TO", searchDateTo],
      ["TOTAL TOURS", rows.length, "ACTIVE", activeCount, "CANCELLED", cancelledCount],
      [],
      headers,
      ...rows,
    ]);
    const lastColumn = XLSX.utils.encode_col(headers.length - 1);
    worksheet["!merges"] = [XLSX.utils.decode_range(`A1:${lastColumn}1`)];
    worksheet["!autofilter"] = { ref: `A5:${lastColumn}${rows.length + 5}` };
    worksheet["!cols"] = [
      { wch: 13 }, { wch: 14 }, { wch: 10 }, { wch: 18 }, { wch: 18 }, { wch: 28 }, { wch: 8 },
      { wch: 28 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 14 }, { wch: 26 },
      { wch: 26 }, { wch: 24 }, { wch: 14 }, { wch: 14 }, { wch: 20 }, { wch: 16 },
      { wch: 24 }, { wch: 16 }, { wch: 18 }, { wch: 16 }, { wch: 18 }, { wch: 18 },
      { wch: 12 }, { wch: 16 }, { wch: 32 }, { wch: 14 },
    ];
    worksheet["!rows"] = [{ hpt: 34 }, { hpt: 24 }, { hpt: 24 }, { hpt: 8 }, { hpt: 36 }];

    const border = {
      top: { style: "thin", color: { rgb: "D7E0EA" } },
      bottom: { style: "thin", color: { rgb: "D7E0EA" } },
      left: { style: "thin", color: { rgb: "D7E0EA" } },
      right: { style: "thin", color: { rgb: "D7E0EA" } },
    };
    const activityBorder = {
      top: { style: "thin", color: { rgb: "7B8FA3" } },
      bottom: { style: "thin", color: { rgb: "7B8FA3" } },
      left: { style: "medium", color: { rgb: "536B82" } },
      right: { style: "medium", color: { rgb: "536B82" } },
    };
    const activityActiveFills = ["A9D18E", "9DC3E6", "8EAADB", "C6E0B4", "F4B183", "B4A7D6", "E6B8B7", "A4C2F4", "FFE699"];
    const activityInactiveFills = ["F2F8EC", "EFF6FC", "EFF3FA", "F3F8ED", "FEF4EB", "F4F1F8", "FCF0F0", "EFF4FC", "FFFAE8"];
    const headerFills = headers.map((_, index) => {
      if (index >= 15 && index <= 23) return activityActiveFills[index - 15];
      if (index === 6) return "FCE4D6";
      if (index === 13 || index === 14) return "DDEBF7";
      if (index === 15) return "E2F0D9";
      if (index === 16 || index === 17) return "D9EAF7";
      if (index >= 18 && index <= 23) return "E4DFEC";
      if (index >= 24) return "E7E6E6";
      return "FFF2CC";
    });

    for (let column = 0; column < headers.length; column += 1) {
      const titleCell = XLSX.utils.encode_cell({ r: 0, c: column });
      const rangeCell = XLSX.utils.encode_cell({ r: 1, c: column });
      const totalsCell = XLSX.utils.encode_cell({ r: 2, c: column });
      if (!worksheet[titleCell]) worksheet[titleCell] = { t: "z" };
      if (worksheet[titleCell]) worksheet[titleCell].s = {
        fill: { fgColor: { rgb: "17365D" } },
        font: { name: "Aptos Display", sz: 18, bold: true, color: { rgb: "FFFFFF" } },
        alignment: { vertical: "center", horizontal: "left" },
      };
      if (worksheet[rangeCell]) worksheet[rangeCell].s = {
        fill: { fgColor: { rgb: "DCE6F1" } },
        font: { bold: true, color: { rgb: "17365D" } },
        alignment: { vertical: "center", horizontal: "left" },
      };
      if (worksheet[totalsCell]) worksheet[totalsCell].s = {
        fill: { fgColor: { rgb: "EAF1F8" } },
        font: { bold: true, color: { rgb: "17365D" } },
        alignment: { vertical: "center", horizontal: "left" },
      };

      const headerCell = XLSX.utils.encode_cell({ r: 4, c: column });
      if (worksheet[headerCell]) worksheet[headerCell].s = {
        fill: { fgColor: { rgb: headerFills[column] } },
        font: { name: "Aptos", sz: 10, bold: true, color: { rgb: "24364B" } },
        alignment: { horizontal: "center", vertical: "center", wrapText: true },
        border,
      };
    }

    for (let rowIndex = 5; rowIndex < rows.length + 5; rowIndex += 1) {
      const isCancelled = rows[rowIndex - 5][27] === "CANCELLED";
      const rowFill = isCancelled ? "FCE4D6" : rowIndex % 2 === 0 ? "F3F7FB" : "FFFFFF";
      worksheet["!rows"][rowIndex] = { hpt: 28 };
      for (let column = 0; column < headers.length; column += 1) {
        const cell = worksheet[XLSX.utils.encode_cell({ r: rowIndex, c: column })];
        if (!cell) continue;
        const isActivity = column >= 15 && column <= 23;
        const activityValue = rows[rowIndex - 5][column];
        const hasActivity = isActivity && typeof activityValue === "string" && activityValue.trim() !== "" && !/^(no|-)$/i.test(activityValue.trim());
        const fill = isActivity
          ? hasActivity ? activityActiveFills[column - 15] : activityInactiveFills[column - 15]
          : rowFill;
        cell.s = {
          fill: { fgColor: { rgb: fill } },
          font: {
            name: "Aptos",
            sz: 10,
            bold: isCancelled || column === 3 || column === 4 || column === 27 || hasActivity,
            color: { rgb: isCancelled ? "9C0006" : isActivity && !hasActivity ? "697887" : "24364B" },
          },
          alignment: {
            vertical: "center",
            horizontal: column === 5 ? "center" : "left",
            wrapText: column === 6 || column === 26 || isActivity,
          },
          border: isActivity ? activityBorder : border,
        };
      }
      const statusCell = worksheet[XLSX.utils.encode_cell({ r: rowIndex, c: 27 })];
      if (statusCell && !isCancelled) {
        statusCell.s.fill = { fgColor: { rgb: "E2F0D9" } };
        statusCell.s.font.color = { rgb: "375623" };
      }
    }

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Tour Schedule");
    XLSX.writeFile(workbook, `tour-schedule-${searchDateFrom}-to-${searchDateTo}.xlsx`);
    setExportPreviewOpen(false);
    toast.success("Excel workbook downloaded.");
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <div className="flex-1 flex flex-col p-2 pt-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 mb-3">
          <h1 className="text-2xl font-bold text-gray-900">Tour Schedule</h1>
          <div className="flex items-center gap-2">
            <Button
              onClick={handleToggleTodayArrivals}
              disabled={sortedTours.length === 0 && !showTodayArrivals}
              variant="outline"
              className="text-sm"
            >
              {showTodayArrivals ? "Show All Tours" : "Today’s Arrivals"}
            </Button>
            <Button
              onClick={() => {
                setEditingTour(null);
                setEditingWalkInInvoice(null);
                setIsModalOpen(true);
              }}
              className="bg-blue-600 hover:bg-blue-700 text-white flex items-center gap-2 text-sm py-1 px-3"
            >
              <Plus size={16} /> Add Walk-in Tour
            </Button>
          </div>
        </div>

        {/* Search Filters */}
        <div className="mb-4 bg-white rounded-lg border border-gray-200 p-4 shadow-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">Tour From Date</label>
              <Input
                type="date"
                value={searchDateFrom}
                onChange={(e) => handleDateFromChange(e.target.value)}
                className="py-2 text-xs border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">Tour To Date</label>
              <Input
                type="date"
                value={searchDateTo}
                onChange={(e) => handleDateToChange(e.target.value)}
                className="py-2 text-xs border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">Invoice</label>
              <Input
                placeholder="Search invoice"
                value={searchInvoice}
                onChange={(e) => handleInvoiceChange(e.target.value)}
                className="py-2 text-xs border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">Name</label>
              <Input
                placeholder="Search name"
                value={searchName}
                onChange={(e) => handleNameChange(e.target.value)}
                className="py-2 text-xs border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
            <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-2">
              <Button
                onClick={handleRefresh}
                className="flex-1 bg-gray-500 hover:bg-gray-600 text-white text-xs py-2 px-3 rounded-lg flex items-center justify-center gap-1.5 font-medium"
              >
                <RotateCcw size={14} /> Clear All
              </Button>
              <Button
                onClick={handlePrintClick}
                className="flex-1 bg-green-600 hover:bg-green-700 text-white text-xs py-2 px-3 rounded-lg flex items-center justify-center gap-1.5 font-medium"
              >
                <Printer size={14} /> Print
              </Button>
              <Button
                onClick={handleExportExcel}
                disabled={sortedTours.length === 0}
                className="flex-1 bg-emerald-700 hover:bg-emerald-800 text-white text-xs py-2 px-3 rounded-lg flex items-center justify-center gap-1.5 font-medium"
              >
                <FileSpreadsheet size={14} /> Export Excel
              </Button>
            </div>
          </div>
        </div>

        {/* Table Container */}
        <div className="flex-1 bg-white rounded shadow overflow-hidden flex flex-col">
          {loading ? (
            <div className="p-8 text-center text-gray-500">Loading tours...</div>
          ) : displayedTours.length === 0 ? (
            <div className="p-8 text-center text-gray-500">{showTodayArrivals ? "No tours arriving today." : "No tours found"}</div>
          ) : (
            <div className="overflow-x-auto overflow-y-auto flex-1">
              <table className="border-collapse w-max min-w-full">
                <thead>
                  <tr className="bg-gray-100 border-b border-gray-400 sticky top-0 z-30">
                    <th className="px-1 py-1 text-left text-[10px] font-bold text-gray-700 bg-yellow-100 border-r border-gray-400 min-w-16 whitespace-nowrap sticky left-0 top-0 z-40">BOOKED</th>
                    <th className="px-1 py-1 text-left text-[10px] font-bold text-gray-700 bg-yellow-100 border-r border-gray-400 min-w-14 whitespace-nowrap">INV</th>
                    <th className="px-1 py-1 text-left text-[10px] font-bold text-gray-700 bg-yellow-100 border-r border-gray-400 min-w-12 whitespace-nowrap">LANG</th>
                    <th className="px-1 py-1 text-left text-[10px] font-bold text-gray-700 bg-yellow-100 border-r border-gray-400 min-w-20 whitespace-nowrap">FIRST NAME</th>
                    <th className="px-1 py-1 text-left text-[10px] font-bold text-gray-700 bg-yellow-100 border-r border-gray-400 min-w-20 whitespace-nowrap">LAST NAME</th>
                    <th className="px-1 py-1 text-left text-[10px] font-bold text-gray-700 bg-yellow-100 border-r border-gray-400 min-w-36 whitespace-nowrap">EMAIL</th>
                    <th className="px-1 py-1 text-left text-[10px] font-bold text-gray-700 bg-yellow-100 border-r border-gray-400 min-w-8 whitespace-nowrap">PAX</th>
                    <th className="px-1 py-1 text-left text-[10px] font-bold text-gray-700 bg-orange-100 border-r border-gray-400 min-w-32 whitespace-nowrap">MEMBERS</th>
                    <th className="px-1 py-1 text-left text-[10px] font-bold text-gray-700 bg-yellow-100 border-r border-gray-400 min-w-12 whitespace-nowrap">GRP</th>
                    <th className="px-1 py-1 text-left text-[10px] font-bold text-gray-700 bg-yellow-100 border-r border-gray-400 min-w-10 whitespace-nowrap">DNR</th>
                    <th className="px-1 py-1 text-left text-[10px] font-bold text-gray-700 bg-yellow-100 border-r border-gray-400 min-w-10 whitespace-nowrap">T/D</th>
                    <th className="px-1 py-1 text-left text-[10px] font-bold text-gray-700 bg-yellow-100 border-r border-gray-400 min-w-14 whitespace-nowrap">AGT</th>
                    <th className="px-1 py-1 text-left text-[10px] font-bold text-gray-700 bg-yellow-100 border-r border-gray-400 min-w-12 whitespace-nowrap">ARR</th>
                    <th className="px-1 py-1 text-left text-[10px] font-bold text-gray-700 bg-yellow-100 border-r border-gray-400 min-w-12 whitespace-nowrap">DEP</th>
                    <th className="px-1 py-1 text-left text-[10px] font-bold text-gray-700 bg-cyan-100 border-r border-gray-400 min-w-14 whitespace-nowrap">HOTEL STAYS</th>
                    <th className="px-1 py-1 text-left text-[10px] font-bold text-gray-700 bg-cyan-100 border-r border-gray-400 min-w-24 whitespace-nowrap">GEAR / SIZE</th>
                    <th className="px-1 py-1 text-left text-[10px] font-bold text-gray-700 bg-green-100 border-r border-gray-400 min-w-14 whitespace-nowrap">Snowshoe</th>
                    <th className="px-1 py-1 text-left text-[10px] font-bold text-gray-700 bg-blue-100 border-r border-gray-400 min-w-20 whitespace-nowrap">Aurora Viewing</th>
                    <th className="px-1 py-1 text-left text-[10px] font-bold text-gray-700 bg-blue-100 border-r border-gray-400 min-w-16 whitespace-nowrap">City Tour</th>
                    <th className="px-1 py-1 text-left text-[10px] font-bold text-gray-700 bg-purple-100 border-r border-gray-400 min-w-20 whitespace-nowrap">Cameron Fall Hiking</th>
                    <th className="px-1 py-1 text-left text-[10px] font-bold text-gray-700 bg-purple-100 border-r border-gray-400 min-w-16 whitespace-nowrap">Ice Fishing</th>
                    <th className="px-1 py-1 text-left text-[10px] font-bold text-gray-700 bg-purple-100 border-r border-gray-400 min-w-16 whitespace-nowrap">Dog Sledging</th>
                    <th className="px-1 py-1 text-left text-[10px] font-bold text-gray-700 bg-purple-100 border-r border-gray-400 min-w-16 whitespace-nowrap">Snowmobile</th>
                    <th className="px-1 py-1 text-left text-[10px] font-bold text-gray-700 bg-purple-100 border-r border-gray-400 min-w-16 whitespace-nowrap">Ice Lake Tour</th>
                    <th className="px-1 py-1 text-left text-[10px] font-bold text-gray-700 bg-purple-100 border-r border-gray-400 min-w-20 whitespace-nowrap">Aurora Village</th>
                    <th className="px-1 py-1 text-left text-[10px] font-bold text-gray-700 bg-gray-200 border-r border-gray-400 min-w-12 whitespace-nowrap">PAY</th>
                    <th className="px-1 py-1 text-left text-[10px] font-bold text-gray-700 bg-gray-200 border-r border-gray-400 min-w-14 whitespace-nowrap">RES#</th>
                    <th className="px-1 py-1 text-left text-[10px] font-bold text-gray-700 bg-gray-200 border-r border-gray-400 min-w-14 whitespace-nowrap">RMK</th>
                    <th className="px-1 py-1 text-left text-[10px] font-bold text-gray-700 bg-gray-200 border-r border-gray-400 min-w-20 whitespace-nowrap">STATUS</th>
                    <th className="px-1 py-1 text-left text-[10px] font-bold text-gray-700 bg-gray-200 min-w-28 whitespace-nowrap">ACT</th>
                  </tr>
                </thead>
                <tbody>
                  {displayedTours.map((tour) => (
                    <tr
                      key={tour.id}
                      onClick={() => setSelectedTourId(tour.id)}
                      onKeyDown={(event) => {
                        if (event.target !== event.currentTarget) return;
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          setSelectedTourId(tour.id);
                        }
                      }}
                      tabIndex={0}
                      aria-selected={selectedTourId === tour.id}
                      className={`cursor-pointer border-b border-gray-300 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 ${selectedTourId === tour.id ? "bg-blue-100" : tour.is_cancelled ? "bg-red-100 hover:bg-red-200" : "hover:bg-gray-100"}`}
                    >
                      <td className={`px-1 py-1 text-[10px] text-gray-900 border-r border-gray-300 min-w-16 whitespace-nowrap sticky left-0 ${selectedTourId === tour.id ? "bg-blue-100" : tour.is_cancelled ? "bg-red-100" : "bg-white"}`}>{getBookingDate(tour)}</td>
                      <td className="px-1 py-1 text-[10px] text-gray-900 border-r border-gray-300 min-w-20 whitespace-normal">
                        {savedInvoices.some((invoice) => invoice.tourId === tour.id && invoice.isWalkIn) && <div className="mb-1 inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-sky-800"><span className="h-1.5 w-1.5 rounded-full bg-sky-500" />WALK-IN</div>}
                        {getTourInvoiceNumbers(tour, savedInvoices).length ? getTourInvoiceNumbers(tour, savedInvoices).map((number) => <div key={number}>{number}</div>) : "Not assigned yet"}
                        {savedInvoices.filter((invoice) => invoice.tourId === tour.id && invoice.scheduleActionsAvailable).map((invoice) => <button key={invoice.id} type="button" onClick={() => void openWalkInInvoiceActions(invoice.id)} disabled={loadingWalkInInvoiceId === invoice.id} aria-label={`Download, print, or email invoice ${invoice.invoiceNumber}`} title={`Download, print, or email invoice ${invoice.invoiceNumber}`} className="mt-1 inline-flex items-center gap-1 rounded border border-blue-200 px-1.5 py-0.5 font-semibold text-blue-700 hover:bg-blue-50 disabled:opacity-50">{loadingWalkInInvoiceId === invoice.id ? "Loading…" : <><Download size={10} /> Actions</>}</button>)}
                      </td>
                      <td className="px-1 py-1 text-[10px] text-gray-900 border-r border-gray-300 min-w-12 whitespace-nowrap">{tour.language}</td>
                      <td className="px-1 py-1 text-[10px] text-gray-900 border-r border-gray-300 font-semibold min-w-20 whitespace-nowrap">{getLeaderNameParts(tour).firstName || "-"}</td>
                    <td className="px-1 py-1 text-[10px] text-gray-900 border-r border-gray-300 font-semibold min-w-20 whitespace-nowrap">{getLeaderNameParts(tour).lastName || "-"}</td>
                    <td className="px-1 py-1 text-[10px] text-gray-900 border-r border-gray-300 min-w-36 whitespace-nowrap">{tour.email || "-"}</td>
                    <td className="px-1 py-1 text-[10px] text-gray-900 border-r border-gray-300 text-center min-w-8 whitespace-nowrap">{tour.pax}</td>
                    <td className="px-1 py-1 text-[10px] text-gray-900 border-r border-gray-300 min-w-32 whitespace-normal">
                        {getTourMembers(tour).length > 0 ? (
                          <div className="text-[9px]">
                            {getTourMembers(tour).map((member, idx) => <div key={idx}>{member}</div>)}
                          </div>
                        ) : "-"}
                      </td>
                      <td className="px-1 py-1 text-[10px] text-gray-900 border-r border-gray-300 min-w-12 whitespace-nowrap">{tour.group_id}</td>
                      <td className="px-1 py-1 text-[10px] text-gray-900 border-r border-gray-300 min-w-10 whitespace-nowrap">{tour.dnr}</td>
                      <td className="px-1 py-1 text-[10px] text-gray-900 border-r border-gray-300 min-w-10 whitespace-nowrap">{getStayProgress(tour.arrival, tour.departure, tour.activity_schedule, tour.td, today)}</td>
                      <td className="px-1 py-1 text-[10px] text-gray-900 border-r border-gray-300 min-w-14 whitespace-nowrap">{getAgentDisplayName(tour.agent, isAdmin)}</td>
                      <td className="px-1 py-1 text-[10px] text-gray-900 border-r border-gray-300 min-w-12 whitespace-nowrap">{getTourFlightDetails(tour, "arrival")}</td>
                      <td className="px-1 py-1 text-[10px] text-gray-900 border-r border-gray-300 min-w-12 whitespace-nowrap">{getTourFlightDetails(tour, "departure")}</td>
                      <td className="px-1 py-1 text-[10px] text-gray-900 border-r border-gray-300 min-w-14 whitespace-nowrap">{getHotelStaySummary(tour)}</td>
                      <td className="px-2 py-1 text-[10px] text-gray-900 border-r border-gray-300 min-w-40 whitespace-normal break-words leading-relaxed" title={tour.gears || undefined}>{formatGearNotes(tour.gears || "")}</td>
                      <td className="px-1 py-1 text-[10px] text-gray-900 border-r border-gray-300 text-center min-w-10 whitespace-nowrap">{tour.snowshoe}</td>
                      {(() => {
                        const nltDetails = getActivityDetails(tour, "nlt");
                        return (
                          <td className="px-1 py-1 text-[10px] text-gray-900 border-r border-gray-300 text-left min-w-28 whitespace-normal">
                            <div>{nltDetails.text}</div>
                            {nltDetails.notes && <div className="text-[9px] text-gray-600 italic mt-0.5">Note: {nltDetails.notes}</div>}
                          </td>
                        );
                      })()}
                      {(() => {
                        const cityTourDetails = getActivityDetails(tour, "city_tour");
                        return (
                          <td className="px-1 py-1 text-[10px] text-gray-900 border-r border-gray-300 text-left min-w-28 whitespace-normal">
                            <div>{cityTourDetails.text}</div>
                            {cityTourDetails.notes && <div className="text-[9px] text-gray-600 italic mt-0.5">Note: {cityTourDetails.notes}</div>}
                          </td>
                        );
                      })()}
                      {(() => {
                        const hikingDetails = getActivityDetails(tour, "hiking");
                        return (
                          <td className="px-1 py-1 text-[10px] text-gray-900 border-r border-gray-300 text-left min-w-28 whitespace-normal">
                            <div>{hikingDetails.text}</div>
                            {hikingDetails.notes && <div className="text-[9px] text-gray-600 italic mt-0.5">Note: {hikingDetails.notes}</div>}
                          </td>
                        );
                      })()}
                      {(() => {
                        const fishingDetails = getActivityDetails(tour, "fishing");
                        return (
                          <td className="px-1 py-1 text-[10px] text-gray-900 border-r border-gray-300 text-left min-w-28 whitespace-normal">
                            <div>{fishingDetails.text}</div>
                            {fishingDetails.notes && <div className="text-[9px] text-gray-600 italic mt-0.5">Note: {fishingDetails.notes}</div>}
                          </td>
                        );
                      })()}
                      {(() => {
                        const dogSledgingDetails = getActivityDetails(tour, "dog_sledging");
                        return (
                          <td className="px-1 py-1 text-[10px] text-gray-900 border-r border-gray-300 text-left min-w-28 whitespace-normal">
                            <div>{dogSledgingDetails.text}</div>
                            {dogSledgingDetails.notes && <div className="text-[9px] text-gray-600 italic mt-0.5">Note: {dogSledgingDetails.notes}</div>}
                          </td>
                        );
                      })()}
                      {(() => {
                        const snowmobileDetails = getActivityDetails(tour, "snowmobile_atv");
                        return (
                          <td className="px-1 py-1 text-[10px] text-gray-900 border-r border-gray-300 text-left min-w-28 whitespace-normal">
                            <div>{snowmobileDetails.text}</div>
                            {snowmobileDetails.notes && <div className="text-[9px] text-gray-600 italic mt-0.5">Note: {snowmobileDetails.notes}</div>}
                          </td>
                        );
                      })()}
                      {(() => {
                        const auroraVillageDetails = getActivityDetails(tour, "aurora_village");
                        return (
                          <td className="px-1 py-1 text-[10px] text-gray-900 border-r border-gray-300 text-left min-w-28 whitespace-normal">
                            <div>{auroraVillageDetails.text}</div>
                            {auroraVillageDetails.notes && <div className="text-[9px] text-gray-600 italic mt-0.5">Note: {auroraVillageDetails.notes}</div>}
                          </td>
                        );
                      })()}
                      {(() => {
                        const auroraVillageActivityDetails = getActivityDetails(tour, "aurora_village_activity");
                        return (
                          <td className="px-1 py-1 text-[10px] text-gray-900 border-r border-gray-300 text-left min-w-28 whitespace-normal">
                            <div>{auroraVillageActivityDetails.text}</div>
                            {auroraVillageActivityDetails.notes && <div className="text-[9px] text-gray-600 italic mt-0.5">Note: {auroraVillageActivityDetails.notes}</div>}
                          </td>
                        );
                      })()}
                      <td className="px-1 py-1 text-[10px] text-gray-900 border-r border-gray-300 min-w-12 whitespace-nowrap">{paymentStatus(tour.payment, getTourPaidAmount(tour, savedInvoices))}</td>
                      <td className="px-1 py-1 text-[9px] font-mono tracking-tight text-gray-900 border-r border-gray-300 min-w-14 whitespace-nowrap" title={tour.reservation_number}>{tour.reservation_number}</td>
                      <td className="px-1 py-1 text-[10px] text-gray-900 border-r border-gray-300 min-w-14 whitespace-nowrap">{tour.remarks}</td>
                      <td className="px-1 py-1 text-[10px] border-r border-gray-300 min-w-20 whitespace-nowrap">{tour.is_cancelled ? <span className="rounded bg-red-200 px-1 font-bold text-red-800">CANCELLED</span> : "Active"}</td>
                      <td className="px-1 py-1 text-[10px] text-gray-900 flex items-center gap-1 min-w-28 whitespace-nowrap">
                        <button
                          onClick={() => navigate(`/arrival?tourId=${encodeURIComponent(tour.id)}&from=schedule`, {
                            state: {
                              scheduleView: {
                                selectedTourId: tour.id,
                                showTodayArrivals,
                                searchDateFrom,
                                searchDateTo,
                                searchInvoice,
                                searchName,
                              } satisfies ScheduleView,
                            },
                          })}
                          aria-label={`Open Welcome Sheet for ${tour.name}`}
                          title="Open Welcome Sheet"
                          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded text-emerald-700 hover:bg-emerald-50 hover:text-emerald-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                        >
                          <BookOpen size={16} />
                        </button>
                        <button
                          onClick={() => handleEditClick(tour)}
                          aria-label={`Edit ${tour.name}`}
                          title="Edit tour"
                          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded text-blue-700 hover:bg-blue-50 hover:text-blue-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                        >
                          <Edit2 size={16} />
                        </button>
                        {tour.is_cancelled && (
                          <button
                            onClick={() => handleRestoreTour(tour)}
                            disabled={isTourActionInProgress || sendingEmail}
                            aria-label="Restore canceled tour"
                            title="Restore canceled tour"
                            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded text-green-700 hover:bg-green-50 hover:text-green-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-500 disabled:opacity-50"
                          >
                            <RotateCcw size={16} />
                          </button>
                        )}
                        <button
                          onClick={() => handleDeleteClick(tour)}
                          disabled={isTourActionInProgress || sendingEmail}
                          aria-label={tour.is_cancelled ? "Permanently delete canceled tour" : "Cancel tour"}
                          title={tour.is_cancelled ? "Permanently delete canceled tour" : "Cancel tour"}
                          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded text-red-600 hover:bg-red-50 hover:text-red-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 disabled:opacity-50"
                        >
                          <Trash2 size={16} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Tour Edit Modal */}
      <TourModal
        isOpen={isModalOpen}
        tour={editingTour}
        initialWalkInInvoice={editingWalkInInvoice}
        associatedInvoiceNumbers={editingTour ? getTourInvoiceNumbers(editingTour, savedInvoices) : []}
        onClose={handleCloseModal}
        onSubmit={
          editingTour
            ? (data, invoice) => handleUpdateTour(editingTour.id, data, invoice)
            : handleAddTour
        }
      />

      {/* Delete Confirmation Modal */}
      <AlertDialog open={deleteConfirmOpen} onOpenChange={setDeleteConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-red-600">
              <AlertTriangle size={20} />
              Permanently Delete Canceled Tour?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-sm text-gray-600">
              This cannot be undone. The canceled tour and all of its saved information will be permanently removed from the database.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={cancelDelete}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDelete}
              disabled={isTourActionInProgress}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              Delete Permanently
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Print Dialog Modal */}
      <AlertDialog open={printDialogOpen} onOpenChange={setPrintDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-blue-600">
              <Printer size={20} />
              Print Tour Schedule
            </AlertDialogTitle>
            <AlertDialogDescription className="text-sm text-gray-600">
              Select the date range for the tours you want to print.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-4 py-4">
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">Tour From Date</label>
              <Input
                type="date"
                value={printDateFrom}
                onChange={(e) => setPrintDateFrom(e.target.value)}
                className="py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">Tour To Date</label>
              <Input
                type="date"
                value={printDateTo}
                onChange={(e) => setPrintDateTo(e.target.value)}
                className="py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={handleCancelPrint}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmPrint}
              className="bg-green-600 hover:bg-green-700 text-white"
            >
              Print
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={exportPreviewOpen} onOpenChange={setExportPreviewOpen}>
        <AlertDialogContent className="max-w-5xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-emerald-700">
              <FileSpreadsheet size={20} />
              Preview Excel Export
            </AlertDialogTitle>
            <AlertDialogDescription>
              {exportPreviewTours.length} tour{exportPreviewTours.length === 1 ? "" : "s"} from {searchDateFrom} to {searchDateTo}. Confirm to download the Excel workbook.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="max-h-[55vh] overflow-auto rounded border border-gray-200">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 bg-gray-100">
                <tr>
                  <th className="border-b px-3 py-2">Date</th>
                  <th className="border-b px-3 py-2">Invoice</th>
                  <th className="border-b px-3 py-2">First Name</th>
                  <th className="border-b px-3 py-2">Last Name</th>
                  <th className="border-b px-3 py-2">Email</th>
                  <th className="border-b px-3 py-2">Members</th>
                  <th className="border-b px-3 py-2">Pax</th>
                  <th className="border-b px-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {exportPreviewTours.map((tour) => (
                  <tr key={tour.id} className="border-b last:border-b-0">
                    <td className="px-3 py-2 whitespace-nowrap">{tour.start_date}</td>
                    <td className="px-3 py-2">{tour.invoice}</td>
                    <td className="px-3 py-2">{getLeaderNameParts(tour).firstName || "-"}</td>
                    <td className="px-3 py-2">{getLeaderNameParts(tour).lastName || "-"}</td>
                    <td className="px-3 py-2">{tour.email || "-"}</td>
                    <td className="px-3 py-2">{getTourMembers(tour).join(", ") || "-"}</td>
                    <td className="px-3 py-2">{tour.pax}</td>
                    <td className="px-3 py-2">{tour.is_cancelled ? "CANCELLED" : "Active"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmExportExcel} className="bg-emerald-700 hover:bg-emerald-800 text-white">
              Export Excel
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Email Recipients Dialog */}
      <EmailRecipientsDialog
        open={emailDialogOpen}
        onOpenChange={(open) => {
          setEmailDialogOpen(open);
          if (!open) {
            setPendingTourData(null);
            setPendingStatusChange(null);
          }
        }}
        onConfirm={handleConfirmEmailRecipients}
        tourName={
          pendingStatusChange
            ? `${pendingStatusChange.is_cancelled ? "Cancel" : "Restore"}: ${pendingStatusChange.tour.name || pendingStatusChange.tour.invoice}`
            : pendingTourData?.tourName
        }
        isLoading={sendingEmail}
      />

      <Dialog open={walkInInvoiceActionsOpen} onOpenChange={setWalkInInvoiceActionsOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Invoice {savedWalkInInvoice?.invoiceNumber}</DialogTitle>
            <DialogDescription>{savedWalkInInvoice?.customerName} · The invoice is saved and linked to this Schedule tour.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" variant="outline" onClick={() => void downloadWalkInInvoice()}><Download className="mr-2 h-4 w-4" />Download PDF</Button>
              <Button type="button" variant="outline" onClick={() => void printWalkInInvoice()}><Printer className="mr-2 h-4 w-4" />Print invoice</Button>
            </div>
            <label className="block text-sm font-medium">Email invoice to
              <Input type="email" value={walkInInvoiceRecipient} onChange={(event) => setWalkInInvoiceRecipient(event.target.value)} className="mt-1" placeholder="guest@example.com" />
            </label>
            <label className="block text-sm font-medium">Email message (optional)
              <textarea value={walkInInvoiceMessage} onChange={(event) => setWalkInInvoiceMessage(event.target.value)} rows={3} className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" placeholder="Add a message or leave blank for the default email." />
            </label>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setWalkInInvoiceActionsOpen(false)}>Done</Button>
            <Button type="button" variant="outline" onClick={editSavedWalkInInvoice}>Edit invoice</Button>
            <Button type="button" onClick={() => void emailWalkInInvoice()} disabled={sendingWalkInInvoice || !/^\S+@\S+\.\S+$/.test(walkInInvoiceRecipient.trim())}>{sendingWalkInInvoice ? "Sending…" : <><Mail className="mr-2 h-4 w-4" />Email invoice</>}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
