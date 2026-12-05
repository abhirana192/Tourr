import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { InlineSuggestionInput } from "@/components/InlineSuggestionInput";
import { Check, Plus, Search, Trash2, X } from "lucide-react";
import { PREDEFINED_ACCOMMODATIONS, PREDEFINED_AGENTS } from "@/lib/tourOptions";
import { getTourPackageDisplayName, getTourPackagePrice, TOUR_PACKAGES, TOUR_PACKAGE_ACCOMMODATIONS, TOUR_PACKAGE_OCCUPANCIES } from "@/lib/winterPackages";
import { getInvoiceActivityValue, getInvoiceSuggestedPrice, INVOICE_PRICE_CATALOG } from "@/lib/invoicePricing";
import { InvoicePaymentsEditor } from "@/components/InvoicePaymentsEditor";
import { calculateInvoiceBalanceDue, invoicePaymentTotal, type InvoicePayment } from "../../shared/invoicePayments";
import { normalizeGroupId } from "../../shared/api";
import { joinMemberName, splitMemberName } from "@/lib/flightGroups";
import { getMealVoucherPurchases, mealVoucherDnr } from "../../shared/mealVouchers";

interface Tour {
  id: string;
  start_date: string;
  invoice: string;
  language: string;
  name: string;
  email: string;
  pax: number;
  group_id: string;
  dnr: string;
  td: string;
  agent: string;
  arrival: string;
  departure: string;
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
  members?: string;
}

interface Activity {
  name: string;
  timings: string[];
  notes?: string;
}

interface HotelStay {
  date: string;
  hotel: string;
}

type WalkInInvoiceItem = {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  kind?: "package" | "included-activity" | "custom";
  activityKey?: string;
  adjustmentType?: "discount" | "tip";
};

type WalkInInvoice = {
  documentType: "invoice";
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
  customerFirstName: string;
  customerLastName: string;
  customerEmail: string;
  guestCount: number;
  winterPackageId?: string;
  winterPackageDurationId?: string;
  winterPackageAccommodation?: string;
  winterPackageOccupancyId?: string;
  winterPackageActivityChoice?: string;
  description: string;
  periodStart: string;
  periodEnd: string;
  items: WalkInInvoiceItem[];
  gst: number;
  tips: number;
  paymentCredit: number;
  payments: InvoicePayment[];
  remarks: string;
  terms: string;
  tourDetails: Record<string, unknown>;
};

const WALKIN_ACTIVITY_OPTIONS = Array.from(new Map([
  ...TOUR_PACKAGES.flatMap((tourPackage) => [...tourPackage.activities, ...(tourPackage.activityAlternatives || [])]),
  "Snowmobile", "Cameron Fall Hiking", "Ice Lake Tour", "Aurora Village",
  "B - Breakfast", "Y - Dinner", "MP - 2 Breakfast + 2 Dinner",
].map((activity) => [activity.trim().toLowerCase(), activity])).values());
const WALKIN_PRICED_OPTIONS = INVOICE_PRICE_CATALOG.map((entry) => ({ ...entry, value: getInvoiceActivityValue(entry) }));
const WALKIN_CUSTOM_ACTIVITY_VALUE = "__custom_activity__";
const WALKIN_ADJUSTMENT_OPTIONS = [
  { value: "__discount_activity__", label: "Discount" },
  { value: "__tip_activity__", label: "Tip" },
];
const walkInId = () => crypto.randomUUID();
const localDate = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};
const emptyWalkInInvoiceItem = (): WalkInInvoiceItem => ({ id: walkInId(), description: "", quantity: 1, unitPrice: 0, discount: 0 });
const walkInItemNet = (item: WalkInInvoiceItem) => {
  const amount = Math.max(0, Number(item.quantity) || 0) * (Number(item.unitPrice) || 0);
  if (item.adjustmentType === "discount") return -Math.abs(amount);
  if (item.adjustmentType === "tip") return Math.abs(amount);
  return amount - (Number(item.discount) || 0);
};
const walkInTax = (items: WalkInInvoiceItem[]) => Math.round(Math.max(0, items.reduce((sum, item) => item.adjustmentType || item.kind === "included-activity" ? sum : sum + Math.max(0, Number(item.quantity) || 0) * (Number(item.unitPrice) || 0) - (Number(item.discount) || 0), 0)) * 0.05 * 100) / 100;
const walkInTerms = "Booking Payment Policy:\nA full payment or a 50% deposit is required to confirm your booking in advance. If you choose to pay a 50% deposit, the balance is due on your arrival date.\n\nCancellations made within 14 days before the tour start date are non-refundable. Cancellations made 15–29 days before the tour start date receive a 50% refund of the tour package. Cancellations made 30 or more days before the tour start date are subject to a $35 charge per guest. Hotel cancellation policies may also apply where specified.\n\nVisa, MasterCard, American Express, direct deposit, e-transfer, and cash are accepted. Credit card payments may incur bank processing fees under the applicable bank policies. Bank information for remittance will be provided; payment must be arranged in advance.\n\nGratuity is not included. Tips are optional; the customary amount is approximately $15 per person per day.\n\nTerms & Conditions:\nAll prices are in Canadian dollars.\nMajor debit cards, credit cards, e-transfer, and cash are accepted.\nAurora tours include an experienced Chinese- and English-speaking tour guide.\nComplimentary aurora photography is available.\nAdditional 1.5-hour aurora viewing is $35 per person and must be booked in advance.\nRound-trip transportation between the hotel and viewing site is included.";

interface TourModalProps {
  isOpen: boolean;
  tour: Tour | null;
  initialWalkInInvoice?: Record<string, unknown> | null;
  associatedInvoiceNumbers?: string[];
  existingTours?: Array<Pick<Tour, "id" | "group_id">>;
  onClose: () => void;
  onSubmit: (tour: Omit<Tour, "id" | "invoice">, invoice?: WalkInInvoice) => void;
}

export default function TourModal({ isOpen, tour, initialWalkInInvoice = null, associatedInvoiceNumbers = [], existingTours = [], onClose, onSubmit }: TourModalProps) {
  const [formData, setFormData] = useState<Omit<Tour, "id" | "invoice">>({
    start_date: localDate(),
    language: "",
    name: "",
    email: "",
    pax: 1,
    group_id: "",
    dnr: "",
    td: "",
    agent: "",
    arrival: "",
    departure: "",
    accommodation: "",
    hotel_stays: "",
    gears: "",
    snowshoe: "",
    nlt: "",
    city_tour: "",
    hiking: "",
    fishing: "",
    dog_sledging: "",
    snowmobile_atv: "",
    aurora_village: "",
    aurora_village_activity: "",
    payment: "",
    reservation_number: "",
    remarks: "",
    leader: "",
    leader_first_name: "",
    leader_last_name: "",
    members: "",
  });

  const [hotelStays, setHotelStays] = useState<HotelStay[]>([]);
  const [arrivalDate, setArrivalDate] = useState<string>("");
  const [arrivalTime, setArrivalTime] = useState<string>("");
  const [arrivalFlight, setArrivalFlight] = useState<string>("");
  const [departureDate, setDepartureDate] = useState<string>("");
  const [departureTime, setDepartureTime] = useState<string>("");
  const [departureFlight, setDepartureFlight] = useState<string>("");
  const [activityNotes, setActivityNotes] = useState<{ [key: string]: string }>({});
  const [leaderFirstName, setLeaderFirstName] = useState("");
  const [leaderLastName, setLeaderLastName] = useState("");
  const [members, setMembers] = useState<string[]>([]);
  const [walkInStep, setWalkInStep] = useState<"package" | "details">("package");
  const [walkInPackageChoice, setWalkInPackageChoice] = useState("");
  const [walkInDurationId, setWalkInDurationId] = useState("");
  const [walkInOccupancyId, setWalkInOccupancyId] = useState<string>(TOUR_PACKAGE_OCCUPANCIES[0].id);
  const [walkInPackageAccommodation, setWalkInPackageAccommodation] = useState<string>(TOUR_PACKAGE_ACCOMMODATIONS[0]);
  const [walkInPackageActivityChoice, setWalkInPackageActivityChoice] = useState("");
  const [walkInCompanyName, setWalkInCompanyName] = useState("JiGuang Tour");
  const [walkInCompanyAddress, setWalkInCompanyAddress] = useState("Box 237, Yellowknife NT Canada X1A 2N2");
  const [walkInCompanyPhones, setWalkInCompanyPhones] = useState("+1 647 968 6196; 867-445-2838");
  const [walkInCompanyEmail, setWalkInCompanyEmail] = useState("booking@jiguang.ca");
  const [walkInGstNumber, setWalkInGstNumber] = useState("897056214");
  const [walkInInvoiceDate, setWalkInInvoiceDate] = useState(localDate());
  const [walkInYourRef, setWalkInYourRef] = useState("");
  const [walkInOrderRep, setWalkInOrderRep] = useState("");
  const [walkInOrderRef, setWalkInOrderRef] = useState("");
  const [walkInDescription, setWalkInDescription] = useState("");
  const [walkInPeriodStart, setWalkInPeriodStart] = useState("");
  const [walkInPeriodEnd, setWalkInPeriodEnd] = useState("");
  const [walkInRemarks, setWalkInRemarks] = useState("");
  const [walkInTermsText, setWalkInTermsText] = useState(walkInTerms);
  const [walkInItems, setWalkInItems] = useState<WalkInInvoiceItem[]>([emptyWalkInInvoiceItem()]);
  const [walkInPayments, setWalkInPayments] = useState<InvoicePayment[]>([]);
  const [activityPickerOpen, setActivityPickerOpen] = useState(false);
  const [activityPickerSearch, setActivityPickerSearch] = useState("");
  const [activityPickerCategory, setActivityPickerCategory] = useState<"activities" | "rentals" | "vouchers" | "adjustments" | "custom">("activities");
  const [activityPickerSelected, setActivityPickerSelected] = useState<string[]>([]);
  const [activityPickerCustomName, setActivityPickerCustomName] = useState("");
  const selectedWalkInPackage = TOUR_PACKAGES.find((tourPackage) => tourPackage.id === walkInPackageChoice);
  const normalizedGroupId = normalizeGroupId(formData.group_id);
  const conflictingGroup = normalizedGroupId
    ? existingTours.find((existingTour) => existingTour.id !== tour?.id && normalizeGroupId(existingTour.group_id || "") === normalizedGroupId)
    : undefined;
  const groupIdError = conflictingGroup
    ? `This matches existing Group ID “${conflictingGroup.group_id}” when punctuation is ignored.`
    : "";
  const walkInSubtotal = walkInItems.reduce((sum, item) => sum + walkInItemNet(item), 0);
  const walkInGst = walkInTax(walkInItems);
  const walkInTotal = walkInSubtotal + walkInGst;
  const walkInPaid = invoicePaymentTotal(walkInPayments);
  const walkInBalance = calculateInvoiceBalanceDue(walkInTotal, 0, walkInPayments);
  const walkInDnr = mealVoucherDnr(formData.dnr, getMealVoucherPurchases(walkInItems));
  const activityPickerOptions = activityPickerCategory === "activities"
    ? [
      ...WALKIN_PRICED_OPTIONS.filter((entry) => !/^(Winter Gear|Parka|Snow Pants|Mittens|Winter Boots|Tripod)/i.test(entry.description)).map((entry) => ({ value: entry.value, label: entry.description, detail: `${entry.duration} · $${entry.beforeGst.toFixed(2)}` })),
      ...WALKIN_ACTIVITY_OPTIONS.filter((activity) => !/^(B|Y|MP)\s*-\s/i.test(activity) && !WALKIN_PRICED_OPTIONS.some((entry) => entry.value.toLowerCase() === activity.toLowerCase() || entry.description.toLowerCase() === activity.toLowerCase())).map((activity) => ({ value: activity, label: activity, detail: "Manual amount" })),
    ]
    : activityPickerCategory === "rentals"
      ? WALKIN_PRICED_OPTIONS.filter((entry) => /^(Winter Gear|Parka|Snow Pants|Mittens|Winter Boots|Tripod)/i.test(entry.description)).map((entry) => ({ value: entry.value, label: entry.description, detail: `${entry.duration} · $${entry.beforeGst.toFixed(2)}` }))
      : activityPickerCategory === "vouchers"
        ? WALKIN_ACTIVITY_OPTIONS.filter((activity) => /^(B|Y|MP)\s*-\s/i.test(activity)).map((activity) => ({ value: activity, label: activity, detail: "Manual amount" }))
        : activityPickerCategory === "adjustments"
          ? WALKIN_ADJUSTMENT_OPTIONS.map((entry) => ({ value: entry.value, label: entry.label, detail: "Amount adjusted after GST" })).filter((entry) => entry.label.toLowerCase().includes(activityPickerSearch.trim().toLowerCase()))
          : [{ value: WALKIN_CUSTOM_ACTIVITY_VALUE, label: "Custom activity", detail: "Enter your own activity name and amount" }];
  const filteredActivityPickerOptions = activityPickerOptions.filter((entry) => `${entry.label} ${entry.detail}`.toLowerCase().includes(activityPickerSearch.trim().toLowerCase()));

  const activityNameToKey: { [key: string]: string } = {
    "Aurora Viewing": "nlt",
    "City Tour": "city_tour",
    "Cameron Fall Hiking": "hiking",
    "Ice Fishing": "fishing",
    "Dog Sledging": "dog_sledging",
    "Snowmobile": "snowmobile_atv",
    "Ice Lake Tour": "aurora_village",
    "Aurora Village": "aurora_village_activity",
  };

  const getDayLabel = (dayIndex: number): string => {
    if (dayIndex === 0) return "Arrival";
    if (dayIndex === 1) return "Day 1";
    if (dayIndex === 2) return "Day 2";
    if (dayIndex === 3) return "Day 3";
    return `Day ${dayIndex}`;
  };

  const getActivityDetailsForModal = (activityKey: string): { details: string; notes: string } => {
    if (!tour?.activity_schedule) {
      return { details: "", notes: "" };
    }

    try {
      const schedule = JSON.parse(tour.activity_schedule);
      const activityName = Object.keys(activityNameToKey).find(
        (name) => activityNameToKey[name] === activityKey
      );

      if (!activityName) return { details: "", notes: "" };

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
            if (activity.timings && activity.timings.length > 0) {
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

      return {
        details: dayDetails.length > 0 ? dayDetails.join(", ") : "",
        notes: allNotes.length > 0 ? allNotes.join(" | ") : "",
      };
    } catch (error) {
      return { details: "", notes: "" };
    }
  };

  const parseArrivalDeparture = (str: string) => {
    if (!str) return { date: "", time: "", flight: "" };
    const parts = str.split(" | ");
    return {
      date: parts[0] || "",
      time: parts[1] || "",
      flight: parts[2] || "",
    };
  };

  const combineArrivalDeparture = (date: string, time: string, flight: string) => {
    const parts = [date, time, flight].filter(p => p.trim());
    return parts.length > 0 ? parts.join(" | ") : "";
  };

  const getOvernightDates = (arrival: string, departure: string) => {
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

  const parseHotelStays = (value: string): HotelStay[] => {
    try {
      const parsed = JSON.parse(value || "[]");
      return Array.isArray(parsed)
        ? parsed.filter((stay): stay is HotelStay => Boolean(stay && typeof stay.date === "string" && typeof stay.hotel === "string"))
        : [];
    } catch {
      return [];
    }
  };

  useEffect(() => {
    if (tour) {
      const { id, invoice, ...rest } = tour;
      setFormData({ ...rest, email: rest.email || "", hotel_stays: rest.hotel_stays || "" });
      setHotelStays(parseHotelStays(rest.hotel_stays || ""));
      const leaderNameParts = (rest.leader || "").trim().split(/\s+/);
      setLeaderFirstName(rest.leader_first_name || leaderNameParts[0] || "");
      setLeaderLastName(rest.leader_last_name || leaderNameParts.slice(1).join(" "));
      const arrivalParsed = parseArrivalDeparture(rest.arrival);
      setArrivalDate(arrivalParsed.date);
      setArrivalTime(arrivalParsed.time);
      setArrivalFlight(arrivalParsed.flight);

      const departureParsed = parseArrivalDeparture(rest.departure);
      setDepartureDate(departureParsed.date);
      setDepartureTime(departureParsed.time);
      setDepartureFlight(departureParsed.flight);

      // Parse members from JSON
      const membersList = rest.members ? JSON.parse(rest.members) : [];
      setMembers(membersList);

      // Initialize activity notes from tour
      const notes: { [key: string]: string } = {};
      Object.keys(activityNameToKey).forEach((activityName) => {
        const key = activityNameToKey[activityName];
        const activityDetail = getActivityDetailsForModal(key);
        notes[key] = activityDetail.notes;
      });
      setActivityNotes(notes);
      if (initialWalkInInvoice) {
        const invoice = initialWalkInInvoice as Partial<WalkInInvoice> & { id?: string; tourId?: string };
        setWalkInStep("details");
        setWalkInPackageChoice(invoice.winterPackageId || "none");
        setWalkInDurationId(invoice.winterPackageDurationId || "");
        setWalkInOccupancyId(invoice.winterPackageOccupancyId || TOUR_PACKAGE_OCCUPANCIES[0].id);
        setWalkInPackageAccommodation(invoice.winterPackageAccommodation || TOUR_PACKAGE_ACCOMMODATIONS[0]);
        setWalkInPackageActivityChoice(invoice.winterPackageActivityChoice || "");
        setWalkInCompanyName(invoice.companyName || "JiGuang Tour");
        setWalkInCompanyAddress(invoice.companyAddress || "");
        setWalkInCompanyPhones(invoice.companyPhones || "");
        setWalkInCompanyEmail(invoice.companyEmail || "");
        setWalkInGstNumber(invoice.gstNumber || "");
        setWalkInInvoiceDate(invoice.invoiceDate || localDate());
        setWalkInYourRef(invoice.yourRef || "");
        setWalkInOrderRep(invoice.orderRep || "");
        setWalkInOrderRef(invoice.orderRef || "");
        setWalkInDescription(invoice.description || "");
        setWalkInPeriodStart(invoice.periodStart || rest.start_date || "");
        setWalkInPeriodEnd(invoice.periodEnd || "");
        setWalkInRemarks(invoice.remarks || "");
        setWalkInTermsText(invoice.terms || walkInTerms);
        setWalkInItems(Array.isArray(invoice.items) && invoice.items.length ? invoice.items.map((item) => ({ ...item, id: item.id || walkInId(), quantity: Number(item.quantity) || 0, unitPrice: Number(item.unitPrice) || 0, discount: Number(item.discount) || 0 })) : [emptyWalkInInvoiceItem()]);
        setWalkInPayments(Array.isArray(invoice.payments) ? invoice.payments : []);
      }
    } else {
      setWalkInStep("package");
      setWalkInPackageChoice("");
      setWalkInDurationId("");
      setWalkInOccupancyId(TOUR_PACKAGE_OCCUPANCIES[0].id);
      setWalkInPackageAccommodation(TOUR_PACKAGE_ACCOMMODATIONS[0]);
      setWalkInPackageActivityChoice("");
      setWalkInCompanyName("JiGuang Tour");
      setWalkInCompanyAddress("Box 237, Yellowknife NT Canada X1A 2N2");
      setWalkInCompanyPhones("+1 647 968 6196; 867-445-2838");
      setWalkInCompanyEmail("booking@jiguang.ca");
      setWalkInGstNumber("897056214");
      setWalkInInvoiceDate(localDate());
      setWalkInYourRef("");
      setWalkInOrderRep("");
      setWalkInOrderRef("");
      setWalkInDescription("");
      setWalkInPeriodStart("");
      setWalkInPeriodEnd("");
      setWalkInRemarks("");
      setWalkInTermsText(walkInTerms);
      setWalkInItems([emptyWalkInInvoiceItem()]);
      setWalkInPayments([]);
      setFormData({
        start_date: localDate(),
        language: "",
    name: "",
    email: "",
    pax: 1,
        group_id: "",
        dnr: "",
        td: "",
        agent: "",
        arrival: "",
        departure: "",
        accommodation: "",
    hotel_stays: "",
    gears: "",
        snowshoe: "",
        nlt: "",
        city_tour: "",
        hiking: "",
        fishing: "",
        dog_sledging: "",
        snowmobile_atv: "",
        aurora_village: "",
        aurora_village_activity: "",
        payment: "",
        reservation_number: "",
        remarks: "",
        leader: "",
        leader_first_name: "",
        leader_last_name: "",
        members: "",
      });
      setLeaderFirstName("");
      setLeaderLastName("");
      setMembers([]);
      setHotelStays([]);
      setArrivalDate("");
      setArrivalTime("");
      setArrivalFlight("");
      setDepartureDate("");
      setDepartureTime("");
      setDepartureFlight("");
    }
  }, [tour, initialWalkInInvoice, isOpen]);

  useEffect(() => {
    setHotelStays((current) => {
      const existingStays = new Map(current.map((stay) => [stay.date, stay.hotel]));
      return getOvernightDates(arrivalDate, departureDate).map((date) => ({
        date,
        hotel: existingStays.get(date) || formData.accommodation || "",
      }));
    });
  }, [arrivalDate, departureDate, formData.accommodation]);

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    const parsedValue = name === "pax" ? parseInt(value) || 0 : value;
    setFormData((prev) => ({ ...prev, [name]: parsedValue }));
    if (name === "start_date") {
      setWalkInPeriodStart(value);
      if (selectedWalkInPackage && walkInDurationId) setWalkInPeriodEnd(packageEndDate(value, walkInDurationId));
    }
    if (name === "pax") {
      setWalkInItems((items) => items.map((item) => item.kind === "package" ? { ...item, quantity: Math.max(1, Number(parsedValue) || 1) } : item));
    }
  };

  const selectWalkInPackage = (packageId: string) => {
    setWalkInPackageChoice(packageId);
    const packageDetails = TOUR_PACKAGES.find((entry) => entry.id === packageId);
    setWalkInDurationId(packageDetails?.durations[0]?.id || "");
    setWalkInPackageActivityChoice(packageDetails?.activityAlternatives?.[0] || "");
  };

  const continueWalkIn = () => {
    if (!walkInPackageChoice) return;
    const packageDetails = selectedWalkInPackage;
    const duration = packageDetails?.durations.find((entry) => entry.id === walkInDurationId);
    if (packageDetails && duration) {
      const selectedActivity = walkInPackageActivityChoice;
      const description = [
        `${packageDetails.season} Package #${packageDetails.id} · ${getTourPackageDisplayName(packageDetails, selectedActivity)}`,
        duration.label,
        walkInPackageAccommodation,
        TOUR_PACKAGE_OCCUPANCIES.find((entry) => entry.id === walkInOccupancyId)?.label,
      ].filter(Boolean).join(" · ");
      setWalkInItems((current) => [
        ...current.filter((item) => item.kind !== "package" && item.description.trim()),
        {
          id: walkInId(), description,
          quantity: Math.max(1, Number(formData.pax) || 1),
          unitPrice: getTourPackagePrice(packageDetails.id, duration.id, walkInOccupancyId, walkInPackageAccommodation),
          discount: 0, kind: "package",
        },
      ]);
      setWalkInDescription(`${packageDetails.season} Package #${packageDetails.id} · ${getTourPackageDisplayName(packageDetails, selectedActivity)} · ${duration.label}\nIncluded activities: ${[...packageDetails.activities, ...(selectedActivity ? [selectedActivity] : [])].join(", ")}`);
      if (formData.start_date) setWalkInPeriodEnd(packageEndDate(formData.start_date, duration.id));
    } else {
      setWalkInItems((current) => {
        const items = current.filter((item) => item.kind !== "package");
        return items.length ? items : [emptyWalkInInvoiceItem()];
      });
      setWalkInDescription((current) => current.startsWith("Autumn Package #") || current.startsWith("Winter Package #") ? "" : current);
      setWalkInPeriodEnd(departureDate);
    }
    setWalkInPeriodStart(formData.start_date);
    setWalkInStep("details");
  };

  const addWalkInActivities = () => {
    const newItems = activityPickerSelected.map((activityKey): WalkInInvoiceItem => {
      const adjustment = WALKIN_ADJUSTMENT_OPTIONS.find((entry) => entry.value === activityKey);
      const pricedOption = WALKIN_PRICED_OPTIONS.find((entry) => entry.value === activityKey);
      const isCustom = activityKey === WALKIN_CUSTOM_ACTIVITY_VALUE;
      return {
        id: walkInId(),
        description: adjustment?.label || (isCustom ? activityPickerCustomName.trim() : activityKey),
        quantity: adjustment ? 1 : Math.max(1, Number(formData.pax) || 1),
        unitPrice: pricedOption?.beforeGst || 0,
        discount: 0,
        kind: "custom",
        activityKey: isCustom ? "custom" : activityKey,
        ...(adjustment ? { adjustmentType: adjustment.label.toLowerCase() as "discount" | "tip" } : {}),
      };
    });
    setWalkInItems((current) => {
      const firstBlankIndex = current.findIndex((item) => !item.description.trim());
      if (firstBlankIndex < 0) return [...current, ...newItems];
      return current.map((item, index) => index === firstBlankIndex ? newItems[0] : item).concat(newItems.slice(1));
    });
    setActivityPickerOpen(false);
    setActivityPickerSelected([]);
    setActivityPickerCustomName("");
  };

  const packageEndDate = (startDate: string, durationId: string) => {
    const days = Number(durationId.match(/^(\d+)D/)?.[1]);
    if (!startDate || !days) return "";
    const date = new Date(`${startDate}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + days - 1);
    return date.toISOString().slice(0, 10);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const fullLeaderName = [leaderFirstName.trim(), leaderLastName.trim()]
      .filter(Boolean)
      .join(" ");

    if (!leaderFirstName.trim() || !leaderLastName.trim()) {
      alert("Leader first and last name are required");
      return;
    }
    if (groupIdError) {
      alert(groupIdError);
      return;
    }

    const combinedArrival = combineArrivalDeparture(arrivalDate, arrivalTime, arrivalFlight);
    const combinedDeparture = combineArrivalDeparture(departureDate, departureTime, departureFlight);

    let updatedSchedule: string | null = null;

    // Update schedule with notes if tour has an existing schedule
    if (tour?.activity_schedule) {
      try {
        const schedule = JSON.parse(tour.activity_schedule);

        // Update notes in the schedule for all activities
        for (const dayIndex in schedule) {
          const dayData = schedule[dayIndex];
          if (dayData) {
            const activityArrays = [
              dayData.plannedActivities || [],
              dayData.arrivalActivities || [],
              dayData.hotelActivities || [],
            ];

            for (const activities of activityArrays) {
              for (const activity of activities) {
                // Find the key for this activity by matching its name
                const activityKey = Object.entries(activityNameToKey).find(
                  ([actName]) => activity.name === actName
                )?.[1];

                if (activityKey) {
                  const noteValue = activityNotes[activityKey];
                  if (noteValue && noteValue.trim()) {
                    activity.notes = noteValue;
                  } else if (activity.notes) {
                    delete activity.notes;
                  }
                }
              }
            }
          }
        }

        updatedSchedule = JSON.stringify(schedule);
      } catch (error) {
        console.error("Error updating schedule with notes:", error);
      }
    }

    // Filter members to only include non-empty values and limit to (PAX - 1) count
    const filteredMembers = members.slice(0, formData.pax - 1).filter((m) => m.trim());

    const updatedTourData = {
      ...formData,
      ...(tour ? {} : { payment: walkInBalance.toFixed(2), start_date: walkInPeriodStart || formData.start_date }),
      dnr: !tour || initialWalkInInvoice ? walkInDnr : formData.dnr,
      name: fullLeaderName,
      leader: fullLeaderName,
      leader_first_name: leaderFirstName.trim(),
      leader_last_name: leaderLastName.trim(),
      arrival: combinedArrival,
      departure: combinedDeparture,
      accommodation: hotelStays.find((stay) => stay.hotel.trim())?.hotel || formData.accommodation,
      hotel_stays: JSON.stringify(hotelStays),
      members: filteredMembers.length > 0 ? JSON.stringify(filteredMembers) : "",
      ...(updatedSchedule && { activity_schedule: updatedSchedule }),
    };

    if (!tour || initialWalkInInvoice) {
      const invoiceItems = walkInItems.filter((item) => item.description.trim());
      if (!invoiceItems.length) {
        alert("Add at least one activity or package item before creating the invoice");
        return;
      }
      const walkInInvoice: WalkInInvoice = {
        documentType: "invoice",
        companyName: walkInCompanyName,
        companyAddress: walkInCompanyAddress,
        companyPhones: walkInCompanyPhones,
        companyEmail: walkInCompanyEmail,
        gstNumber: walkInGstNumber,
        invoiceDate: walkInInvoiceDate,
        invoiceNumber: initialWalkInInvoice?.invoiceNumber ? String(initialWalkInInvoice.invoiceNumber) : "",
        ...(initialWalkInInvoice?.id ? { id: String(initialWalkInInvoice.id), tourId: String(initialWalkInInvoice.tourId || tour?.id || "") } : {}),
        yourRef: walkInYourRef,
        orderRep: walkInOrderRep,
        orderRef: walkInOrderRef,
        customerName: fullLeaderName,
        customerFirstName: leaderFirstName.trim(),
        customerLastName: leaderLastName.trim(),
        customerEmail: formData.email.trim(),
        guestCount: Math.max(1, Number(formData.pax) || 1),
        ...(selectedWalkInPackage ? {
          winterPackageId: selectedWalkInPackage.id,
          winterPackageDurationId: walkInDurationId,
          winterPackageAccommodation: walkInPackageAccommodation,
          winterPackageOccupancyId: walkInOccupancyId,
          winterPackageActivityChoice: walkInPackageActivityChoice,
        } : {}),
        description: walkInDescription,
        periodStart: walkInPeriodStart || formData.start_date,
        periodEnd: walkInPeriodEnd || departureDate,
        items: invoiceItems,
        gst: walkInGst,
        tips: 0,
        paymentCredit: 0,
        payments: walkInPayments,
        remarks: walkInRemarks,
        terms: walkInTermsText,
        tourDetails: {
          language: formData.language,
          groupId: formData.group_id,
          dnr: walkInDnr,
          agent: formData.agent,
          arrivalDate,
          arrivalTime,
          arrivalFlight,
          departureDate,
          departureTime,
          departureFlight,
          accommodation: formData.accommodation,
          hotelStays,
          gears: formData.gears,
          snowshoe: formData.snowshoe,
          members: filteredMembers,
          remarks: walkInRemarks,
        },
      };
      onSubmit({ ...updatedTourData, start_date: walkInInvoice.periodStart }, walkInInvoice);
      return;
    }
    onSubmit(updatedTourData);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-2 backdrop-blur-sm sm:p-5">
      <div role="dialog" aria-modal="true" aria-labelledby="tour-modal-title" className="flex h-[calc(100dvh-1rem)] max-h-[850px] min-h-0 w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-white/70 bg-white shadow-2xl shadow-slate-950/25 sm:h-[92vh]">
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-white px-5 py-4 sm:px-7">
          <div className="min-w-0">
            <h2 id="tour-modal-title" className="text-xl font-bold tracking-tight text-slate-950 sm:text-2xl">
              {initialWalkInInvoice ? "Edit Walk-in Tour & Invoice" : tour ? "Edit Tour" : "Add Walk-in Tour & Invoice"}
            </h2>
            <p className="mt-1 text-sm text-slate-500">{initialWalkInInvoice ? "Update guest details, invoice items, and payments." : tour ? "Update guest and schedule information." : "Create a walk-in booking with its invoice and payment details."}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close dialog" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2">
            <X size={21} />
          </button>
        </div>
        {(!tour || initialWalkInInvoice) && <div role="group" aria-label="Walk-in booking progress" className="shrink-0 border-b border-slate-200 bg-slate-50/90 px-5 py-3 sm:px-7">
          <div className="mx-auto flex max-w-xl items-center">
            {([ ["package", "Package"], ["details", "Guest & invoice"] ] as const).map(([step, label], index) => {
              const complete = initialWalkInInvoice ? step === "package" : walkInStep === "details" && step === "package";
              const active = !complete && (initialWalkInInvoice ? step === "details" : walkInStep === step);
              return <div key={step} aria-current={active ? "step" : undefined} className={`flex min-w-0 flex-1 items-center gap-2 text-xs font-semibold sm:text-sm ${active ? "text-blue-700" : complete ? "text-emerald-700" : "text-slate-400"}`}>
                <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs ${active ? "border-blue-600 bg-blue-600 text-white" : complete ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-300 bg-white"}`}>{complete ? <Check size={14} /> : index + 1}</span>
                <span className="truncate">{label}</span>
                {index === 0 && <span className={`mx-2 h-px min-w-6 flex-1 sm:mx-4 ${complete ? "bg-emerald-400" : "bg-slate-200"}`} />}
              </div>;
            })}
          </div>
        </div>}

        {/* Form */}
        {!tour && !initialWalkInInvoice && walkInStep === "package" ? <>
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5 sm:p-7">
          <div>
            <h3 className="text-lg font-bold text-slate-900">Choose a package</h3>
            <p className="mt-1 text-sm text-slate-600">Select a package or No package to continue to guest and invoice details.</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <button type="button" onClick={() => selectWalkInPackage("none")} className={`min-h-28 rounded-xl border p-4 text-left shadow-sm transition-all ${walkInPackageChoice === "none" ? "border-blue-600 bg-blue-50 ring-2 ring-blue-200 shadow-blue-100" : "border-slate-200 bg-white hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md"}`}>
              <span className="block text-sm font-bold text-slate-900">No package</span>
              <span className="mt-1 block text-xs text-slate-600">Start with a blank invoice and add activities manually.</span>
            </button>
            {TOUR_PACKAGES.map((tourPackage) => <button key={`${tourPackage.season}-${tourPackage.id}`} type="button" onClick={() => selectWalkInPackage(tourPackage.id)} className={`min-h-28 rounded-xl border p-4 text-left shadow-sm transition-all ${walkInPackageChoice === tourPackage.id ? "border-blue-600 bg-blue-50 ring-2 ring-blue-200 shadow-blue-100" : "border-slate-200 bg-white hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md"}`}>
              <span className="block text-xs font-semibold uppercase tracking-wide text-slate-500">{tourPackage.season} package #{tourPackage.id}</span>
              <span className="mt-1 block text-sm font-bold text-slate-900">{tourPackage.name}</span>
              <span className="mt-1 block text-xs text-slate-600">{tourPackage.durations.map((duration) => duration.label).join(" · ")}</span>
            </button>)}
          </div>
          {selectedWalkInPackage && <section className="grid gap-3 rounded-xl border border-blue-200 bg-blue-50/60 p-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-xs font-semibold text-slate-700">Duration<select value={walkInDurationId} onChange={(event) => setWalkInDurationId(event.target.value)} className="mt-1 h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm font-normal">{selectedWalkInPackage.durations.map((duration) => <option key={duration.id} value={duration.id}>{duration.label}</option>)}</select></label>
            <label className="text-xs font-semibold text-slate-700">Room occupancy<select value={walkInOccupancyId} onChange={(event) => setWalkInOccupancyId(event.target.value)} className="mt-1 h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm font-normal">{TOUR_PACKAGE_OCCUPANCIES.map((occupancy) => <option key={occupancy.id} value={occupancy.id}>{occupancy.id} · {occupancy.label}</option>)}</select></label>
            <label className="text-xs font-semibold text-slate-700">Accommodation<select value={walkInPackageAccommodation} onChange={(event) => setWalkInPackageAccommodation(event.target.value)} className="mt-1 h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm font-normal">{TOUR_PACKAGE_ACCOMMODATIONS.map((hotel) => <option key={hotel} value={hotel}>{hotel}</option>)}</select></label>
            {selectedWalkInPackage.activityAlternatives && <label className="text-xs font-semibold text-slate-700">Included activity<select value={walkInPackageActivityChoice} onChange={(event) => setWalkInPackageActivityChoice(event.target.value)} className="mt-1 h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm font-normal">{selectedWalkInPackage.activityAlternatives.map((activity) => <option key={activity} value={activity}>{activity}</option>)}</select></label>}
            <p className="text-sm font-semibold text-slate-800 sm:col-span-2 lg:col-span-4">{new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" }).format(getTourPackagePrice(selectedWalkInPackage.id, walkInDurationId, walkInOccupancyId, walkInPackageAccommodation))} per guest</p>
          </section>}
          </div>
          <div className="flex shrink-0 justify-end gap-3 border-t border-slate-200 bg-white px-5 py-4 sm:px-7">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="button" onClick={continueWalkIn} disabled={!walkInPackageChoice}>Continue to guest details</Button>
          </div>
        </> : <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-5 sm:px-7 sm:py-7">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="md:col-span-2 rounded-xl border border-slate-200 border-l-4 border-l-blue-600 bg-slate-50 px-4 py-3">
              <h3 className="text-sm font-bold text-slate-900">Booking</h3>
              <p className="mt-0.5 text-xs text-slate-500">Schedule date, invoice, and balance.</p>
            </div>
            {/* DATE */}
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">
                Date
              </label>
              <Input
                type="date"
                name="start_date"
                value={formData.start_date}
                onChange={handleChange}
                className="border border-gray-300 rounded px-3 py-2 w-full"
                required
              />
            </div>

            <div>
              <p className="block text-sm font-semibold text-gray-700 mb-1">Invoice</p>
              <div className="min-h-10 rounded border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700">
                {associatedInvoiceNumbers.length > 0 ? associatedInvoiceNumbers.join(", ") : tour ? "Not assigned yet" : "Automatically assigned when saved"}
              </div>
              <p className="mt-1 text-xs text-gray-500">{initialWalkInInvoice ? "This saved walk-in invoice can be edited from Schedule." : tour ? "Assign or change other invoices on the Invoices page." : "This walk-in will receive a JGT invoice number."}</p>
            </div>

            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">Payment / Balance Due</label>
              <Input
                type="text"
                name="payment"
                value={initialWalkInInvoice || !tour ? walkInBalance.toFixed(2) : formData.payment}
                onChange={handleChange}
                readOnly={!tour || Boolean(initialWalkInInvoice)}
                placeholder="Amount still due"
                className="border border-gray-300 rounded px-3 py-2 w-full read-only:bg-gray-100"
              />
              <p className="mt-1 text-xs text-gray-500">{tour && !initialWalkInInvoice ? "Invoice saves update this amount automatically. You can also edit it here." : "Calculated from the invoice total and recorded payments."}</p>
            </div>

            <div className="md:col-span-2 rounded-xl border border-slate-200 border-l-4 border-l-blue-600 bg-slate-50 px-4 py-3">
              <h3 className="text-sm font-bold text-slate-900">Guest &amp; group</h3>
              <p className="mt-0.5 text-xs text-slate-500">{!tour || initialWalkInInvoice ? "Guest names, contact, and group information." : "Guest names, contact, group, and agent details."}</p>
            </div>
            {/* LANGUAGE */}
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">
                Language
              </label>
              <Input
                type="text"
                name="language"
                value={formData.language}
                onChange={handleChange}
                className="border border-gray-300 rounded px-3 py-2 w-full"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">
                Leader First Name <span className="text-red-500">*</span>
              </label>
              <Input
                type="text"
                value={leaderFirstName}
                onChange={(e) => setLeaderFirstName(e.target.value)}
                placeholder="Enter leader first name"
                className="border border-gray-300 rounded px-3 py-2 w-full"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">
                Leader Last Name <span className="text-red-500">*</span>
              </label>
              <Input
                type="text"
                value={leaderLastName}
                onChange={(e) => setLeaderLastName(e.target.value)}
                placeholder="Enter leader last name"
                className="border border-gray-300 rounded px-3 py-2 w-full"
                required
              />
            </div>

            {/* EMAIL */}
            <div className="md:col-span-2">
              <label className="block text-sm font-semibold text-gray-700 mb-1">Guest Email</label>
              <Input
                type="email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                placeholder="guest@example.com"
                className="border border-gray-300 rounded px-3 py-2 w-full"
              />
            </div>

            {/* PAX */}
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">
                Pax (Number of People)
              </label>
              <Input
                type="number"
                name="pax"
                value={formData.pax}
                onChange={handleChange}
                className="border border-gray-300 rounded px-3 py-2 w-full"
                min="1"
                required
              />
            </div>

            {/* MEMBERS */}
            {formData.pax > 1 && (
              <div className="md:col-span-2">
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Member Names (Optional) · Leader is Member #1 · {formData.pax - 1} additional member{formData.pax - 1 !== 1 ? "s" : ""}
                </label>
                <div className="space-y-2">
                  {Array.from({ length: formData.pax - 1 }).map((_, idx) => {
                    const member = splitMemberName(members[idx] || "");
                    const updateMember = (part: "firstName" | "lastName", value: string) => {
                      const updatedMember = { ...member, [part]: value };
                      const newMembers = [...members];
                      newMembers[idx] = joinMemberName(updatedMember.firstName, updatedMember.lastName);
                      setMembers(newMembers);
                    };
                    return <div key={idx} className="rounded-lg border border-gray-200 bg-gray-50 p-3">
                      <p className="mb-2 text-xs font-bold uppercase tracking-wide text-gray-700">Member #{idx + 2}</p>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <Input
                          type="text"
                          aria-label={`Member ${idx + 2} first name`}
                          placeholder="First name"
                          value={member.firstName}
                          onChange={(event) => updateMember("firstName", event.target.value)}
                          className="border border-gray-300 rounded px-3 py-2 w-full text-sm"
                        />
                        <Input
                          type="text"
                          aria-label={`Member ${idx + 2} last name`}
                          placeholder="Last name"
                          value={member.lastName}
                          onChange={(event) => updateMember("lastName", event.target.value)}
                          className="border border-gray-300 rounded px-3 py-2 w-full text-sm"
                        />
                      </div>
                    </div>;
                  })}
                </div>
              </div>
            )}

            {/* GROUP ID */}
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">
                Group ID
              </label>
              <Input
                type="text"
                name="group_id"
                value={formData.group_id}
                onChange={handleChange}
                aria-invalid={Boolean(groupIdError)}
                aria-describedby={groupIdError ? "schedule-group-id-error" : undefined}
                className="border border-gray-300 rounded px-3 py-2 w-full"
              />
              {groupIdError && <p id="schedule-group-id-error" className="mt-1 text-xs font-medium text-red-700">{groupIdError}</p>}
            </div>

            {/* DNR */}
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">
                DNR
              </label>
              <Input
                type="text"
                name="dnr"
                value={!tour || initialWalkInInvoice ? walkInDnr : formData.dnr}
                onChange={handleChange}
                readOnly={!tour || Boolean(initialWalkInInvoice)}
                className="border border-gray-300 rounded px-3 py-2 w-full read-only:bg-slate-100 read-only:text-slate-600"
              />
              {(!tour || initialWalkInInvoice) && <p className="mt-1 text-xs text-slate-500">Automatically based on meal vouchers added to the invoice.</p>}
            </div>

            {tour && !initialWalkInInvoice && <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">
                Agent
              </label>
              <InlineSuggestionInput
                label="Agent"
                value={formData.agent}
                onChange={(agent) => setFormData((current) => ({ ...current, agent }))}
                suggestions={PREDEFINED_AGENTS.map((agent) => ({ value: agent.code, label: `${agent.code} - ${agent.name}` }))}
                placeholder="Select or enter agent"
                required
                className="mt-2"
              />
            </div>}

            <div className="md:col-span-2 rounded-xl border border-slate-200 border-l-4 border-l-blue-600 bg-slate-50 px-4 py-3">
              <h3 className="text-sm font-bold text-slate-900">Flights</h3>
              <p className="mt-0.5 text-xs text-slate-500">Arrival and departure flight details.</p>
            </div>
            {/* ARRIVAL */}
            <div className="md:col-span-2">
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                Arrival (Date | Time | Flight Number)
              </label>
              <div className="grid grid-cols-3 gap-2">
                <Input
                  type="date"
                  value={arrivalDate}
                  onChange={(e) => setArrivalDate(e.target.value)}
                  placeholder="Date"
                  className="border border-gray-300 rounded px-3 py-2 w-full text-sm"
                />
                <Input
                  type="time"
                  value={arrivalTime}
                  onChange={(e) => setArrivalTime(e.target.value)}
                  placeholder="Time"
                  className="border border-gray-300 rounded px-3 py-2 w-full text-sm"
                />
                <Input
                  type="text"
                  value={arrivalFlight}
                  onChange={(e) => setArrivalFlight(e.target.value)}
                  placeholder="Flight #"
                  className="border border-gray-300 rounded px-3 py-2 w-full text-sm"
                />
              </div>
            </div>

            {/* DEPARTURE */}
            <div className="md:col-span-2">
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                Departure (Date | Time | Flight Number)
              </label>
              <div className="grid grid-cols-3 gap-2">
                <Input
                  type="date"
                  value={departureDate}
                  onChange={(e) => setDepartureDate(e.target.value)}
                  placeholder="Date"
                  className="border border-gray-300 rounded px-3 py-2 w-full text-sm"
                />
                <Input
                  type="time"
                  value={departureTime}
                  onChange={(e) => setDepartureTime(e.target.value)}
                  placeholder="Time"
                  className="border border-gray-300 rounded px-3 py-2 w-full text-sm"
                />
                <Input
                  type="text"
                  value={departureFlight}
                  onChange={(e) => setDepartureFlight(e.target.value)}
                  placeholder="Flight #"
                  className="border border-gray-300 rounded px-3 py-2 w-full text-sm"
                />
              </div>
            </div>

            <div className="md:col-span-2 rounded-xl border border-slate-200 border-l-4 border-l-blue-600 bg-slate-50 px-4 py-3">
              <h3 className="text-sm font-bold text-slate-900">Accommodation</h3>
              <p className="mt-0.5 text-xs text-slate-500">Set a default hotel and customize each night.</p>
            </div>
            {/* ACCOMMODATION */}
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">
                Default Hotel (fills empty nights)
              </label>
              <InlineSuggestionInput
                label="Default hotel"
                value={formData.accommodation}
                onChange={(accommodation) => setFormData((current) => ({ ...current, accommodation }))}
                suggestions={[...PREDEFINED_ACCOMMODATIONS.map((hotel) => ({ value: hotel })), { value: "Airbnb" }]}
                placeholder="Select or enter default hotel"
                className="mt-2"
              />
            </div>

            {/* HOTEL STAYS */}
            <div className="md:col-span-2">
              <label className="mb-1 block text-sm font-semibold text-gray-700">Hotel Stay by Night</label>
              <div className="space-y-2 rounded-lg border border-gray-200 p-3">
                {hotelStays.length > 0 ? hotelStays.map((stay, index) => (
                  <div key={stay.date} className="grid grid-cols-1 gap-2 sm:grid-cols-[150px_1fr] sm:items-center">
                    <div className="text-sm font-medium text-gray-700">Night of {new Date(`${stay.date}T00:00:00`).toLocaleDateString()}</div>
                    <InlineSuggestionInput
                      label={`Hotel for ${stay.date}`}
                      value={stay.hotel}
                      onChange={(hotel) => setHotelStays((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, hotel } : item))}
                      suggestions={[...PREDEFINED_ACCOMMODATIONS.map((hotel) => ({ value: hotel })), { value: "Airbnb" }]}
                      placeholder="Select or enter hotel"
                    />
                  </div>
                )) : (
                  <p className="text-sm text-gray-500">Set arrival and departure dates to enter a hotel for each night.</p>
                )}
              </div>
            </div>

            <div className="md:col-span-2 rounded-xl border border-slate-200 border-l-4 border-l-blue-600 bg-slate-50 px-4 py-3">
              <h3 className="text-sm font-bold text-slate-900">Tour details</h3>
              <p className="mt-0.5 text-xs text-slate-500">Gear, snowshoe, and reservation information.</p>
            </div>
            {/* GEARS */}
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">
                Gears
              </label>
              <Input
                type="text"
                name="gears"
                value={formData.gears}
                onChange={handleChange}
                className="border border-gray-300 rounded px-3 py-2 w-full"
              />
            </div>

            {/* SNOWSHOE */}
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">
                Snowshoe
              </label>
              <Input
                type="text"
                name="snowshoe"
                value={formData.snowshoe}
                onChange={handleChange}
                className="border border-gray-300 rounded px-3 py-2 w-full"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">
                Reservation ID
              </label>
              <Input
                type="text"
                name="reservation_number"
                value={formData.reservation_number}
                placeholder="Generated automatically when saved"
                readOnly
                className="border border-gray-300 rounded px-3 py-2 w-full read-only:bg-gray-100"
              />
            </div>

            <div className="md:col-span-2 rounded-xl border border-slate-200 border-l-4 border-l-blue-600 bg-slate-50 px-4 py-3">
              <h3 className="text-sm font-bold text-slate-900">Notes</h3>
              <p className="mt-0.5 text-xs text-slate-500">Internal notes for the team.</p>
            </div>
            {/* REMARKS */}
            <div className="md:col-span-2">
              <label className="block text-sm font-semibold text-gray-700 mb-1">
                Remarks
              </label>
              <textarea
                name="remarks"
                value={formData.remarks}
                onChange={handleChange}
                className="border border-gray-300 rounded px-3 py-2 w-full h-20 resize-none"
              />
            </div>
          </div>

          {(!tour || initialWalkInInvoice) && <section className="space-y-5 rounded-2xl border border-slate-200 bg-slate-50/70 p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><h3 className="text-lg font-bold text-slate-900">Invoice details</h3><p className="mt-1 text-sm text-slate-600">{initialWalkInInvoice ? "Edit the saved invoice and its linked Schedule tour." : "This creates an official invoice and links it to the Schedule tour. Invoice number is assigned when saved."}</p></div>
              {!initialWalkInInvoice && <Button type="button" variant="outline" size="sm" onClick={() => setWalkInStep("package")}>Change package</Button>}
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="text-sm font-medium">Invoice date<Input type="date" value={walkInInvoiceDate} onChange={(event) => setWalkInInvoiceDate(event.target.value)} className="mt-1 bg-white" required /></label>
              <label className="text-sm font-medium">Your reference<Input value={walkInYourRef} onChange={(event) => setWalkInYourRef(event.target.value)} className="mt-1 bg-white" /></label>
              <label className="text-sm font-medium">Order representative<Input value={walkInOrderRep} onChange={(event) => setWalkInOrderRep(event.target.value)} className="mt-1 bg-white" /></label>
              <label className="text-sm font-medium">Order reference<Input value={walkInOrderRef} onChange={(event) => setWalkInOrderRef(event.target.value)} className="mt-1 bg-white" /></label>
              <label className="text-sm font-medium sm:col-span-2">Invoice description<textarea value={walkInDescription} onChange={(event) => setWalkInDescription(event.target.value)} rows={2} className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm" placeholder="Tour description and inclusions" /></label>
              <label className="text-sm font-medium">Tour start date<Input type="date" value={walkInPeriodStart || formData.start_date} onChange={(event) => setWalkInPeriodStart(event.target.value)} className="mt-1 bg-white" /></label>
              <label className="text-sm font-medium">Tour end date<Input type="date" value={walkInPeriodEnd || departureDate} onChange={(event) => setWalkInPeriodEnd(event.target.value)} className="mt-1 bg-white" /></label>
            </div>
            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="font-semibold text-slate-900">Invoice items</h4><Button type="button" variant="outline" size="sm" onClick={() => { setActivityPickerSearch(""); setActivityPickerSelected([]); setActivityPickerOpen(true); }}><Plus className="mr-1 h-4 w-4" /> Add activity</Button></div>
              <div className="grid grid-cols-[minmax(0,1fr)_90px_120px_90px] gap-2 text-xs font-semibold text-slate-500"><span>Item</span><span>Qty</span><span>Amount</span><span className="text-right">Net</span></div>
              {walkInItems.map((item) => <div key={item.id} className="grid grid-cols-[minmax(0,1fr)_90px_120px_90px] items-start gap-2">
                <Input aria-label="Invoice item description" value={item.description} onChange={(event) => setWalkInItems((items) => items.map((entry) => entry.id === item.id ? { ...entry, description: event.target.value } : entry))} placeholder="Item description" className="min-w-0 bg-white" />
                <Input aria-label="Invoice item quantity" type="number" min="0" value={item.quantity} onChange={(event) => setWalkInItems((items) => items.map((entry) => entry.id === item.id ? { ...entry, quantity: Number(event.target.value) || 0 } : entry))} className="bg-white" />
                <Input aria-label="Invoice item amount" type="number" min="0" step="0.01" value={item.unitPrice} onChange={(event) => setWalkInItems((items) => items.map((entry) => entry.id === item.id ? { ...entry, unitPrice: Number(event.target.value) || 0 } : entry))} className="bg-white" />
                <div className="flex min-h-10 items-center justify-end gap-1 text-right text-xs font-semibold text-slate-700">{walkInItemNet(item) < 0 ? "−" : ""}{new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" }).format(Math.abs(walkInItemNet(item)))}<button type="button" aria-label="Remove invoice item" onClick={() => setWalkInItems((items) => items.filter((entry) => entry.id !== item.id))} className="ml-1 rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-3.5 w-3.5" /></button></div>
              </div>)}
              <div className="ml-auto max-w-sm space-y-1 border-t pt-3 text-sm">
                <div className="flex justify-between"><span>Subtotal</span><span>{new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" }).format(walkInSubtotal)}</span></div>
                <div className="flex justify-between"><span>GST (5%)</span><span>{new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" }).format(walkInGst)}</span></div>
                <div className="flex justify-between rounded-md bg-blue-50 px-3 py-2 font-bold"><span>Total</span><span>{new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" }).format(walkInTotal)}</span></div>
                <div className="flex justify-between text-emerald-800"><span>Paid</span><span>{new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" }).format(walkInPaid)}</span></div>
                <div className="flex justify-between font-semibold"><span>Balance due</span><span>{new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" }).format(walkInBalance)}</span></div>
              </div>
            </div>
            <InvoicePaymentsEditor invoiceId={`walkin-${walkInInvoiceDate}-${leaderFirstName}`} payments={walkInPayments} onChange={setWalkInPayments} onSavePayment={async (nextPayments) => { setWalkInPayments(nextPayments); return true; }} />
            <details className="rounded-xl border border-slate-200 bg-white p-4">
              <summary className="cursor-pointer text-sm font-semibold text-slate-900">Company details</summary>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <label className="text-sm font-medium">Company name<Input value={walkInCompanyName} onChange={(event) => setWalkInCompanyName(event.target.value)} className="mt-1" /></label>
                <label className="text-sm font-medium">GST number<Input value={walkInGstNumber} onChange={(event) => setWalkInGstNumber(event.target.value)} className="mt-1" /></label>
                <label className="text-sm font-medium sm:col-span-2">Company address<Input value={walkInCompanyAddress} onChange={(event) => setWalkInCompanyAddress(event.target.value)} className="mt-1" /></label>
                <label className="text-sm font-medium">Phone numbers<Input value={walkInCompanyPhones} onChange={(event) => setWalkInCompanyPhones(event.target.value)} className="mt-1" /></label>
                <label className="text-sm font-medium">Company email<Input type="email" value={walkInCompanyEmail} onChange={(event) => setWalkInCompanyEmail(event.target.value)} className="mt-1" /></label>
              </div>
            </details>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-medium">Remarks<textarea value={walkInRemarks} onChange={(event) => setWalkInRemarks(event.target.value)} rows={3} className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm" /></label>
              <label className="text-sm font-medium">Terms and conditions<textarea value={walkInTermsText} onChange={(event) => setWalkInTermsText(event.target.value)} rows={5} className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm" /></label>
            </div>
          </section>}

          <Dialog open={activityPickerOpen} onOpenChange={(open) => { setActivityPickerOpen(open); if (!open) setActivityPickerSelected([]); }}>
            <DialogContent className="max-h-[90vh] max-w-2xl">
              <DialogHeader><DialogTitle>Add invoice activities</DialogTitle><DialogDescription>Choose one or more items. Suggested rates are editable on the invoice.</DialogDescription></DialogHeader>
              <div className="relative"><Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" /><Input autoFocus value={activityPickerSearch} onChange={(event) => setActivityPickerSearch(event.target.value)} className="pl-9" placeholder="Search activities" /></div>
              <div className="flex gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1">{([ ["activities", "Activities"], ["rentals", "Rentals"], ["vouchers", "Vouchers"], ["adjustments", "Discounts & tips"], ["custom", "Custom"] ] as const).map(([key, label]) => <button key={key} type="button" onClick={() => setActivityPickerCategory(key)} className={`shrink-0 rounded px-3 py-2 text-xs font-semibold ${activityPickerCategory === key ? "bg-white text-slate-900 shadow" : "text-slate-600"}`}>{label}</button>)}</div>
              <div className="max-h-[45vh] overflow-y-auto rounded-lg border">{filteredActivityPickerOptions.map((option) => {
                const selected = activityPickerSelected.includes(option.value);
                return <button key={option.value} type="button" aria-pressed={selected} onClick={() => setActivityPickerSelected((current) => selected ? current.filter((value) => value !== option.value) : [...current, option.value])} className={`flex w-full items-center gap-3 border-b px-3 py-2.5 text-left ${selected ? "bg-blue-50" : "hover:bg-slate-50"}`}><span className={`flex h-4 w-4 items-center justify-center rounded border ${selected ? "border-blue-600 bg-blue-600 text-white" : "border-slate-300"}`}>{selected && <Check className="h-3 w-3" />}</span><span className="min-w-0 flex-1 truncate text-sm font-medium">{option.label}</span><span className="shrink-0 text-xs text-slate-500">{option.detail}</span></button>;
              })}</div>
              {activityPickerCategory === "custom" && <label className="text-sm font-medium">Custom activity name<Input className="mt-1" value={activityPickerCustomName} onChange={(event) => setActivityPickerCustomName(event.target.value)} placeholder="Enter activity name" /></label>}
              <DialogFooter><Button type="button" variant="outline" onClick={() => setActivityPickerOpen(false)}>Cancel</Button><Button type="button" onClick={addWalkInActivities} disabled={!activityPickerSelected.length || activityPickerSelected.includes(WALKIN_CUSTOM_ACTIVITY_VALUE) && !activityPickerCustomName.trim()}><Plus className="mr-1 h-4 w-4" />Add {activityPickerSelected.length} item{activityPickerSelected.length === 1 ? "" : "s"}</Button></DialogFooter>
            </DialogContent>
          </Dialog>
          </div>

          <div className="flex shrink-0 justify-end gap-3 border-t border-slate-200 bg-white px-5 py-4 sm:px-7">
            <Button
              type="button"
              onClick={onClose}
              className="px-6 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
            >
              {initialWalkInInvoice ? "Save Tour & Invoice" : tour ? "Update Tour" : "Create Tour & Invoice"}
            </Button>
          </div>
        </form>}
      </div>
    </div>
  );
}
