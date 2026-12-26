import { useState, useEffect, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AlertCircle, ArrowLeft, Edit2, RotateCcw, Printer, FileSpreadsheet, Search } from "lucide-react";
import { toast } from "sonner";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import { ActivityPickerModal } from "./ActivityPickerModal";
import { EmailRecipientsDialog } from "@/components/EmailRecipientsDialog";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { PrintLanguageDialog, type LanguageOption } from "@/components/PrintLanguageDialog";
import { FlightGroupsDialog } from "@/components/FlightGroupsDialog";
import { getMealVoucherIssues, mealVoucherCardCount, mealVoucherPurchasesFromDnr, type MealVoucherPurchases } from "@shared/mealVouchers";
import { normalizeGroupId } from "@shared/api";
import { matchesScheduleActivity } from "@shared/invoiceActivities";
import {
  formatMemberFullName,
  getTourFlightGroups,
  getTourMealVoucherDates,
  parseMemberNames,
  getTourFirstArrivalDate,
  getTourScheduleEndDate,
  getTourScheduleStartDate,
  type TourFlightGroup,
} from "@/lib/flightGroups";

interface Tour {
  id: string;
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
  meal_voucher?: string;
  meal_voucher_purchases?: MealVoucherPurchases;
  flight_groups?: string;
  schedule_start_date?: string;
  flightGroupId?: string;
  flightGroup?: TourFlightGroup;
  totalPax?: number;
  booked_activities?: string;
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
  payment: string;
  reservation_number: string;
  remarks: string;
  leader?: string;
  leader_first_name?: string;
  leader_last_name?: string;
  members?: string;
}

interface Activity {
  name: string;
  timings: string[];
  participants?: number;
  notes?: string;
}

type DayPeriod = "Morning" | "Afternoon" | "Night";
type ActivityColumn = "planned" | "arrival" | "hotel";
type FlightDetails = { date: string; time: string; flight: string };

interface ActivityEntry {
  activity: Activity;
  column: ActivityColumn;
  index: number;
}

interface DayItinerary {
  day: string;
  date: string;
  scheduleDayIndex: number;
  hotelStay: string;
  arrivalInfo?: string;
  arrivalDetails: FlightDetails;
  departureDetails?: FlightDetails;
  departureInfo?: string;
  periodNotes: Partial<Record<DayPeriod, string>>;
  departureGearInfo?: string;
  arrivalPeriod?: DayPeriod;
  departurePeriod?: DayPeriod;
  plannedActivities: Activity[];
  arrivalActivities: Activity[];
  hotelActivities: Activity[];
  hotelInfo: string;
  note: string;
}

const serializeFlightDetails = ({ date, time, flight }: FlightDetails) =>
  date || time || flight ? [date, time, flight].join(" | ") : "";

const getPeriodFromTime = (value: string): DayPeriod | null => {
  const time = value.match(/\b(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?\b/i);
  if (!time) return null;

  const hour = Number(time[1]);
  const minute = Number(time[2] || 0);
  const meridiem = time[3] || value.match(/\b(AM|PM)\b/i)?.[1];
  if (hour > 23 || minute > 59) return null;

  const hourOfDay = meridiem
    ? (hour % 12) + (meridiem.toUpperCase() === "PM" ? 12 : 0)
    : hour;
  if (hourOfDay < 12) return "Morning";
  if (hourOfDay < 17) return "Afternoon";
  return "Night";
};

const getActivityPeriod = (activity: Activity, column: ActivityColumn): DayPeriod =>
  getPeriodFromTime(activity.timings.filter(Boolean).join(" ")) ||
  (column === "arrival" ? "Morning" : column === "planned" ? "Afternoon" : "Night");

const getActivityEntriesForPeriod = (day: DayItinerary, period: DayPeriod): ActivityEntry[] =>
  ([
    { column: "arrival" as const, activities: day.arrivalActivities },
    { column: "planned" as const, activities: day.plannedActivities },
    { column: "hotel" as const, activities: day.hotelActivities },
  ]).flatMap(({ column, activities }) =>
    activities.flatMap((activity, index) =>
      getActivityPeriod(activity, column) === period ? [{ activity, column, index }] : [],
    ),
  );

const PERIOD_TRANSLATIONS: Record<DayPeriod, { zh: string; ja: string }> = {
  Morning: { zh: "早晨", ja: "朝" },
  Afternoon: { zh: "下午", ja: "午後" },
  Night: { zh: "夜晚", ja: "夜" },
};

const PERIODS: DayPeriod[] = ["Morning", "Afternoon", "Night"];
const HOTEL_OPTIONS = [
  "Explorer Hotel",
  "Chateau Nova Yellowknife",
  "Nova Inn Yellowknife",
  "Quality Inn & Suites Yellowknife",
  "Capital Suites Yellowknife",
  "Super 8 by Wyndham Yellowknife",
  "Discovery Inn",
  "Airbnb",
];
const ACTIVITY_COLUMNS: Record<DayPeriod, ActivityColumn> = {
  Morning: "arrival",
  Afternoon: "planned",
  Night: "hotel",
};
function ActivityPeriodCell({
  entries,
  isEditMode,
  participantLimit,
  onAdd,
  onRemove,
  onNoteChange,
  onParticipantChange,
  period,
  periodNote,
  onPeriodNoteChange,
  hasArrivalOrDeparture,
  children,
}: {
  entries: ActivityEntry[];
  isEditMode: boolean;
  participantLimit: number;
  period: DayPeriod;
  periodNote: string;
  hasArrivalOrDeparture: boolean;
  onPeriodNoteChange: (note: string) => void;
  onAdd: () => void;
  onRemove: (entry: ActivityEntry) => void;
  onNoteChange: (entry: ActivityEntry, notes: string) => void;
  onParticipantChange: (entry: ActivityEntry, participants: number) => void;
  children?: ReactNode;
}) {
  return (
    <td className="px-3 py-3 text-sm font-medium text-gray-800 border-r border-gray-400 align-top min-w-48">
      <div className="space-y-2">
        {children}
        {entries.length === 0 && !hasArrivalOrDeparture && (
          <div className="whitespace-normal font-semibold italic text-gray-600">*Free activity</div>
        )}
        {entries.map((entry) => (
          <div key={`${entry.column}-${entry.index}`} className="flex items-start justify-between gap-2 rounded border border-gray-200 bg-gray-50 p-2">
            <div className="min-w-0 flex-1">
              <div className="font-bold text-gray-900">{entry.activity.name}</div>
              {entry.activity.timings.filter(Boolean).map((timing, index) => (
                <div key={index} className="text-sm font-semibold text-gray-700">{timing}</div>
              ))}
              {isEditMode ? (
                <label className="mt-2 block text-xs font-semibold text-gray-700">
                  Participants (max {participantLimit})
                  <input
                    type="number"
                    min={1}
                    max={participantLimit}
                    value={Math.min(Math.max(1, entry.activity.participants ?? participantLimit), participantLimit)}
                    onChange={(event) => onParticipantChange(entry, Number(event.target.value))}
                    className="mt-1 w-20 rounded border border-gray-300 bg-white px-2 py-1 text-sm"
                  />
                </label>
              ) : (
                <div className="mt-1 text-sm font-semibold text-gray-700">
                  Participants: {Math.min(Math.max(1, entry.activity.participants ?? participantLimit), participantLimit)} / {participantLimit}
                </div>
              )}
              {isEditMode && (
                <input
                  type="text"
                  placeholder="Add notes (optional)"
                  value={entry.activity.notes || ""}
                  onChange={(event) => onNoteChange(entry, event.target.value)}
                  className="mt-2 w-full rounded border border-gray-300 bg-white p-1 text-xs"
                />
              )}
              {!isEditMode && entry.activity.notes && (
                <div className="mt-1 text-sm font-semibold italic text-gray-800">Note: {entry.activity.notes}</div>
              )}
            </div>
            {isEditMode && (
              <button type="button" onClick={() => onRemove(entry)} className="flex-shrink-0 text-sm font-bold text-red-500 hover:text-red-700">
                ✕
              </button>
            )}
          </div>
        ))}
        {isEditMode && (
          <button type="button" onClick={onAdd} className="w-full rounded border border-dashed border-gray-300 px-2 py-1 text-sm font-semibold text-gray-700 hover:bg-gray-100">
            + Add Activity
          </button>
        )}
        {isEditMode ? (
          <textarea
            value={periodNote}
            onChange={(event) => onPeriodNoteChange(event.target.value)}
            placeholder={`Add a ${period.toLowerCase()} note...`}
            rows={2}
            className="w-full rounded border border-gray-300 bg-white px-2 py-1 text-sm font-medium text-gray-800"
          />
        ) : periodNote ? (
          <div className="whitespace-pre-wrap rounded border border-amber-200 bg-amber-50 p-2 text-sm font-semibold text-gray-800">{periodNote}</div>
        ) : null}
      </div>
    </td>
  );
}

interface ActivitySchedule {
  [dayIndex: number]: {
    plannedActivities: Activity[];
    arrivalActivities: Activity[];
    hotelActivities: Activity[];
    periodNotes?: Partial<Record<DayPeriod, string>>;
    note: string;
  };
}

const ACTIVITY_TIMINGS: { [key: string]: Activity } = {
  city_tour: {
    name: "City Tour",
    timings: ["10:00~10:15 AM - 12:00 PM", "3:00 PM - 4:30 PM"],
  },
  fishing: {
    name: "Ice Fishing",
    timings: ["10:30~10:50 AM - 1:45 PM", "9:30~9:50 AM - 12:45 PM"],
  },
  dog_sledging: {
    name: "Dog Sledging",
    timings: ["1:30~1:45 PM - 3:30 PM"],
  },
  snowmobile_atv: {
    name: "Snowmobile",
    timings: ["10:00~10:15 AM - 11:30 AM", "1:30~1:45 PM - 3:00 PM"],
  },
  hiking: {
    name: "Cameron Fall Hiking",
    timings: ["1:00~1:15 PM - 3:00 PM", "1:30~1:45 PM - 5:00 PM"],
  },
  aurora_village: {
    name: "Ice Lake Tour",
    timings: ["11:00 AM - 12:00 PM", "2:00~2:15 PM - 3:30 PM"],
  },
  nlt: {
    name: "Aurora Viewing",
    timings: ["9:30~9:50 PM - 1:30 AM", "10:00~10:15 PM - 2:00 AM"],
  },
  aurora_village_activity: {
    name: "Aurora Village",
    timings: [],
  },
};

const getTourBookedActivities = (tour: Tour) => {
  if (tour.booked_activities) {
    try {
      const stored = JSON.parse(tour.booked_activities);
      if (stored && Array.isArray(stored.included) && Array.isArray(stored.added)) {
        return {
          packageId: typeof stored.packageId === "string" ? stored.packageId : "",
          included: stored.included.filter((name: unknown): name is string => typeof name === "string" && Boolean(name.trim())),
          added: stored.added.filter((name: unknown): name is string => typeof name === "string" && Boolean(name.trim())),
        };
      }
    } catch {
      return { packageId: "", included: [], added: [] };
    }
  }
  const legacyFlags: Array<[keyof Tour, string]> = [
    ["city_tour", "City Tour"], ["fishing", "Ice Fishing"], ["dog_sledging", "Dog Sledging"],
    ["snowmobile_atv", "Snowmobile"], ["hiking", "Cameron Fall Hiking"], ["aurora_village", "Ice Lake Tour"],
    ["nlt", "Aurora Viewing"], ["aurora_village_activity", "Aurora Village"],
  ];
  return {
    packageId: "",
    included: [],
    added: legacyFlags.filter(([key]) => String(tour[key] || "").toLowerCase() === "yes").map(([, name]) => name),
  };
};

const normalizeActivityName = (name: string) => name
  .trim()
  .toLowerCase()
  .replace(/^traditional\s+/, "")
  .replace(/\bsledging\b/g, "sledding")
  .replace(/[^a-z0-9]/g, "");

const getTourPackageLabel = (packageId: string) => packageId
  ? `${["A", "B"].includes(packageId) ? "Tour Package" : "Winter Package"} #${packageId}`
  : "No package recorded";

const getTourVoucherPurchases = (tour: Tour) => {
  const savedPurchases = tour.meal_voucher_purchases;
  if (savedPurchases && mealVoucherCardCount(savedPurchases) > 0) return savedPurchases;

  const dnrPurchases = mealVoucherPurchasesFromDnr(tour.dnr || "");
  if (mealVoucherCardCount(dnrPurchases) > 0) return dnrPurchases;

  return getTourBookedActivities(tour).added.reduce(
    (purchases, name) => {
      const code = /^(MP|B|Y)\s*-/i.exec(name.trim())?.[1].toUpperCase() as keyof MealVoucherPurchases | undefined;
      if (code) purchases[code] += 1;
      return purchases;
    },
    { B: 0, Y: 0, MP: 0 },
  );
};

const hasMealVoucherPurchases = (tour: Tour) =>
  mealVoucherCardCount(getTourVoucherPurchases(tour)) > 0;

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (character) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;",
}[character] || character));

const ACTIVITY_TRANSLATIONS: { [key: string]: { zh: string; ja: string } } = {
  "City Tour": { zh: "城市之旅", ja: "シティツアー" },
  "Ice Fishing": { zh: "冰钓", ja: "アイスフィッシング" },
  "Dog Sledging": { zh: "狗拉雪橇", ja: "ドッグスレッジング" },
  "Snowmobile": { zh: "雪地摩托", ja: "スノーモービル" },
  "Cameron Fall Hiking": { zh: "卡梅伦瀑布徒步", ja: "キャメロンフォールハイキング" },
  "Ice Lake Tour": { zh: "冰湖之旅", ja: "アイスレイクツアー" },
  "Aurora Viewing": { zh: "极光观赏", ja: "オーロラ鑑賞" },
  "Aurora Village": { zh: "极光村", ja: "オーロラビレッジ" },
};

const HEADER_TRANSLATIONS: { [key: string]: { zh: string; ja: string } } = {
  "Basic Info": { zh: "基本信息", ja: "基本情報" },
  Arrival: { zh: "到达", ja: "到着" },
  Departure: { zh: "出发", ja: "出発" },
  Morning: PERIOD_TRANSLATIONS.Morning,
  Afternoon: PERIOD_TRANSLATIONS.Afternoon,
  Night: PERIOD_TRANSLATIONS.Night,
  Accommodation: { zh: "住宿", ja: "宿泊施設" },
  "Hotel Stay": { zh: "酒店入住", ja: "ホテル滞在" },
  "Arrival Date ARR.": { zh: "到达日期", ja: "到着日" },
  Guests: { zh: "人数", ja: "人数" },
  "Booking reference": { zh: "预订编号", ja: "予約番号" },
  "Planned Activities": { zh: "计划活动", ja: "予定されたアクティビティ" },
  "Hotel Stay HOTEL": { zh: "酒店入住", ja: "ホテル滞在" },
  "People pax": { zh: "人数", ja: "人数" },
  "Your Itinerary": { zh: "您的行程", ja: "ご旅程" },
  "WELCOME TO YOUR ARCTIC ADVENTURE": { zh: "欢迎来到北极冒险", ja: "北極の冒険へようこそ" },
  "Free activity": { zh: "自由活动", ja: "自由活動" },
};

const DAY_TRANSLATIONS: { [key: string]: { zh: string; ja: string } } = {
  "Arrival Day": { zh: "到达日", ja: "到着日" },
  "1st Day": { zh: "第1天", ja: "1日目" },
  "2nd Day": { zh: "第2天", ja: "2日目" },
  "3rd Day": { zh: "第3天", ja: "3日目" },
  "4th Day": { zh: "第4天", ja: "4日目" },
  "5th Day": { zh: "第5天", ja: "5日目" },
  "6th Day": { zh: "第6天", ja: "6日目" },
  "7th Day": { zh: "第7天", ja: "7日目" },
  "Departure": { zh: "出发日", ja: "出発日" },
};

const MESSAGE_TRANSLATIONS: { [key: string]: { zh: string; ja: string } } = {
  "*Free activity": { zh: "*自由活动", ja: "*自由活動" },
  "Shuttle service is scheduled 2 hours before the departure flight. Please wait in the lobby of your accommodation.": {
    zh: "班车服务在出发航班前2小时开始。请在您的住处大厅等候。",
    ja: "シャトルサービスは出発便の2時間前に予定されています。宿泊施設のロビーでお待ちください。",
  },
  "(Cold-weather gear will be collected)": { zh: "（冬季装备将被收回）", ja: "（防寒用具は回収されます）" },
  "Welcome to the Arctic! We look forward to making your stay unforgettable with authentic experiences and warm hospitality.": {
    zh: "欢迎来到北极！我们期待为您提供真实的体验和温暖的热情款待，使您的住宿难以忘怀。",
    ja: "北極へようこそ！本物の体験と温かいおもてなしで、お客様のご滞在を忘れられないものにしたいと思います。",
  },
  "Please pay attention at pickup to avoid missing your ride or boarding the wrong vehicle.": {
    zh: "请留意接送安排，避免错过接送或误上其他车辆。",
    ja: "お迎えの際は、乗り遅れたり別の車両に誤って乗車したりしないようご注意ください。",
  },
  "JGT has the final decision on itinerary changes and aurora-viewing arrangements.": {
    zh: "JGT 对行程调整和极光观赏安排拥有最终决定权。",
    ja: "行程の変更およびオーロラ観賞の手配については、JGTが最終決定を行います。",
  },
  "JGT retains the right to use photos taken by JGT for guest downloads or promotional purposes.": {
    zh: "JGT 保留使用其拍摄照片供客人下载或用于宣传推广的权利。",
    ja: "JGTは、撮影した写真をお客様のダウンロード用または宣伝目的で使用する権利を有します。",
  },
  "Suggested gratuity is $15 per guest per day and is collected on the final night of the tour.": {
    zh: "建议小费为每位客人每天 15 美元，并于行程最后一晚收取。",
    ja: "チップの目安は1名あたり1日15ドルで、ツアー最終日の夜にお預かりします。",
  },
  "Important Policies": { zh: "重要须知", ja: "重要事項" },
  "+ Add Activity": { zh: "+ 添加活动", ja: "+ アクティビティを追加" },
};

const getTranslatedText = (text: string, language: LanguageOption): string => {
  if (language === "en") return text;

  const translations =
    ACTIVITY_TRANSLATIONS[text] ||
    HEADER_TRANSLATIONS[text] ||
    DAY_TRANSLATIONS[text] ||
    MESSAGE_TRANSLATIONS[text];

  if (!translations) return text;

  if (language === "en-zh") return `${text} / ${translations.zh}`;
  if (language === "en-ja") return `${text} / ${translations.ja}`;

  return text;
};

export default function Arrival() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTourId = searchParams.get("tourId");
  const [tours, setTours] = useState<Tour[]>([]);
  const [selectedTour, setSelectedTour] = useState<Tour | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [schedules, setSchedules] = useState<{ [tourId: string]: ActivitySchedule }>({});
  const [loadingConnectedSchedules, setLoadingConnectedSchedules] = useState(false);
  const [hotelStays, setHotelStays] = useState<Array<{ date: string; hotel: string }>>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [activityPickerOpen, setActivityPickerOpen] = useState(false);
  const [selectedDayForActivity, setSelectedDayForActivity] = useState<number | null>(null);
  const [selectedColumnForActivity, setSelectedColumnForActivity] = useState<"planned" | "arrival" | "hotel" | null>(null);
  const [notesEditingDay, setNotesEditingDay] = useState<number | null>(null);
  const [isEditMode, setIsEditMode] = useState(false);
  const [showEmailDialog, setShowEmailDialog] = useState(false);
  const [pendingScheduleData, setPendingScheduleData] = useState<any>(null);
  const [showPrintLanguageDialog, setShowPrintLanguageDialog] = useState(false);
  const [flightGroupsDialogOpen, setFlightGroupsDialogOpen] = useState(false);
  const [flightGroupsDraft, setFlightGroupsDraft] = useState<TourFlightGroup[]>([]);
  const [savingFlightGroups, setSavingFlightGroups] = useState(false);

  const getActivityParticipantCount = (activity: Activity) => {
    const maxParticipants = Math.max(1, selectedTour?.totalPax ?? selectedTour?.pax ?? 1);
    return Math.min(Math.max(1, activity.participants ?? maxParticipants), maxParticipants);
  };

  const getFlightGroupView = (tour: Tour, group: TourFlightGroup): Tour => ({
    ...tour,
    flightGroupId: group.id,
    flightGroup: group,
    totalPax: Number(tour.pax) || 0,
    pax: group.pax,
    leader: tour.leader || tour.name,
    members: parseMemberNames(group.members).map(formatMemberFullName).join(", "),
    arrival: group.arrival,
    departure: group.departure,
  });
  const selectedParentTour = selectedTour ? tours.find((tour) => tour.id === selectedTour.id) || selectedTour : null;
  const connectedGroupTours = selectedParentTour?.group_id
    ? tours.filter((tour) => tour.id !== selectedParentTour.id && normalizeGroupId(tour.group_id || "") === normalizeGroupId(selectedParentTour.group_id))
    : [];
  const connectedGroupIds = connectedGroupTours.map((tour) => tour.id).join("|");
  const connectedGroupMembers = selectedParentTour && connectedGroupTours.length ? [selectedParentTour, ...connectedGroupTours] : [];
  const connectedGroupActivitySummaries = connectedGroupMembers.map((tour) => ({ tour, booked: getTourBookedActivities(tour) }));

  // Subscribe to real-time changes
  useRealtimeSync({
    table: "tours",
    onInsert: (newTour) => {
      setTours((prev) => [...prev, newTour]);
      toast.success(`New tour added: ${newTour.name || newTour.invoice}`);
    },
    onUpdate: (updatedTour) => {
      setTours((prev) =>
        prev.map((tour) =>
          tour.id === updatedTour.id ? updatedTour : tour
        )
      );
      if (selectedTour?.id === updatedTour.id) {
        const group = getTourFlightGroups(updatedTour).find((item) => item.id === selectedTour.flightGroupId);
        setSelectedTour(group ? getFlightGroupView(updatedTour, group) : updatedTour);
      }
      toast.success(`Tour updated: ${updatedTour.name || updatedTour.invoice}`);
    },
    onDelete: (deletedTour) => {
      setTours((prev) =>
        prev.filter((tour) => tour.id !== deletedTour.id)
      );
      if (selectedTour?.id === deletedTour.id) {
        setSelectedTour(null);
      }
      toast.success(`Tour deleted: ${deletedTour.name || deletedTour.invoice}`);
    },
  });

  const extractDateAndTime = (value: any): FlightDetails => {
    if (!value) return { date: "", time: "", flight: "" };
    const str = String(value).trim();

    // Handle pipe-separated format (date|time|flight)
    if (str.includes("|")) {
      const parts = str.split("|");
      const date = parts[0]?.trim() || "";
      const time = parts[1]?.trim() || "";
      const flight = parts[2]?.trim() || "";
      return { date, time, flight };
    }

    // Handle simple date format (YYYY-MM-DD)
    if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
      const date = str.substring(0, 10);
      const remainder = str.substring(10).trim().replace(/^T/, "");
      const [time = "", ...flightParts] = remainder.split(/\s+/);
      if (/^\d{1,2}:\d{2}$/.test(time)) {
        return { date, time, flight: flightParts.join(" ") };
      }
      return { date, time: remainder, flight: "" };
    }

    // Fallback
    return { date: str, time: "", flight: "" };
  };

  const getScheduledActivityNames = (tourId: string) => Object.values(schedules[tourId] || {})
    .flatMap((day) => [...day.plannedActivities, ...day.arrivalActivities, ...day.hotelActivities])
    .map((activity) => activity.name);

  const getAvailableActivities = (tour: Tour): string[] => {
    const booked = getTourBookedActivities(tour);
    const bookedNames = [...booked.included, ...booked.added];
    const scheduledNames = getScheduledActivityNames(tour.id);
    return Object.entries(ACTIVITY_TIMINGS)
      .filter(([, activity]) =>
        bookedNames.some((name) => matchesScheduleActivity(name, activity.name)) &&
        !scheduledNames.some((name) => matchesScheduleActivity(name, activity.name)),
      )
      .map(([activityKey]) => activityKey);
  };

  const generateRandomSchedule = (tour: Tour, dayCount: number): ActivitySchedule => {
    const available = getAvailableActivities(tour);
    const schedule: ActivitySchedule = {};

    // Initialize all days including arrival and departure
    for (let i = 0; i < dayCount; i++) {
      schedule[i] = { plannedActivities: [], arrivalActivities: [], hotelActivities: [], periodNotes: {}, note: "" };
    }

    // For middle days (excluding arrival day 0 and departure day dayCount-1)
    for (let i = 1; i < dayCount - 1; i++) {
      const activities: Activity[] = [];

      // Randomly select 1-2 activities for each day
      const activitiesToAdd = Math.random() > 0.5 ? 1 : 2;
      const shuffled = [...available].sort(() => Math.random() - 0.5);

      for (let j = 0; j < Math.min(activitiesToAdd, shuffled.length); j++) {
        const activityKey = shuffled[j];
        const activityData = ACTIVITY_TIMINGS[activityKey];
        if (activityData) {
          const timing = activityData.timings[Math.floor(Math.random() * activityData.timings.length)];
          activities.push({
            name: activityData.name,
            timings: [timing],
          });
        }
      }

      schedule[i] = { plannedActivities: activities, arrivalActivities: [], hotelActivities: [], periodNotes: {}, note: "" };
    }

    return schedule;
  };

  useEffect(() => {
    // Defer initial fetch to ensure the page is fully loaded
    const timer = setTimeout(() => {
      fetchTours();
    }, 100);
    return () => clearTimeout(timer);
  }, []);

  const migrateScheduleToNewFormat = (schedule: any): ActivitySchedule => {
    const migrated: ActivitySchedule = {};

    for (const [dayIndex, dayData] of Object.entries(schedule)) {
      const dayNum = parseInt(dayIndex);
      const day = dayData as any;

      // If it already has the new structure, use it as is
      if (day.plannedActivities || day.arrivalActivities || day.hotelActivities) {
        migrated[dayNum] = {
          plannedActivities: day.plannedActivities || [],
          arrivalActivities: day.arrivalActivities || [],
          hotelActivities: day.hotelActivities || [],
          periodNotes: day.periodNotes || {},
          note: day.note || "",
        };
      } else {
        // Migrate old structure (activities array) to new structure
        migrated[dayNum] = {
          plannedActivities: day.activities || [],
          arrivalActivities: [],
          hotelActivities: [],
          periodNotes: {},
          note: day.note || "",
        };
      }
    }

    return migrated;
  };

  const fetchSavedSchedule = async (tourId: string): Promise<ActivitySchedule | null> => {
    try {
      const response = await fetch(`/api/tours/${tourId}/schedule`);
      if (!response.ok) return null;
      const data = await response.json();
      if (!data.schedule) return null;
      return migrateScheduleToNewFormat(data.schedule);
    } catch {
      return null;
    }
  };

  useEffect(() => {
    if (!connectedGroupIds) {
      setLoadingConnectedSchedules(false);
      return;
    }
    let active = true;
    setLoadingConnectedSchedules(true);
    Promise.all(connectedGroupTours.map(async (tour) => [tour.id, await fetchSavedSchedule(tour.id)] as const))
      .then((results) => {
        if (!active) return;
        const loadedSchedules: Record<string, ActivitySchedule> = {};
        results.forEach(([tourId, schedule]) => {
          if (schedule) loadedSchedules[tourId] = schedule;
        });
        setSchedules((current) => ({ ...current, ...loadedSchedules }));
      })
      .finally(() => {
        if (active) setLoadingConnectedSchedules(false);
      });
    return () => { active = false; };
  }, [connectedGroupIds]);

  useEffect(() => {
    if (!selectedTour) return;

    const initializeSchedule = async () => {
      const arrival = extractDateAndTime(getTourScheduleStartDate(selectedTour));
      const departure = extractDateAndTime(getTourScheduleEndDate(selectedTour));

      let daysDiff = 3;

      if (arrival.date && departure.date) {
        const arrivalDate = new Date(arrival.date);
        const departureDate = new Date(departure.date);
        if (Number.isFinite(arrivalDate.getTime()) && Number.isFinite(departureDate.getTime())) {
          const timeDiff = departureDate.getTime() - arrivalDate.getTime();
          daysDiff = Math.max(1, Math.ceil(timeDiff / (1000 * 3600 * 24)) + 1);
        }
      }

      // Check if we already have a schedule for this tour
      if (schedules[selectedTour.id]) {
        setIsEditMode(false);
        return;
      }

      // Try to load saved schedule from server
      const savedSchedule = await fetchSavedSchedule(selectedTour.id);

      if (savedSchedule) {
        // Use saved schedule
        setSchedules((prev) => ({
          ...prev,
          [selectedTour.id]: savedSchedule,
        }));
      } else {
        // Create empty schedule for new tours (don't auto-assign activities)
        const emptySchedule: ActivitySchedule = {};
        for (let i = 0; i < daysDiff; i++) {
          emptySchedule[i] = { plannedActivities: [], arrivalActivities: [], hotelActivities: [], periodNotes: {}, note: "" };
        }
        setSchedules((prev) => ({
          ...prev,
          [selectedTour.id]: emptySchedule,
        }));
      }

      setIsEditMode(false);
    };

    initializeSchedule();
  }, [selectedTour?.id]);

  const fetchTours = async (retries = 3) => {
    try {
      setLoading(true);
      setError("");

      const url = `/api/tours`;
      console.log(`[Arrival] Fetching tours from: ${url}`);

      let lastError: Error | null = null;

      for (let attempt = 0; attempt < retries; attempt++) {
        try {
          const response = await fetch(url);

          if (!response.ok) {
            const errorData = await response.text();
            console.error(`[Arrival] Server error ${response.status}:`, errorData);
            throw new Error(`Server error: ${response.status}`);
          }

          const data = await response.json();
          console.log(`[Arrival] Fetched ${Array.isArray(data) ? data.length : 0} tours`);
          setTours(Array.isArray(data) ? data : []);
          return; // Success
        } catch (err) {
          lastError = err instanceof Error ? err : new Error(String(err));
          console.warn(`[Arrival] Fetch attempt ${attempt + 1}/${retries} failed:`, lastError);

          if (attempt < retries - 1) {
            await new Promise(resolve => setTimeout(resolve, 500 * (attempt + 1)));
          }
        }
      }

      throw lastError;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : "Failed to load tours";
      console.error(`[Arrival] Fetch error after retries:`, err);
      setError(`Unable to connect to server. ${errorMessage}`);
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setSearchQuery("");
    setSelectedTour(null);
  };

  const filteredTours = tours.flatMap((tour) =>
    getTourFlightGroups(tour)
      .map((group, index) => ({ ...getFlightGroupView(tour, group), flightGroupNumber: index + 1 }))
      .filter((groupTour) => {
        const query = searchQuery.toLowerCase();
        return [groupTour.name, groupTour.leader || "", groupTour.invoice, groupTour.group_id]
          .some((value) => value.toLowerCase().includes(query));
      }),
  );

  useEffect(() => {
    if (loading || !requestedTourId) return;
    const tour = tours.find((item) => item.id === requestedTourId);
    if (!tour) return;

    const firstFlightGroup = getTourFlightGroups(tour)[0];
    setSelectedTour(firstFlightGroup ? getFlightGroupView(tour, firstFlightGroup) : tour);
    setSearchQuery("");
    setIsEditMode(false);
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.delete("tourId");
      return next;
    }, { replace: true, state: location.state });
  }, [loading, requestedTourId, tours, setSearchParams, location.state]);

  const generateDayItinerary = (tour: Tour): DayItinerary[] => {
    const parentTour = tours.find((item) => item.id === tour.id) || tour;
    const arrival = extractDateAndTime(tour.arrival);
    const departure = extractDateAndTime(tour.departure);
    const itinerary: DayItinerary[] = [];
    const tourSchedule = schedules[tour.id] || {};
    const scheduleDayCount = Object.keys(tourSchedule).reduce((count, dayIndex) => {
      const parsedDayIndex = Number(dayIndex);
      return Number.isInteger(parsedDayIndex) && parsedDayIndex >= 0
        ? Math.max(count, parsedDayIndex + 1)
        : count;
    }, 0);
    const scheduleAnchor = getTourScheduleStartDate(parentTour);
    const itineraryStart = getTourFirstArrivalDate(parentTour);
    const scheduleEnd = getTourScheduleEndDate(parentTour);
    const scheduleAnchorDate = scheduleAnchor ? new Date(`${scheduleAnchor}T00:00:00Z`) : null;
    const itineraryStartDate = itineraryStart ? new Date(`${itineraryStart}T00:00:00Z`) : null;
    const scheduleEndDate = scheduleEnd ? new Date(`${scheduleEnd}T00:00:00Z`) : null;
    let hotelStays: Array<{ date: string; hotel: string }> = [];
    try {
      const parsedHotelStays = JSON.parse(tour.hotel_stays || "[]");
      if (Array.isArray(parsedHotelStays)) {
        hotelStays = parsedHotelStays.filter((stay) => typeof stay?.date === "string" && typeof stay?.hotel === "string");
      }
    } catch {
      hotelStays = [];
    }
    const hotelByDate = new Map(hotelStays.map((stay) => [stay.date, stay.hotel]));
    const hasValidDateRange =
      scheduleAnchorDate &&
      itineraryStartDate &&
      scheduleEndDate &&
      Number.isFinite(scheduleAnchorDate.getTime()) &&
      Number.isFinite(itineraryStartDate.getTime()) &&
      Number.isFinite(scheduleEndDate.getTime()) &&
      scheduleEndDate >= itineraryStartDate;
    const daysDiff = hasValidDateRange
      ? Math.max(1, Math.floor((scheduleEndDate.getTime() - itineraryStartDate.getTime()) / 86400000) + 1)
      : Math.max(scheduleDayCount, 3);

    const dayLabels = Array.from({ length: daysDiff }, (_, index) => {
      const dayNumber = index + 1;
      const suffix = dayNumber % 100 >= 11 && dayNumber % 100 <= 13
        ? "th"
        : dayNumber % 10 === 1
          ? "st"
          : dayNumber % 10 === 2
            ? "nd"
            : dayNumber % 10 === 3
              ? "rd"
              : "th";
      return `${dayNumber}${suffix} Day`;
    });

    for (let i = 0; i < daysDiff; i++) {
      const dayDate = itineraryStartDate ? new Date(itineraryStartDate) : null;
      dayDate?.setUTCDate(dayDate.getUTCDate() + i);
      const date = dayDate?.toISOString().slice(0, 10) || "";
      const scheduleDayIndex = scheduleAnchorDate && dayDate
        ? Math.floor((dayDate.getTime() - scheduleAnchorDate.getTime()) / 86400000)
        : i;
      const daySchedule = tourSchedule[scheduleDayIndex] || { plannedActivities: [], arrivalActivities: [], hotelActivities: [], note: "" };
      const isArrivalDay = Boolean(arrival.date && date === arrival.date);
      const isDepartureDay = Boolean(departure.date && date === departure.date);
      const hotelStay = isDepartureDay
        ? "-"
        : hotelByDate.has(date)
          ? hotelByDate.get(date) || "-"
          : tour.accommodation || "-";
      const dayDetails: DayItinerary = {
        day: dayLabels[i],
        date,
        scheduleDayIndex,
        hotelStay,
        arrivalDetails: arrival,
        periodNotes: daySchedule.periodNotes || {},
        plannedActivities: daySchedule.plannedActivities || [],
        arrivalActivities: daySchedule.arrivalActivities || [],
        hotelActivities: daySchedule.hotelActivities || [],
        hotelInfo: tour.accommodation || "-",
        note: daySchedule.note || "",
      };

      if (isArrivalDay) {
        dayDetails.arrivalInfo = `${arrival.date} ${arrival.time}${arrival.flight ? ` ${arrival.flight}` : ""}`.trim();
        dayDetails.arrivalPeriod = getPeriodFromTime(arrival.time) || "Morning";
      }
      if (isDepartureDay) {
        dayDetails.departureDetails = departure;
        dayDetails.arrivalInfo = "Shuttle service is scheduled 2 hours before the departure flight. Please wait in the lobby of your accommodation.";
        dayDetails.departureInfo = `${departure.date || "-"} ${departure.time || ""}${departure.flight ? ` ${departure.flight}` : ""}`.trim();
        dayDetails.departureGearInfo = "(Cold-weather gear will be collected)";
        dayDetails.departurePeriod = getPeriodFromTime(departure.time) || "Morning";
      }
      itinerary.push(dayDetails);
    }

    return itinerary;
  };

  const handleActivityChange = (dayIndex: number, activityIndex: number, newActivity: Activity | null, column: "planned" | "arrival" | "hotel" = "planned") => {
    if (!selectedTour) return;

    setSchedules((prev) => {
      const tourSchedule = { ...prev[selectedTour.id] };
      const dayData = tourSchedule[dayIndex] || { plannedActivities: [], arrivalActivities: [], hotelActivities: [], note: "" };

      const columnKey = column === "planned" ? "plannedActivities" : column === "arrival" ? "arrivalActivities" : "hotelActivities";
      const dayActivities = [...(dayData[columnKey] || [])];

      if (newActivity) {
        dayActivities[activityIndex] = newActivity;
      } else {
        dayActivities.splice(activityIndex, 1);
      }

      tourSchedule[dayIndex] = {
        ...dayData,
        [columnKey]: dayActivities,
      };
      return {
        ...prev,
        [selectedTour.id]: tourSchedule,
      };
    });
  };

  const handleActivityNoteChange = (dayIndex: number, activityIndex: number, notes: string, column: "planned" | "arrival" | "hotel" = "planned") => {
    if (!selectedTour) return;

    setSchedules((prev) => {
      const tourSchedule = { ...prev[selectedTour.id] };
      const dayData = tourSchedule[dayIndex] || { plannedActivities: [], arrivalActivities: [], hotelActivities: [], note: "" };

      const columnKey = column === "planned" ? "plannedActivities" : column === "arrival" ? "arrivalActivities" : "hotelActivities";
      const dayActivities = [...(dayData[columnKey] || [])];

      if (dayActivities[activityIndex]) {
        dayActivities[activityIndex] = {
          ...dayActivities[activityIndex],
          notes,
        };
      }

      tourSchedule[dayIndex] = {
        ...dayData,
        [columnKey]: dayActivities,
      };
      return {
        ...prev,
        [selectedTour.id]: tourSchedule,
      };
    });
  };

  const handleActivityParticipantsChange = (dayIndex: number, activityIndex: number, participants: number, column: "planned" | "arrival" | "hotel" = "planned") => {
    if (!selectedTour) return;

    const maxParticipants = Math.max(1, selectedTour.totalPax ?? selectedTour.pax);
    const participantCount = Math.min(Math.max(1, Math.floor(participants) || 1), maxParticipants);

    setSchedules((prev) => {
      const tourSchedule = { ...prev[selectedTour.id] };
      const dayData = tourSchedule[dayIndex] || { plannedActivities: [], arrivalActivities: [], hotelActivities: [], note: "" };
      const columnKey = column === "planned" ? "plannedActivities" : column === "arrival" ? "arrivalActivities" : "hotelActivities";
      const dayActivities = [...(dayData[columnKey] || [])];

      if (dayActivities[activityIndex]) {
        dayActivities[activityIndex] = { ...dayActivities[activityIndex], participants: participantCount };
      }

      tourSchedule[dayIndex] = { ...dayData, [columnKey]: dayActivities };
      return { ...prev, [selectedTour.id]: tourSchedule };
    });
  };

  const handleAddActivity = (dayIndex: number, column: "planned" | "arrival" | "hotel" = "planned") => {
    setSelectedDayForActivity(dayIndex);
    setSelectedColumnForActivity(column);
    setActivityPickerOpen(true);
  };

  const handleSelectActivity = (activityKey: string, customTiming: string, participants: number) => {
    if (!selectedTour || selectedDayForActivity === null || !selectedColumnForActivity) {
      return;
    }

    const activityData = ACTIVITY_TIMINGS[activityKey];
    if (!activityData) {
      return;
    }
    if (getScheduledActivityNames(selectedTour.id).some((name) => matchesScheduleActivity(name, activityData.name))) {
      toast.error(`${activityData.name} is already assigned to this itinerary`);
      return;
    }

    const newActivity: Activity = {
      name: activityData.name,
      timings: [customTiming],
      participants: Math.min(Math.max(1, Math.floor(participants) || 1), Math.max(1, selectedTour.totalPax ?? selectedTour.pax)),
    };

    setSchedules((prev) => {
      const tourSchedule = { ...prev[selectedTour.id] };
      const dayData = tourSchedule[selectedDayForActivity] || { plannedActivities: [], arrivalActivities: [], hotelActivities: [], note: "" };

      const columnKey = selectedColumnForActivity === "planned" ? "plannedActivities" : selectedColumnForActivity === "arrival" ? "arrivalActivities" : "hotelActivities";
      const dayActivities = [...(dayData[columnKey] || [])];
      dayActivities.push(newActivity);

      tourSchedule[selectedDayForActivity] = {
        ...dayData,
        [columnKey]: dayActivities,
      };
      return {
        ...prev,
        [selectedTour.id]: tourSchedule,
      };
    });

    setActivityPickerOpen(false);
    setSelectedDayForActivity(null);
    setSelectedColumnForActivity(null);
  };

  const handleHotelStayChange = (date: string, hotel: string) => {
    setHotelStays((current) => current.map((stay) => stay.date === date ? { ...stay, hotel } : stay));
  };

  const handlePeriodNoteChange = (dayIndex: number, period: DayPeriod, note: string) => {
    if (!selectedTour) return;
    setSchedules((current) => {
      const tourSchedule = { ...current[selectedTour.id] };
      const dayData = tourSchedule[dayIndex] || { plannedActivities: [], arrivalActivities: [], hotelActivities: [], note: "" };
      tourSchedule[dayIndex] = {
        ...dayData,
        periodNotes: { ...dayData.periodNotes, [period]: note },
      };
      return { ...current, [selectedTour.id]: tourSchedule };
    });
  };

  const handleNoteChange = (dayIndex: number, noteText: string) => {
    if (!selectedTour) return;

    setSchedules((prev) => {
      const tourSchedule = { ...prev[selectedTour.id] };
      const dayData = tourSchedule[dayIndex] || { plannedActivities: [], arrivalActivities: [], hotelActivities: [], note: "" };
      tourSchedule[dayIndex] = {
        ...dayData,
        note: noteText,
      };
      return {
        ...prev,
        [selectedTour.id]: tourSchedule,
      };
    });
  };

  const handleSaveSchedule = async () => {
    if (!selectedTour) return;
    setPendingScheduleData({
      schedule: schedules[selectedTour.id],
      hotelStays,
    });
    setShowEmailDialog(true);
  };

  const handleConfirmEmailRecipients = async (recipients: string[]) => {
    if (!selectedTour || !pendingScheduleData) return;

    setIsSaving(true);
    try {
      const sessionToken = localStorage.getItem("sessionToken");

      const headers: HeadersInit = { "Content-Type": "application/json" };
      if (sessionToken) {
        headers["Authorization"] = `Bearer ${sessionToken}`;
      }

      const response = await fetch(`/api/tours/${selectedTour.id}/schedule`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          schedule: pendingScheduleData.schedule,
          hotel_stays: pendingScheduleData.hotelStays,
          customRecipients: recipients,
        }),
      });

      if (!response.ok) {
        throw new Error("Failed to save schedule");
      }

      const result = await response.json();
      if (result.data) {
        setTours((current) => current.map((tour) => tour.id === result.data.id ? result.data : tour));
        const group = getTourFlightGroups(result.data).find((item) => item.id === selectedTour.flightGroupId);
        setSelectedTour(group ? getFlightGroupView(result.data, group) : result.data);
      }

      if (result.emailSent) {
        const emailTime = new Date(result.emailSent.timestamp).toLocaleTimeString();
        toast.success(`Email sent to ${result.emailSent.recipientCount} recipient(s) at ${emailTime}`, {
          description: `From: ${result.emailSent.senderName} - Guest schedule updated`,
        });
      } else {
        toast.success("Schedule saved successfully!");
      }

      setPendingScheduleData(null);
      setIsEditMode(false);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : "Failed to save schedule";
      toast.error(errorMessage);
    } finally {
      setIsSaving(false);
    }
  };

  const handleEditSchedule = () => {
    setHotelStays(dayItinerary.slice(0, -1).map((day) => ({
      date: day.date,
      hotel: day.hotelStay === "-" ? "" : day.hotelStay,
    })));
    setIsEditMode(true);
    toast.success("Schedule is now editable");
  };

  const collectNotesFromSchedule = (): string[] => {
    if (!selectedTour || !schedules[selectedTour.id]) return [];

    const notes: string[] = [];
    const schedule = schedules[selectedTour.id];

    Object.values(schedule).forEach((dayData: any) => {
      // Collect day notes
      if (dayData.note && dayData.note.trim()) {
        notes.push(dayData.note);
      }
      Object.values(dayData.periodNotes || {}).forEach((note: any) => {
        if (typeof note === "string" && note.trim()) notes.push(note);
      });

      // Collect activity notes from all columns
      [...(dayData.plannedActivities || []), ...(dayData.arrivalActivities || []), ...(dayData.hotelActivities || [])].forEach(
        (activity: any) => {
          if (activity.notes && activity.notes.trim()) {
            notes.push(activity.notes);
          }
        }
      );
    });

    return [...new Set(notes)]; // Remove duplicates
  };

  const translateNotes = async (notes: string[], targetLanguage: "zh" | "ja"): Promise<{ [key: string]: string }> => {
    const translations: { [key: string]: string } = {};

    if (notes.length === 0) return translations;

    try {
      for (const note of notes) {
        try {
          const response = await fetch("/api/translate", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text: note, targetLanguage }),
          });

          if (response.ok) {
            const data = await response.json();
            translations[note] = data.translated || note;
          } else {
            translations[note] = note;
          }
        } catch {
          translations[note] = note;
        }
      }
    } catch (error) {
      console.error("Error translating notes:", error);
    }

    return translations;
  };

  const handleManageFlightGroups = () => {
    if (!selectedTour) return;
    const parentTour = tours.find((tour) => tour.id === selectedTour.id) || selectedTour;
    setFlightGroupsDraft(getTourFlightGroups(parentTour));
    setFlightGroupsDialogOpen(true);
  };

  const handleSaveFlightGroups = async () => {
    if (!selectedTour) return;
    setSavingFlightGroups(true);
    try {
      const sessionToken = localStorage.getItem("sessionToken");
      const headers: HeadersInit = { "Content-Type": "application/json" };
      if (sessionToken) headers["Authorization"] = `Bearer ${sessionToken}`;

      const response = await fetch(`/api/tours/${selectedTour.id}/flight-groups`, {
        method: "PUT",
        headers,
        body: JSON.stringify({ groups: flightGroupsDraft }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Failed to save flight groups");

      setTours((previous) => previous.map((tour) => tour.id === result.id ? result : tour));
      const selectedGroup = getTourFlightGroups(result).find((group) => group.id === selectedTour.flightGroupId);
      setSelectedTour(selectedGroup ? getFlightGroupView(result, selectedGroup) : getFlightGroupView(result, getTourFlightGroups(result)[0]));
      setFlightGroupsDraft([]);
      setFlightGroupsDialogOpen(false);
      toast.success("Flight groups saved. Activities remain shared across the tour.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save flight groups");
    } finally {
      setSavingFlightGroups(false);
    }
  };

  const handlePrint = () => {
    setShowPrintLanguageDialog(true);
  };

  const handlePrintMealVouchers = (tourToPrint: Tour | null = selectedTour) => {
    if (!tourToPrint) return;

    const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      "\"": "&quot;",
      "'": "&#39;",
    })[character] || character);
    const parentTour = tours.find((tour) => tour.id === tourToPrint.id) || tourToPrint;
    const purchases = getTourVoucherPurchases(parentTour);
    if (mealVoucherCardCount(purchases) === 0) {
      toast.info("No paid meal voucher codes are saved in DNR for this tour.");
      return;
    }
    const printWindow = window.open("", "", "width=900,height=700");
    if (!printWindow) {
      toast.error("Failed to open print window");
      return;
    }

    const guestName = escapeHtml(parentTour.leader || parentTour.name);
    const invoice = escapeHtml(parentTour.invoice || parentTour.group_id || "VOUCHER");
    const parentTourIndex = tours.findIndex((tour) => tour.id === parentTour.id);
    const previousVoucherCount = tours.slice(0, Math.max(0, parentTourIndex)).reduce(
      (total, tour) => total + mealVoucherCardCount(getTourVoucherPurchases(tour)),
      0,
    );
    const voucherIssues = getMealVoucherIssues(purchases, getTourMealVoucherDates(parentTour), {
      start: getTourFirstArrivalDate(parentTour),
      end: getTourScheduleEndDate(parentTour),
    });
    const vouchers = voucherIssues.map(({ meal, code, validDate }, index) => {
      const effectiveDate = escapeHtml(validDate);
      const voucherNumber = String(previousVoucherCount + index + 1);
      const mealTime = meal === "Breakfast" ? "8:00 AM – 11:00 AM" : "5:00 PM – 8:00 PM";
      const chinese = meal === "Breakfast" ? "早餐" : "晚餐";
      const voucherClass = meal === "Breakfast" ? "breakfast" : "supper";
      return `
        <article class="voucher ${voucherClass}">
          <header class="voucher-header">
            <div class="brand-lockup"><img class="brand-logo" src="https://cdn.builder.io/api/v1/image/assets%2F009a270434b94ee6bd377e5857c4f325%2Fe258920ba0ea4a8e95e9472be8b9c602?format=webp&width=800" alt="Jiguang Tour Logo" /><span class="brand-divider"></span><small>DINING PASS · ${code}</small></div>
            <div class="voucher-number"><small>VOUCHER</small><strong>${voucherNumber}</strong></div>
          </header>
          <section class="meal-banner">
            <div><small>MEAL VOUCHER · 餐券</small><h1>${meal}</h1><span class="meal-chinese">${chinese}</span></div>
            <div class="service-time">${mealTime}</div>
          </section>
          <section class="voucher-details">
            <div><small>VALID DATE</small><strong>${effectiveDate || "—"}</strong></div>
            <div class="restaurant"><small>RESTAURANT</small><strong>Red Apple Restaurant</strong><span>Discovery Inn · 4701 Franklin Ave</span></div>
          </section>
          <footer class="voucher-footer"><strong>${guestName}</strong><span>One serving</span></footer>
        </article>
      `;
    }).join("");

    printWindow.document.write(`
      <!doctype html>
      <html>
        <head>
          <meta charset="UTF-8" />
          <title>Meal Vouchers - ${invoice}</title>
          <style>
            @page { size: A4 portrait; margin: 10mm; }
            * { box-sizing: border-box; }
            body { width: 100%; margin: 0; color: #182b3c; font-family: Arial, sans-serif; }
            .voucher-grid { display: grid; width: 100%; max-width: 100%; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 5mm 4mm; }
            .voucher { width: 100%; height: 53mm; overflow: hidden; border: .4mm dashed #82919c; background: #fff; break-inside: avoid; page-break-inside: avoid; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            .voucher-header { display: flex; height: 12mm; align-items: center; justify-content: space-between; padding: 2mm 3mm; background: #fff; color: #17324a; border-bottom: 1px solid #d3dde5; }
            .brand-lockup { display: flex; align-items: center; gap: 2mm; }
            .brand-logo { display: block; width: 29mm; height: 8mm; object-fit: contain; object-position: left center; }
            .brand-divider { width: 1px; height: 7mm; background: #d3dde5; }
            .brand-lockup small { color: #58717e; font-size: 5.5pt; font-weight: 700; letter-spacing: .8px; }
            .voucher-number { text-align: right; }
            .voucher-number small { display: block; color: #58717e; font-size: 5.5pt; letter-spacing: 1px; }
            .voucher-number strong { display: block; margin-top: .5mm; color: #17324a; font-size: 9pt; }
            .meal-banner { display: flex; min-height: 20mm; align-items: center; justify-content: space-between; padding: 2.5mm 3mm; background: #e8f3f2; border-bottom: 1px solid #d5e6e4; }
            .supper .meal-banner { background: #f8f0df; border-bottom-color: #eadcbc; }
            .meal-banner small, .voucher-details small { color: #58717e; font-size: 5.5pt; font-weight: 700; letter-spacing: .8px; }
            .meal-banner h1 { display: inline-block; margin: 1mm 2mm 0 0; color: #146b67; font-size: 17pt; line-height: 1; }
            .supper .meal-banner h1 { color: #9a641e; }
            .meal-chinese { color: #536975; font-size: 9pt; font-weight: 700; }
            .service-time { padding: 1.5mm 2mm; border: 1px solid #c5dfdb; border-radius: 2mm; color: #175b58; font-size: 7pt; font-weight: 700; white-space: nowrap; }
            .supper .service-time { border-color: #e8d6b3; color: #835719; }
            .voucher-details { display: grid; grid-template-columns: .8fr 1.5fr; gap: 2mm; padding: 2.5mm 3mm; }
            .voucher-details > div { display: flex; flex-direction: column; gap: 1mm; }
            .voucher-details strong { font-size: 7.5pt; }
            .restaurant span { color: #647987; font-size: 6pt; }
            .voucher-footer { display: flex; justify-content: space-between; gap: 2mm; margin: 0 3mm; padding-top: 1.5mm; border-top: 1px solid #e0e7eb; font-size: 6pt; }
            .voucher-footer span { color: #607480; text-align: right; }
            @media screen { body { padding: 12px; background: #eef2f5; } .voucher { box-shadow: 0 2px 6px #17324a1c; } }
          </style>
        </head>
        <body><main class="voucher-grid">${vouchers}</main></body>
      </html>
    `);
    printWindow.document.close();
    setTimeout(() => printWindow.print(), 250);
  };

  const handlePrintWithLanguage = async (language: LanguageOption) => {
    const tableElement = document.querySelector("table");
    if (!tableElement) {
      toast.error("Table not found");
      return;
    }

    if (!selectedTour) {
      toast.error("Guest information not found");
      return;
    }

    const printWindow = window.open("", "", "width=900,height=600");
    if (!printWindow) {
      toast.error("Failed to open print window");
      return;
    }

    // Collect and translate notes if needed
    let noteTranslations: { [key: string]: string } = {};
    if (language !== "en") {
      const targetLanguage = language === "en-zh" ? "zh" : "ja";
      const notes = collectNotesFromSchedule();
      if (notes.length > 0) {
        noteTranslations = await translateNotes(notes, targetLanguage);
      }
    }

    // Clone and clean up the table for printing
    const tableClone = tableElement.cloneNode(true) as HTMLTableElement;
    const noteCells = tableClone.querySelectorAll("td");
    noteCells.forEach((cell) => {
      const noteElement = cell.querySelector("div");
      if (noteElement && noteElement.textContent?.includes("+ Note") && !noteElement.querySelector(".whitespace-pre-wrap")) {
        cell.innerHTML = "";
      }
    });

    // Translate table headers
    const headers = tableClone.querySelectorAll("th");
    headers.forEach((header) => {
      const originalText = header.textContent?.trim();
      if (originalText) {
        header.textContent = getTranslatedText(originalText, language);
      }
    });

    // Translate all text in table cells
    const cells = tableClone.querySelectorAll("td");
    cells.forEach((cell) => {
      // Translate day labels (first column)
      const dayLabel = cell.querySelector("div.whitespace-normal");
      if (dayLabel && dayLabel.textContent) {
        const originalDay = dayLabel.textContent.trim();
        if (DAY_TRANSLATIONS[originalDay]) {
          dayLabel.textContent = getTranslatedText(originalDay, language);
        }
      }

      // Translate activity names
      const activityNameElements = cell.querySelectorAll("div.font-semibold");
      activityNameElements.forEach((elem) => {
        const originalText = elem.textContent?.trim();
        if (originalText) {
          elem.textContent = getTranslatedText(originalText, language);
        }
      });

      // Translate italic text (like *Free activity messages)
      const italicElements = cell.querySelectorAll("div.italic");
      italicElements.forEach((elem) => {
        const originalText = elem.textContent?.trim();
        if (originalText) {
          const translated = getTranslatedText(originalText, language);
          if (translated !== originalText) {
            elem.textContent = translated;
          }
        }
      });

      // Translate regular text (arrival info, hotel info)
      const textDivs = cell.querySelectorAll("div.whitespace-normal.text-justify, div.text-justify");
      textDivs.forEach((elem) => {
        const originalText = elem.textContent?.trim();
        if (originalText) {
          const translated = getTranslatedText(originalText, language);
          if (translated !== originalText) {
            elem.textContent = translated;
          }
        }
      });

      // Translate text nodes that contain messages
      const allDivs = cell.querySelectorAll("div");
      allDivs.forEach((elem) => {
        if (elem.childNodes.length === 1 && elem.childNodes[0].nodeType === 3) {
          const originalText = elem.textContent?.trim();
          if (originalText) {
            const translated = getTranslatedText(originalText, language);
            if (translated !== originalText) {
              elem.textContent = translated;
            }
          }
        }
      });

      // Translate custom notes if language is not English
      if (language !== "en") {
        const allTextDivs = cell.querySelectorAll("div");
        allTextDivs.forEach((elem) => {
          const text = elem.textContent?.trim();
          if (text) {
            // Handle "Note: ..." format
            if (text.startsWith("Note: ")) {
              const noteText = text.replace("Note: ", "");
              if (noteTranslations[noteText]) {
                const translated = noteTranslations[noteText];
                if (language === "en-zh") {
                  elem.textContent = `Note: ${noteText} / ${translated}`;
                } else if (language === "en-ja") {
                  elem.textContent = `Note: ${noteText} / ${translated}`;
                }
              }
            } else if (noteTranslations[text]) {
              // Handle direct note text (for day notes, etc.)
              const translated = noteTranslations[text];
              if (language === "en-zh") {
                elem.textContent = `${text} / ${translated}`;
              } else if (language === "en-ja") {
                elem.textContent = `${text} / ${translated}`;
              }
            }
          }
        });
      }
    });

    // Translate day labels in first column
    const dayColumns = tableClone.querySelectorAll("td:first-child");
    dayColumns.forEach((col) => {
      const dayText = col.textContent?.trim();
      if (dayText && DAY_TRANSLATIONS[dayText]) {
        col.textContent = getTranslatedText(dayText, language);
      }
    });

    const guestName = selectedTour.name.replace(/\s*\(\d+\)\s*$/, "");
    const welcomeText = getTranslatedText("WELCOME TO YOUR ARCTIC ADVENTURE", language);
    const itineraryText = getTranslatedText("Your Itinerary", language);
    const printItinerary = generateDayItinerary(selectedTour);
    const arrivalDetails = extractDateAndTime(selectedTour.arrival);
    const departureDetails = extractDateAndTime(selectedTour.departure);
    const formatFlight = (details: FlightDetails) => [details.date, details.time, details.flight].filter(Boolean).join(" · ") || "Not set";
    const accommodationSummary = [...new Set(printItinerary.map((day) => day.hotelStay.trim()).filter((hotel) => hotel && hotel !== "-"))].join(" · ") || selectedTour.accommodation || "Not set";
    const footerText = getTranslatedText(
      "Welcome to the Arctic! We look forward to making your stay unforgettable with authentic experiences and warm hospitality.",
      language
    );
    const welcomePolicyTexts = [
      "Please pay attention at pickup to avoid missing your ride or boarding the wrong vehicle.",
      "JGT has the final decision on itinerary changes and aurora-viewing arrangements.",
      "JGT retains the right to use photos taken by JGT for guest downloads or promotional purposes.",
      "Suggested gratuity is $15 per guest per day and is collected on the final night of the tour.",
    ];
    const welcomePoliciesHtml = `<section class="welcome-policies"><h2>${escapeHtml(getTranslatedText("Important Policies", language))}</h2><ul>${welcomePolicyTexts.map((policy) => `<li>${escapeHtml(getTranslatedText(policy, language))}</li>`).join("")}</ul></section>`;

    const leaderName = selectedTour.leader?.trim() || guestName;
    const memberNames = parseMemberNames(selectedTour.members).map(formatMemberFullName);
    const guestNameHTML = `
      <div class="guest-title">${escapeHtml(leaderName)}</div>
      ${memberNames.length ? `<div class="member-list">${memberNames.map(escapeHtml).join(" · ")}</div>` : ""}
    `;
    const tripOverviewHtml = `
      <section class="trip-overview" aria-label="Trip details">
        <div class="trip-fact"><span>${escapeHtml(getTranslatedText("Arrival", language))}</span><strong>${escapeHtml(formatFlight(arrivalDetails))}</strong></div>
        <div class="trip-fact"><span>${escapeHtml(getTranslatedText("Departure", language))}</span><strong>${escapeHtml(formatFlight(departureDetails))}</strong></div>
        <div class="trip-fact"><span>${escapeHtml(getTranslatedText("Guests", language))}</span><strong>${escapeHtml(String(selectedTour.totalPax ?? selectedTour.pax))}</strong></div>
        <div class="trip-fact"><span>${escapeHtml(getTranslatedText("Accommodation", language))}</span><strong>${escapeHtml(accommodationSummary)}</strong></div>
        <div class="trip-fact"><span>${escapeHtml(getTranslatedText("Booking reference", language))}</span><strong>${escapeHtml(selectedTour.invoice || "—")}</strong></div>
      </section>
    `;

    const htmlContent = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>Guest Arrival Schedule</title>
          <meta charset="UTF-8">
          <style>
            @page {
              size: 297mm 210mm;
              margin: 5mm;
            }
            * {
              margin: 0;
              padding: 0;
              -webkit-print-color-adjust: exact;
              color-adjust: exact;
              print-color-adjust: exact;
            }
            body {
              font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
              background-color: #f8f8f8;
              position: relative;
              -webkit-print-color-adjust: exact;
              color-adjust: exact;
              print-color-adjust: exact;
            }
            .branding-header {
              background: #ffffff;
              color: #333333;
              padding: 30px;
              margin-bottom: 20px;
              margin-top: -110px;
              border-radius: 0;
              box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
              position: relative;
              overflow: visible;
              border: 1px solid #e0e0e0;
              min-height: auto;
              display: flex;
              flex-direction: row;
              align-items: center;
              justify-content: center;
              -webkit-print-color-adjust: exact;
              color-adjust: exact;
              print-color-adjust: exact;
            }
            .welcome-header {
              background: #ffffff;
              color: #333333;
              padding: 40px;
              margin-bottom: 20px;
              margin-top: -150px;
              border-radius: 0;
              box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
              position: relative;
              overflow: visible;
              border: 1px solid #e0e0e0;
              border-left: 6px solid #2da578;
              min-height: auto;
              display: flex;
              flex-direction: column;
              align-items: center;
              justify-content: center;
              z-index: 10;
              -webkit-print-color-adjust: exact;
              color-adjust: exact;
              print-color-adjust: exact;
            }
            .header-content {
              position: relative;
              z-index: 1;
            }
            .welcome-text {
              font-size: 14px;
              opacity: 1;
              margin-bottom: 10px;
              letter-spacing: 1px;
              color: #666666;
            }
            .guest-title {
              font-size: 64px;
              font-weight: 700;
              margin-bottom: 20px;
              text-shadow: none;
              text-align: center;
              color: #1a1a1a;
            }
            .guest-info {
              display: none;
            }
            .info-item {
              background: rgba(255, 255, 255, 0.15);
              padding: 12px;
              border-radius: 6px;
              backdrop-filter: blur(10px);
              -webkit-print-color-adjust: exact;
              color-adjust: exact;
              print-color-adjust: exact;
            }
            .info-label {
              font-weight: 600;
              font-size: 11px;
              color: rgba(255, 255, 255, 0.85);
              margin-bottom: 5px;
              text-transform: uppercase;
              letter-spacing: 0.5px;
            }
            .info-value {
              font-size: 16px;
              font-weight: 700;
              color: white;
            }
            .booked-activities {
              margin: 0 30px 22px;
              padding: 16px 20px;
              border: 1px solid #bae6fd;
              border-radius: 8px;
              background: #f0f9ff;
              color: #0f172a;
              break-inside: avoid;
              page-break-inside: avoid;
            }
            .booked-activities h2 {
              margin: 0 0 10px;
              font-size: 16px;
            }
            .booked-activity-group {
              display: inline-block;
              min-width: 45%;
              margin: 4px 12px 4px 0;
              vertical-align: top;
            }
            .booked-activity-group ul {
              margin: 5px 0 0;
              padding-left: 20px;
            }
            .reservation-note {
              margin: 0 30px 22px;
              padding: 14px 18px;
              border: 1px solid #bae6fd;
              border-left: 4px solid #0284c7;
              border-radius: 8px;
              background: #f0f9ff;
              color: #0f172a;
              white-space: pre-wrap;
              break-inside: avoid;
              page-break-inside: avoid;
            }
            .reservation-note h2 { margin: 0 0 6px; font-size: 14px; }
            .reservation-note p { margin: 0; line-height: 1.45; }
            .schedule-section {
              margin: 30px;
              margin-top: 0;
              -webkit-print-color-adjust: exact;
              color-adjust: exact;
              print-color-adjust: exact;
            }
            .section-title {
              font-size: 18px;
              font-weight: 700;
              color: #1a1a1a;
              margin-bottom: 15px;
              padding-bottom: 10px;
              border-bottom: 3px solid #cccccc;
              display: inline-block;
              -webkit-print-color-adjust: exact;
              color-adjust: exact;
              print-color-adjust: exact;
            }
            table {
              width: 100%;
              border-collapse: collapse;
              margin-top: 15px;
              box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
              -webkit-print-color-adjust: exact;
              color-adjust: exact;
              print-color-adjust: exact;
            }
            th {
              background: #f5f5f5;
              color: #1a1a1a;
              padding: 14px;
              text-align: left;
              font-weight: 700;
              font-size: 12px;
              letter-spacing: 0.5px;
              border: 1px solid #e0e0e0;
              border-bottom: 2px solid #2da578;
              -webkit-print-color-adjust: exact;
              color-adjust: exact;
              print-color-adjust: exact;
            }
            td {
              padding: 12px 14px;
              border: 1px solid #d1d5db;
              font-size: 12px;
              color: #333333;
              -webkit-print-color-adjust: exact;
              color-adjust: exact;
              print-color-adjust: exact;
            }
            td .space-y-2 > * + * {
              margin-top: 8px;
            }
            td .rounded.border.bg-gray-50,
            td .rounded.border.bg-green-50,
            td .rounded.border.bg-amber-50 {
              display: block;
              padding: 8px;
              margin: 4px 0;
              border-width: 1px;
              border-style: solid;
              border-radius: 6px;
              break-inside: avoid;
              page-break-inside: avoid;
              -webkit-print-color-adjust: exact;
              color-adjust: exact;
              print-color-adjust: exact;
            }
            td .rounded.border.bg-gray-50 {
              border-color: #d1d5db;
              background-color: #f9fafb;
            }
            td .rounded.border.bg-green-50 {
              border-color: #bbf7d0;
              background-color: #f0fdf4;
            }
            td .rounded.border.bg-amber-50 {
              border-color: #fde68a;
              background-color: #fffbeb;
            }
            tbody tr:nth-child(odd) {
              background-color: #ffffff;
              border-bottom: 1px solid #e0e0e0;
              -webkit-print-color-adjust: exact;
              color-adjust: exact;
              print-color-adjust: exact;
            }
            tbody tr:nth-child(even) {
              background-color: #fafafa;
              border-bottom: 1px solid #e0e0e0;
              -webkit-print-color-adjust: exact;
              color-adjust: exact;
              print-color-adjust: exact;
            }
            tbody tr:hover {
              background-color: #f5f5f5;
              border-bottom: 1px solid #e0e0e0;
              -webkit-print-color-adjust: exact;
              color-adjust: exact;
              print-color-adjust: exact;
            }
            .activity-box {
              background: #f9f9f9;
              border-left: 4px solid #cccccc;
              padding: 8px;
              margin: 4px 0;
              border-radius: 0;
            }
            .activity-name {
              font-weight: 700;
              color: #1a1a1a;
              margin-bottom: 3px;
            }
            .activity-timing {
              color: #555;
              font-size: 11px;
            }
            .footer {
              margin-top: 40px;
              text-align: center;
              padding: 20px;
              background: #ffffff;
              border-radius: 0;
              border-top: 1px solid #e0e0e0;
              color: #666666;
              font-size: 12px;
              font-style: italic;
              -webkit-print-color-adjust: exact;
              color-adjust: exact;
              print-color-adjust: exact;
            }
            .logo-section {
              position: relative;
              top: auto;
              left: auto;
              display: flex;
              flex-direction: column;
              align-items: center;
              justify-content: flex-start;
              gap: 0;
              z-index: 10;
              background: transparent;
              padding: 0;
              border-radius: 0;
              box-shadow: none;
              border: none;
              margin-bottom: 0;
              margin-top: 0;
              -webkit-print-color-adjust: exact;
              color-adjust: exact;
              print-color-adjust: exact;
            }
            .logo-image {
              width: 350px;
              height: 350px;
              object-fit: contain;
              flex-shrink: 0;
              margin-bottom: 0;
              -webkit-print-color-adjust: exact;
              color-adjust: exact;
              print-color-adjust: exact;
            }
            .company-name {
              display: none;
            }
            .qr-codes-section {
              position: relative;
              top: auto;
              right: auto;
              display: flex;
              flex-direction: row;
              align-items: center;
              justify-content: flex-end;
              gap: 15px;
              z-index: 10;
              background: transparent;
              padding: 0;
              border-radius: 0;
              box-shadow: none;
              border: none;
              margin-bottom: 0;
              margin-top: 0;
              flex-wrap: nowrap;
              -webkit-print-color-adjust: exact;
              color-adjust: exact;
              print-color-adjust: exact;
            }
            .qr-code-image {
              width: 100px;
              height: 100px;
              object-fit: contain;
              flex-shrink: 0;
              -webkit-print-color-adjust: exact;
              color-adjust: exact;
              print-color-adjust: exact;
            }
            .logo-and-qr-wrapper {
              display: flex;
              justify-content: space-between;
              align-items: center;
              gap: 40px;
              margin-bottom: 0;
              margin-top: 0;
              width: 100%;
              flex-wrap: nowrap;
              padding: 0;
              border: none;
              -webkit-print-color-adjust: exact;
              color-adjust: exact;
              print-color-adjust: exact;
            }
            .welcome-policies {
              margin: 5mm 0 0;
              padding: 3mm 4mm;
              border: 1px solid #d1d5db;
              background: #f9fafb;
              color: #333;
              break-inside: avoid;
              page-break-inside: avoid;
            }
            .welcome-policies h2 {
              margin: 0 0 1.5mm;
              color: #1a1a1a;
              font-size: 9pt;
            }
            .welcome-policies ul {
              display: grid;
              grid-template-columns: 1fr 1fr;
              column-gap: 8mm;
              row-gap: 1mm;
              padding-left: 4mm;
            }
            .welcome-policies li {
              font-size: 7.5pt;
              line-height: 1.25;
            }
            @media print {
              html, body { width: 100%; margin: 0; background: #fff; }
              body { font-size: 8pt; }
              .branding-header { margin: 0 0 2mm; padding: 0; border: 0; box-shadow: none; min-height: 0; }
              .logo-image { width: 32mm; height: 16mm; }
              .qr-codes-section { gap: 3mm; }
              .qr-code-image { width: 13mm; height: 13mm; }
              .welcome-header { margin: 0 0 2mm; padding: 0 0 2mm; min-height: 0; border: 0; border-bottom: 1px solid #d7e2ec; box-shadow: none; }
              .welcome-text { margin-bottom: 1mm; font-size: 8pt; }
              .guest-title { margin-bottom: 0; font-size: 22pt; line-height: 1.05; }
              .member-list { margin-top: 1mm; color: #52677c; font-size: 8pt; }
              .trip-overview { display: grid; grid-template-columns: 1.15fr 1.15fr .45fr 1.5fr .75fr; gap: 2mm; margin: 0 0 3mm; }
              .trip-fact { min-width: 0; padding: 2mm 2.5mm; border: 1px solid #d7e2ec; border-radius: 2mm; background: #f5f9fc; break-inside: avoid; }
              .trip-fact span { display: block; margin-bottom: 1mm; color: #52677c; font-size: 6.5pt; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; }
              .trip-fact strong { display: block; overflow-wrap: anywhere; color: #142d46; font-size: 8pt; line-height: 1.2; }
              .schedule-section { margin: 0; }
              .section-title { margin-bottom: 1.5mm; padding-bottom: 1mm; border-bottom: 1px solid #b8cad8; color: #142d46; font-size: 11pt; }
              table { width: 100%; margin: 0; table-layout: fixed; box-shadow: none; }
              th { padding: 1.5mm; background: #142d46; color: #fff; font-size: 7.5pt; }
              td { padding: 1.5mm; color: #20384e; font-size: 7.5pt; line-height: 1.2; vertical-align: top; }
              th:first-child, td:first-child { width: 12%; }
              th:nth-child(2), td:nth-child(2), th:nth-child(3), td:nth-child(3), th:nth-child(4), td:nth-child(4) { width: 17%; }
              th:nth-child(5), td:nth-child(5) { width: 20%; }
              th:nth-child(6), td:nth-child(6) { width: 17%; }
              td .rounded.border.bg-gray-50, td .rounded.border.bg-green-50, td .rounded.border.bg-amber-50 { padding: 1mm; margin: .5mm 0; }
              .activity-box { padding: 1mm; margin: .5mm 0; }
              .activity-name { margin-bottom: .5mm; color: #142d46; font-size: 8pt; }
              .activity-timing { color: #334e68; font-size: 7pt; }
              .footer { margin: 2mm 0 0; padding: 1.5mm 0 0; font-size: 7pt; }
              .welcome-policies { margin-top: 2mm; padding: 2mm 3mm; background: #f5f9fc; }
              .welcome-policies h2 { font-size: 8pt; }
              .welcome-policies li { font-size: 7.2pt; line-height: 1.2; }
              tr, .activity-box, .trip-fact, .welcome-policies { break-inside: avoid; page-break-inside: avoid; }
            }
          </style>
        </head>
        <body>
          <div class="branding-header">
            <div class="logo-and-qr-wrapper">
              <div class="logo-section">
                <img src="https://cdn.builder.io/api/v1/image/assets%2F009a270434b94ee6bd377e5857c4f325%2Fe258920ba0ea4a8e95e9472be8b9c602?format=webp&width=800" alt="Jiguang Tour Logo" class="logo-image" />
              </div>
              <div class="qr-codes-section">
                <img src="https://cdn.builder.io/api/v1/image/assets%2F009a270434b94ee6bd377e5857c4f325%2F53041013df304a4c9d8f2ba023b52f25?format=webp&width=800" alt="QR Code 1" class="qr-code-image" />
                <img src="https://cdn.builder.io/api/v1/image/assets%2F009a270434b94ee6bd377e5857c4f325%2F6aae87c3960148d783c72776545a5054?format=webp&width=800" alt="QR Code 2" class="qr-code-image" />
                <img src="https://cdn.builder.io/api/v1/image/assets%2F009a270434b94ee6bd377e5857c4f325%2F4371583341114a53aa318828afcc3ed2?format=webp&width=800" alt="QR Code 3" class="qr-code-image" />
              </div>
            </div>
          </div>
          <div class="welcome-header">
            <div class="header-content" style="display: flex; flex-direction: column; align-items: center; width: 100%;">
              <div class="welcome-text">${welcomeText}</div>
              ${guestNameHTML}
              <div class="guest-info">
                <div class="info-item">
                  <div class="info-label">Invoice</div>
                  <div class="info-value">${selectedTour.invoice}</div>
                </div>
                <div class="info-item">
                  <div class="info-label">Pax</div>
                  <div class="info-value">${selectedTour.pax}</div>
                </div>
                <div class="info-item">
                  <div class="info-label">Language</div>
                  <div class="info-value">${selectedTour.language}</div>
                </div>
                <div class="info-item">
                  <div class="info-label">Group</div>
                  <div class="info-value">${selectedTour.group_id}</div>
                </div>
              </div>
            </div>
          </div>
          ${tripOverviewHtml}
          <div class="schedule-section">
            <div class="section-title">${itineraryText}</div>
            ${tableClone.outerHTML}
          </div>
          <div class="footer">
            ${footerText}
          </div>
          ${welcomePoliciesHtml}
        </body>
      </html>
    `;

    printWindow.document.write(htmlContent);
    printWindow.document.close();
    printWindow.print();
  };

  const dayItinerary = selectedTour ? generateDayItinerary(selectedTour) : [];
  const selectedActivityDay = dayItinerary.find((day) => day.scheduleDayIndex === selectedDayForActivity);
  const bookedActivities = selectedTour ? getTourBookedActivities(selectedTour) : { included: [], added: [] };
  const connectedGroupPeerItineraries = connectedGroupActivitySummaries
    .filter(({ tour }) => tour.id !== selectedParentTour?.id)
    .map(({ tour, booked }) => {
      const scheduledEntries = generateDayItinerary(tour).flatMap((day) => [
        ...day.arrivalActivities,
        ...day.plannedActivities,
        ...day.hotelActivities,
      ].map((activity) => ({
        name: activity.name,
        day: day.day,
        date: day.date,
        timings: activity.timings.filter(Boolean),
      })));
      const bookedNames = [...new Set([...booked.included, ...booked.added])]
        .filter((name) => !/^(?:winter\s+gears?|(?:MP|B|Y)\s*-\s)/i.test(name.trim()));

      return {
        tour,
        booked,
        entries: bookedNames.flatMap((name) => {
          const matchingEntries = scheduledEntries.filter(
            (entry) => normalizeActivityName(entry.name) === normalizeActivityName(name),
          );
          return matchingEntries.length
            ? matchingEntries.map((entry) => ({ ...entry, name }))
            : [{ name, day: "Not scheduled", date: "", timings: [] }];
        }),
      };
    });
  const selectedFlightGroups = selectedParentTour ? getTourFlightGroups(selectedParentTour) : [];

  const handleExportExcel = async () => {
    if (!selectedTour) return;

    const XLSX = await import("xlsx");
    const leaderNameParts = (selectedTour.leader || selectedTour.name || "").trim().split(/\s+/);
    const guestInfo = [
      ["Guest Arrival Information"],
      ["Guest Name", (selectedTour.leader || selectedTour.name || "").toUpperCase()],
      ["Leader First Name", (selectedTour.leader_first_name || leaderNameParts[0] || "").toUpperCase()],
      ["Leader Last Name", (selectedTour.leader_last_name || leaderNameParts.slice(1).join(" ")).toUpperCase()],
      ["Invoice", selectedTour.invoice],
      ["Pax", selectedTour.pax],
      ["Language", selectedTour.language],
      ["Group ID", selectedTour.group_id],
      ["Connected tours", connectedGroupPeerItineraries.map(({ tour, booked, entries }) => `${tour.leader || tour.name} — ${tour.invoice}; ${getTourPackageLabel(booked.packageId)}; package activities: ${booked.included.join(", ") || "None recorded"}; additional: ${booked.added.join(", ") || "None recorded"}; scheduled: ${entries.map((entry) => `${entry.name} — ${entry.day} (${entry.date || "Date not set"}) ${entry.timings.join(", ") || "Time not set"}`).join("; ") || "None scheduled"}`).join("\n")],
      ["Arrival", selectedTour.arrival],
      ["Departure", selectedTour.departure],
      ["Hotel Stays", dayItinerary.filter((day) => day.hotelStay !== "-").map((day) => `${day.date}: ${day.hotelStay}`).join("; ") || selectedTour.accommodation],
      ["Package Activities", bookedActivities.included.join(", ")],
      ["Additional Activities", bookedActivities.added.join(", ")],
      ["Reservation Note", selectedTour.remarks || ""],
      ["Members", parseMemberNames(selectedTour.members).map(formatMemberFullName).join(", ")],
    ];
    const infoSheet = XLSX.utils.aoa_to_sheet(guestInfo);
    infoSheet["!cols"] = [{ wch: 24 }, { wch: 52 }];

    const itineraryRows = dayItinerary.map((day) => {
      const formatActivities = (activities: Activity[]) => activities
        .map((activity) => [
          activity.name,
          activity.timings.filter(Boolean).join(", "),
          `Participants: ${getActivityParticipantCount(activity)} / ${selectedTour.totalPax ?? selectedTour.pax}`,
          activity.notes ? `Note: ${activity.notes}` : "",
        ].filter(Boolean).join(" — "))
        .join("\n");

      const detailsByPeriod = PERIODS.map((period) => {
        const flightDetails = [
          day.arrivalPeriod === period && day.arrivalInfo !== "-" ? `Arrival: ${day.arrivalInfo}` : "",
          day.departurePeriod === period && day.departureInfo ? `Departure: ${day.departureInfo} ${day.departureGearInfo || ""}`.trim() : "",
          day.periodNotes[period] ? `Note: ${day.periodNotes[period]}` : "",
        ].filter(Boolean);
        return [...flightDetails, ...getActivityEntriesForPeriod(day, period).map(({ activity }) => formatActivities([activity]))].join("\n");
      });

      return [
        day.day,
        day.date,
        ...detailsByPeriod,
        day.hotelStay,
        day.note,
      ];
    });
    const itineraryHeaders = ["Day", "Date", "Morning", "Afternoon", "Night", "Hotel Stay", "Day Notes"];
    const itinerarySheet = XLSX.utils.aoa_to_sheet([itineraryHeaders, ...itineraryRows]);
    itinerarySheet["!autofilter"] = { ref: itinerarySheet["!ref"] || "A1" };
    itinerarySheet["!cols"] = [
      { wch: 18 }, { wch: 14 }, { wch: 40 }, { wch: 40 }, { wch: 40 }, { wch: 32 }, { wch: 36 },
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, infoSheet, "Guest Info");
    XLSX.utils.book_append_sheet(workbook, itinerarySheet, "Itinerary");
    const invoice = selectedTour.invoice.replace(/[^a-zA-Z0-9_-]/g, "_");
    XLSX.writeFile(workbook, `guest-arrival-${invoice}.xlsx`);
    toast.success("Guest Arrival Excel workbook downloaded.");
  };

  return (
    <div className="welcome-sheet min-h-screen bg-slate-50 px-3 py-4 sm:px-6 sm:py-6">
      <style>{`
        body:has(.welcome-sheet) { background: #f2f6fa; }
        .welcome-sheet { color: #14263d; background: radial-gradient(ellipse at 10% 0%, rgba(186, 230, 253, .3), transparent 34%), #f2f6fa; }
        .welcome-sheet .welcome-header, .welcome-sheet .welcome-search, .welcome-sheet .welcome-content { border-color: #d8e2ec; box-shadow: 0 12px 32px rgba(18, 38, 61, .055); }
        .welcome-sheet .welcome-header { border: 1px solid #d8e2ec; border-radius: 18px; background: rgba(255,255,255,.96); padding: 14px 18px; }
        .welcome-sheet .welcome-search { border-radius: 18px; }
        .welcome-sheet .welcome-content { border-radius: 20px; }
        .welcome-sheet input, .welcome-sheet select, .welcome-sheet textarea { border-color: #cbd7e2; border-radius: 10px; }
        .welcome-sheet input:focus, .welcome-sheet textarea:focus, .welcome-sheet select:focus { border-color: #0284c7; outline-color: #0284c7; }
        .welcome-sheet .bg-gray-50, .welcome-sheet .bg-gray-100 { background-color: #f7f9fc; }
        .welcome-sheet .bg-gray-800 { background-color: #142d46; }
        .welcome-sheet .bg-blue-50, .welcome-sheet .bg-green-50, .welcome-sheet .bg-amber-50, .welcome-sheet .bg-purple-50, .welcome-sheet .bg-emerald-50 { background-color: #eff8fc; }
        .welcome-sheet .border-gray-200, .welcome-sheet .border-gray-300, .welcome-sheet .border-gray-400, .welcome-sheet .border-blue-200, .welcome-sheet .border-green-200, .welcome-sheet .border-amber-200 { border-color: #d7e2ec; }
        .welcome-sheet .bg-blue-600, .welcome-sheet .bg-blue-700, .welcome-sheet .bg-green-600, .welcome-sheet .bg-purple-600, .welcome-sheet .bg-amber-600, .welcome-sheet .bg-emerald-700, .welcome-sheet .bg-rose-700, .welcome-sheet .bg-gray-500 { background-color: #087eaa; color: white; }
        .welcome-sheet .bg-blue-600:hover, .welcome-sheet .bg-blue-700:hover, .welcome-sheet .bg-green-600:hover, .welcome-sheet .bg-purple-600:hover, .welcome-sheet .bg-amber-600:hover, .welcome-sheet .bg-emerald-700:hover, .welcome-sheet .bg-rose-700:hover, .welcome-sheet .bg-gray-500:hover { background-color: #076b91; }
        .welcome-sheet .text-gray-900, .welcome-sheet .text-gray-800 { color: #14263d; }
        .welcome-sheet .text-gray-700 { color: #40566d; }
        .welcome-sheet .text-blue-700, .welcome-sheet .text-blue-800, .welcome-sheet .text-green-700, .welcome-sheet .text-amber-700 { color: #087eaa; }
        .welcome-sheet .welcome-content > div:first-child { background: linear-gradient(135deg, #fbfdff 0%, #eff6fb 100%); }
        .welcome-sheet table { border-color: #d7e2ec; }
        .welcome-sheet thead tr { background: #142d46; }
        .welcome-sheet thead th { border-color: #304a63; letter-spacing: .02em; }
        .welcome-sheet tbody tr, .welcome-sheet tbody td { border-color: #e1e8ef; }
        .welcome-sheet button { transition: background-color .16s ease, border-color .16s ease, box-shadow .16s ease, transform .16s ease; }
        .welcome-sheet button:focus-visible { outline: 3px solid rgba(14, 165, 233, .28); outline-offset: 2px; }
        @media (max-width: 640px) {
          .welcome-sheet .welcome-header, .welcome-sheet .welcome-search, .welcome-sheet .welcome-content { border-radius: 15px; }
          .welcome-sheet .welcome-header { padding: 13px 14px; }
        }
      `}</style>
      <div className="mx-auto flex w-full max-w-[1480px] flex-col gap-5">
        <div className="welcome-header sticky top-2 z-30 flex items-center justify-between gap-4 backdrop-blur">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-sky-800"><span className="h-2 w-2 rounded-full bg-emerald-500" /> Guest operations</p>
            <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-950 sm:text-2xl">Welcome Sheet</h1>
            <p className="hidden text-sm text-slate-600 sm:block">Guest details, arrival plans, and day-by-day itinerary.</p>
          </div>
          {searchParams.get("from") === "schedule" && (
            <Button variant="outline" onClick={() => navigate("/schedule", { state: location.state })} className="shrink-0 border-sky-200 text-sky-800 hover:bg-sky-50">
              <ArrowLeft size={16} className="mr-2" /> Back to Schedule
            </Button>
          )}
        </div>

        <section className="welcome-search rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="mb-4 flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-800 text-xs font-bold tracking-wide text-white">01</span>
            <div>
              <h2 className="text-sm font-bold text-slate-950">Find a guest</h2>
              <p className="text-xs text-slate-500">Search by guest name, invoice, or shared Group ID.</p>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
            <div className="relative">
              <label className="sr-only" htmlFor="welcome-guest-search">Search guests</label>
              <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input
                id="welcome-guest-search"
                type="text"
                placeholder="Type a name, invoice, or Group ID..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-12 rounded-xl border-slate-300 pl-10 text-sm font-medium shadow-sm focus-visible:ring-sky-500"
              />
            </div>
            <Button onClick={handleReset} variant="outline" className="h-12 gap-2 rounded-xl border-slate-300 px-4 text-slate-700 shadow-sm hover:bg-slate-50">
              <RotateCcw size={15} /> Clear
            </Button>
          </div>
          {searchQuery && (
            <div className="mt-3 max-h-72 overflow-y-auto rounded-xl border border-slate-200">
              {filteredTours.length === 0 ? (
                <div className="p-6 text-center">
                  <Search size={18} className="mx-auto text-slate-400" />
                  <p className="mt-2 text-sm font-semibold text-slate-700">No matching guests</p>
                  <p className="mt-1 text-xs text-slate-500">Try another name, invoice number, or Group ID.</p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {filteredTours.map((tour) => (
                    <button
                      key={`${tour.id}-${tour.flightGroupId}`}
                      onClick={() => {
                        setSelectedTour(tour);
                        setSearchQuery("");
                        setIsEditMode(false);
                      }}
                      className="flex w-full items-center justify-between gap-4 border-b border-slate-100 px-4 py-3.5 text-left transition-colors last:border-0 hover:bg-sky-50 focus:bg-sky-50"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-bold text-slate-950">{tour.leader || tour.name}</span>
                        <span className="mt-1 block text-xs text-slate-600">Invoice {tour.invoice} · {tour.pax} pax · Arrival {extractDateAndTime(tour.arrival).date || "Not set"}</span>
                      </span>
                      <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">{tour.group_id ? `Group ${tour.group_id}` : `Flight ${tour.flightGroupNumber}`}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Error Message */}
        {error && (
          <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
            <p className="text-red-700">{error}</p>
          </div>
        )}

        {/* Loading State */}
        {loading && (
          <div className="flex justify-center items-center py-12">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
          </div>
        )}

        {/* Empty State */}
        {!loading && !selectedTour && (
          <div className="welcome-content flex min-h-64 flex-1 items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center shadow-sm">
            <div className="max-w-md">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-100 text-lg font-bold text-sky-800">2</span>
              <h2 className="mt-4 text-base font-bold text-slate-950">Choose a guest to get started</h2>
              <p className="mt-1 text-sm text-slate-600">Search above by name, invoice, or Group ID. Guest details and itinerary tools will appear here.</p>
            </div>
          </div>
        )}

        {/* Arrival Information Table */}
        {!loading && selectedTour && (
          <div className="welcome-content flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 bg-slate-50 p-4 sm:p-6">
              <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-sky-700">02 / Guest profile</p>
                  <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">{selectedTour.leader || selectedTour.name}</h2>
                  <p className="mt-1 text-sm text-slate-600">Invoice <span className="font-semibold text-slate-800">{selectedTour.invoice}</span><span className="mx-2 text-slate-300">/</span>{selectedTour.totalPax ?? selectedTour.pax} guests</p>
                  {selectedFlightGroups.length > 1 && (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-gray-700">Arrival sheet:</span>
                      {selectedFlightGroups.map((group, index) => (
                        <Button
                          key={group.id}
                          onClick={() => {
                            if (!selectedParentTour) return;
                            setSelectedTour(getFlightGroupView(selectedParentTour, group));
                            setIsEditMode(false);
                          }}
                          className={selectedTour.flightGroupId === group.id ? "bg-blue-700 text-white" : "bg-white border border-gray-300 text-gray-700 hover:bg-gray-100"}
                        >
                          Flight Group {index + 1}
                        </Button>
                      ))}
                    </div>
                  )}
                  <div className="mt-5 grid grid-cols-2 gap-2.5 text-sm sm:grid-cols-4">
                    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 shadow-sm">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Invoice</span>
                      <p className="mt-1 truncate font-semibold text-slate-900">{selectedTour.invoice || "—"}</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 shadow-sm">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Guests</span>
                      <p className="mt-1 font-semibold text-slate-900">{selectedTour.totalPax ?? selectedTour.pax}</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 shadow-sm">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Language</span>
                      <p className="mt-1 truncate font-semibold text-slate-900">{selectedTour.language || "—"}</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 shadow-sm">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Group</span>
                      <p className="mt-1 truncate font-semibold text-slate-900">{selectedTour.group_id || "—"}</p>
                    </div>
                  </div>
                  {connectedGroupTours.length > 0 && selectedParentTour?.group_id && <details className="mt-4 rounded-2xl border border-sky-200 bg-sky-50 text-sm text-slate-800 shadow-sm">
                    <summary className="cursor-pointer list-none rounded-xl px-4 py-3 font-semibold marker:hidden [&::-webkit-details-marker]:hidden">
                      <span className="mr-2 inline-flex h-7 min-w-7 items-center justify-center rounded-lg bg-sky-800 px-2 text-xs font-bold text-white">{connectedGroupTours.length + 1}</span>
                      Connected group <span className="ml-1 rounded-md bg-white/80 px-2 py-1 font-bold text-sky-900">{selectedParentTour.group_id}</span><span className="ml-2 font-normal text-slate-600">Review other bookings</span>
                    </summary>
                    <div className="border-t border-sky-200 px-4 py-4">
                      <div className="grid gap-3 md:grid-cols-2">
                        {connectedGroupPeerItineraries.map(({ tour, booked, entries }) => <div key={tour.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="font-bold text-slate-950">{tour.leader || tour.name} <span className="font-normal text-slate-600">· Invoice {tour.invoice}</span></p>
                            {hasMealVoucherPurchases(tour) && <Button onClick={() => handlePrintMealVouchers(tour)} variant="outline" className="h-8 rounded-lg border-slate-300 px-2 text-xs"><Printer size={13} className="mr-1.5" /> Print food vouchers</Button>}
                          </div>
                          <p className="mt-2"><span className="font-semibold">Package:</span> {getTourPackageLabel(booked.packageId)}</p>
                          <p className="mt-1"><span className="font-semibold">Package activities:</span> {booked.included.join(", ") || "None recorded"}</p>
                          <p className="mt-1"><span className="font-semibold">Additional activities:</span> {booked.added.join(", ") || "None recorded"}</p>
                          <div className="mt-3 border-t border-slate-100 pt-2">
                            <p className="font-semibold">Their package and added activity timing</p>
                            {loadingConnectedSchedules ? <p className="mt-1 text-xs text-slate-500">Loading saved timing…</p> : entries.length ? <div className="mt-1 space-y-1">{entries.map((entry, index) => {
                              const timingAssigned = Boolean(entry.date && entry.timings.length);
                              return <p key={`${entry.name}-${entry.day}-${index}`} className="flex flex-wrap items-center gap-2 text-xs text-slate-700">
                                <span>{entry.name} · {entry.day} ({entry.date || "Date not set"}) · {entry.timings.join(", ") || "Time not set"}</span>
                                <span className={`rounded-full px-2 py-0.5 font-semibold ${timingAssigned ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-900"}`}>{timingAssigned ? "Timing assigned" : "Timing not set"}</span>
                              </p>;
                            })}</div> : <p className="mt-1 text-xs text-amber-800">No package or added activities recorded.</p>}
                          </div>
                        </div>)}
                      </div>
                    </div>
                  </details>}

                  <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-slate-200 pt-4 text-sm">
                    <div><span className="text-slate-500">Leader:</span> <span className="font-semibold text-slate-900">{selectedTour.leader || "Not set"}</span></div>
                    <div><span className="text-slate-500">Members:</span> <span className="font-semibold text-slate-900">{parseMemberNames(selectedTour.members).map(formatMemberFullName).join(", ") || "Not set"}</span></div>
                    <Button onClick={handleManageFlightGroups} variant="outline" className="h-9 rounded-lg border-slate-300 text-xs text-slate-700">
                      Manage flight groups
                    </Button>
                  </div>
                </div>
                <div className="flex min-w-0 flex-wrap items-center gap-2 xl:justify-end">
                  <span className="mr-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Guest output</span>
                  <Button onClick={handlePrint} variant="outline" className="h-10 rounded-xl border-slate-300 px-3 text-sm"><Printer size={15} className="mr-2" /> Print</Button>
                  {hasMealVoucherPurchases(selectedTour) && <Button onClick={() => handlePrintMealVouchers(selectedTour)} variant="outline" className="h-10 rounded-xl border-slate-300 px-3 text-sm"><Printer size={15} className="mr-2" /> Print food vouchers</Button>}
                  <Button onClick={handleExportExcel} disabled={loading || isSaving} variant="outline" className="h-10 rounded-xl border-slate-300 px-3 text-sm disabled:opacity-50"><FileSpreadsheet size={15} className="mr-2" /> Export Excel</Button>
                </div>
              </div>
            </div>
            <section className="border-b border-slate-200 bg-white px-4 py-4 sm:px-6">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-slate-900">Booked activities</h3>
                <span className="text-[11px] font-medium text-slate-500">From package and added activities</span>
              </div>
              {bookedActivities.included.length || bookedActivities.added.length ? <div className="flex flex-wrap gap-2">
                {bookedActivities.included.map((activity) => <span key={`included-${activity}`} className="rounded-full border border-sky-200 bg-sky-50 px-3 py-1.5 text-sm font-semibold text-slate-900"><span className="mr-1 text-xs font-bold uppercase text-sky-700">Package</span>{activity}</span>)}
                {bookedActivities.added.map((activity) => <span key={`added-${activity}`} className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-800"><span className="mr-1 text-xs font-bold uppercase text-sky-700">Added</span>{activity}</span>)}
              </div> : <p className="text-sm text-slate-500">No package or added activities are linked to this tour.</p>}
            </section>
            {selectedTour.remarks?.trim() && <section className="border-b border-slate-200 bg-amber-50/50 px-4 py-4 sm:px-6">
              <h3 className="mb-1.5 text-xs font-bold uppercase tracking-[0.14em] text-amber-900">Reservation note</h3>
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{selectedTour.remarks}</p>
            </section>}

            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-4 sm:px-6">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-sky-700">03 / Schedule</p>
                <h3 className="mt-0.5 text-lg font-bold text-slate-950">Day-by-day itinerary</h3>
                <p className="mt-0.5 text-xs text-slate-500">Review activities, timing, hotel stays, and guest notes.</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {isEditMode ? <>
                  <span className="rounded-full bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900">Unsaved changes</span>
                  <Button onClick={handleSaveSchedule} disabled={isSaving} className="h-10 rounded-xl bg-sky-700 px-4 text-sm font-semibold text-white hover:bg-sky-800 disabled:opacity-60">{isSaving ? "Saving..." : "Save & send update"}</Button>
                </> : <Button onClick={handleEditSchedule} className="h-10 rounded-xl bg-sky-700 px-4 text-sm font-semibold text-white hover:bg-sky-800"><Edit2 size={15} className="mr-2" /> Edit itinerary</Button>}
              </div>
            </div>
            <div className="flex-1 overflow-x-auto bg-white">
              <table className="w-full min-w-[1120px] border-collapse">
                <thead>
                  <tr className="sticky top-0 border-b border-gray-400 bg-gray-800 text-white">
                    <th className="min-w-28 border-r border-gray-400 px-4 py-3.5 text-left text-xs font-bold uppercase tracking-wide">Day</th>
                    <th className="min-w-52 border-r border-gray-400 px-4 py-3.5 text-left text-xs font-bold uppercase tracking-wide">Morning</th>
                    <th className="min-w-52 border-r border-gray-400 px-4 py-3.5 text-left text-xs font-bold uppercase tracking-wide">Afternoon</th>
                    <th className="min-w-52 border-r border-gray-400 px-4 py-3.5 text-left text-xs font-bold uppercase tracking-wide">Night</th>
                    <th className="min-w-44 border-r border-gray-400 px-4 py-3.5 text-left text-xs font-bold uppercase tracking-wide">Hotel stay</th>
                    <th className="min-w-24 px-4 py-3.5 text-center text-xs font-bold uppercase tracking-wide">Day notes</th>
                  </tr>
                </thead>
                <tbody>
                  {dayItinerary.map((day, idx) => (
                    <tr key={`${day.day}-${idx}`} className={`border-b border-gray-400 transition-colors hover:bg-sky-50/50 ${idx % 2 === 0 ? "bg-gray-50" : "bg-white"}`}>
                      <td className="border-r border-gray-400 px-4 py-4 align-top text-sm font-bold text-gray-900">
                        <div className="whitespace-normal">{day.arrivalPeriod ? "Arrival day" : day.day}</div>
                        {day.date && <div className="mt-1.5 text-xs font-semibold text-gray-600">{day.date}</div>}
                      </td>
                      {PERIODS.map((period) => (
                        <ActivityPeriodCell
                          key={period}
                          entries={getActivityEntriesForPeriod(day, period)}
                          isEditMode={isEditMode}
                          participantLimit={Math.max(1, selectedTour?.totalPax ?? selectedTour?.pax ?? 1)}
                          period={period}
                          periodNote={day.periodNotes[period] || ""}
                          hasArrivalOrDeparture={
                            (day.arrivalPeriod === period && (day.arrivalInfo !== "-" || isEditMode)) ||
                            (day.departurePeriod === period && Boolean(day.departureInfo))
                          }
                          onPeriodNoteChange={(note) => handlePeriodNoteChange(day.scheduleDayIndex, period, note)}
                          onAdd={() => handleAddActivity(day.scheduleDayIndex, ACTIVITY_COLUMNS[period])}
                          onRemove={(entry) => handleActivityChange(day.scheduleDayIndex, entry.index, null, entry.column)}
                          onNoteChange={(entry, notes) => handleActivityNoteChange(day.scheduleDayIndex, entry.index, notes, entry.column)}
                          onParticipantChange={(entry, participants) => handleActivityParticipantsChange(day.scheduleDayIndex, entry.index, participants, entry.column)}
                        >
                          {day.arrivalPeriod === period && (day.arrivalInfo !== "-" || isEditMode) && (
                            <div className="rounded border border-green-200 bg-green-50 p-2">
                              <div className="font-bold text-gray-900">Arrival</div>
                              <div className="whitespace-pre-wrap font-semibold text-gray-700">{day.arrivalInfo}</div>
                            </div>
                          )}
                          {day.departurePeriod === period && day.departureInfo && (
                            <div className="rounded border border-amber-200 bg-amber-50 p-2">
                              <div className="font-bold text-gray-900">Departure</div>
                              <div className="mb-1 font-semibold text-gray-700">{day.arrivalInfo}</div>
                              <div className="whitespace-pre-wrap font-semibold text-gray-700">{day.departureInfo}</div>
                              {day.departureGearInfo && <div className="font-semibold text-gray-700">{day.departureGearInfo}</div>}
                            </div>
                          )}
                        </ActivityPeriodCell>
                      ))}
                      <td style={{ display: "none" }} className="px-4 py-3 text-sm font-medium text-gray-800 border-r border-gray-400 align-top">
                        {(day.arrivalActivities?.length ?? 0) === 0 && (
                          <div className="whitespace-normal text-justify leading-relaxed mb-2">
                            {day.arrivalInfo}
                          </div>
                        )}
                        {(day.arrivalActivities?.length ?? 0) > 0 && (
                          <div className="space-y-2 mb-2">
                            {(day.arrivalActivities || []).map((activity, actIdx) => (
                              <div key={actIdx} className="flex items-start justify-between gap-2 p-2 bg-green-50 rounded border border-green-200">
                                <div className="flex-1">
                                  <div className="font-semibold text-gray-900">{activity.name}</div>
                                  <div className="text-sm font-semibold text-gray-700">{activity.timings[0]}</div>
                                  {isEditMode ? (
                                    <label className="mt-2 block text-xs text-gray-600">
                                      Participants (max {selectedTour?.totalPax ?? selectedTour?.pax ?? 1})
                                      <input
                                        type="number"
                                        min={1}
                                        max={Math.max(1, selectedTour?.totalPax ?? selectedTour?.pax ?? 1)}
                                        value={getActivityParticipantCount(activity)}
                                        onChange={(e) => handleActivityParticipantsChange(day.scheduleDayIndex, actIdx, Number(e.target.value), "arrival")}
                                        className="mt-1 w-20 rounded border border-gray-300 bg-white px-2 py-1 text-sm"
                                      />
                                    </label>
                                  ) : (
                                    <div className="mt-1 text-sm font-semibold text-gray-700">Participants: {getActivityParticipantCount(activity)} / {selectedTour?.totalPax ?? selectedTour?.pax ?? 1}</div>
                                  )}
                                  {isEditMode && (
                                    <input
                                      type="text"
                                      placeholder="Add notes (optional)"
                                      value={activity.notes || ""}
                                      onChange={(e) => handleActivityNoteChange(day.scheduleDayIndex, actIdx, e.target.value, "arrival")}
                                      className="mt-2 w-full text-xs p-1 border border-gray-300 rounded bg-white focus:ring-2 focus:ring-green-500 focus:border-transparent"
                                    />
                                  )}
                                  {!isEditMode && activity.notes && (
                                    <div className="text-sm font-semibold text-gray-800 mt-1 italic">Note: {activity.notes}</div>
                                  )}
                                </div>
                                {isEditMode && (
                                  <button
                                    onClick={() => handleActivityChange(day.scheduleDayIndex, actIdx, null, "arrival")}
                                    className="text-red-500 hover:text-red-700 font-bold text-sm flex-shrink-0"
                                  >
                                    ✕
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                        {idx > 0 && isEditMode && (
                          <button
                            onClick={() => handleAddActivity(day.scheduleDayIndex, "arrival")}
                            className="w-full text-xs py-1 px-2 border border-dashed border-gray-300 rounded hover:bg-green-50 text-gray-600 font-medium"
                          >
                            + Add Activity
                          </button>
                        )}
                      </td>
                      <td style={{ display: "none" }} className="px-4 py-3 text-sm font-medium text-gray-800 border-r border-gray-400 align-top">
                        {(day.plannedActivities?.length ?? 0) === 0 ? (
                          <div className="whitespace-normal text-gray-500 italic">*Free activity</div>
                        ) : (
                          <div className="space-y-2">
                            {(day.plannedActivities || []).map((activity, actIdx) => (
                              <div key={actIdx} className="flex items-start justify-between gap-2 p-2 bg-blue-50 rounded border border-blue-200">
                                <div className="flex-1">
                                  <div className="font-semibold text-gray-900">{activity.name}</div>
                                  <div className="text-sm font-semibold text-gray-700">{activity.timings[0]}</div>
                                  {isEditMode ? (
                                    <label className="mt-2 block text-xs text-gray-600">
                                      Participants (max {selectedTour?.totalPax ?? selectedTour?.pax ?? 1})
                                      <input
                                        type="number"
                                        min={1}
                                        max={Math.max(1, selectedTour?.totalPax ?? selectedTour?.pax ?? 1)}
                                        value={getActivityParticipantCount(activity)}
                                        onChange={(e) => handleActivityParticipantsChange(day.scheduleDayIndex, actIdx, Number(e.target.value), "planned")}
                                        className="mt-1 w-20 rounded border border-gray-300 bg-white px-2 py-1 text-sm"
                                      />
                                    </label>
                                  ) : (
                                    <div className="mt-1 text-sm font-semibold text-gray-700">Participants: {getActivityParticipantCount(activity)} / {selectedTour?.totalPax ?? selectedTour?.pax ?? 1}</div>
                                  )}
                                  {isEditMode && (
                                    <input
                                      type="text"
                                      placeholder="Add notes (optional)"
                                      value={activity.notes || ""}
                                      onChange={(e) => handleActivityNoteChange(day.scheduleDayIndex, actIdx, e.target.value, "planned")}
                                      className="mt-2 w-full text-xs p-1 border border-gray-300 rounded bg-white focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                                    />
                                  )}
                                  {!isEditMode && activity.notes && (
                                    <div className="text-sm font-semibold text-gray-800 mt-1 italic">Note: {activity.notes}</div>
                                  )}
                                </div>
                                {isEditMode && (
                                  <button
                                    onClick={() => handleActivityChange(day.scheduleDayIndex, actIdx, null, "planned")}
                                    className="text-red-500 hover:text-red-700 font-bold text-sm flex-shrink-0"
                                  >
                                    ✕
                                  </button>
                                )}
                              </div>
                            ))}
                            {idx > 0 && isEditMode && (
                              <button
                                onClick={() => handleAddActivity(day.scheduleDayIndex, "planned")}
                                className="w-full text-xs py-1 px-2 border border-dashed border-gray-300 rounded hover:bg-gray-100 text-gray-600"
                              >
                                + Add Activity
                              </button>
                            )}
                          </div>
                        )}
                        {idx > 0 && (day.plannedActivities?.length ?? 0) === 0 && isEditMode && (
                          <button
                            onClick={() => handleAddActivity(day.scheduleDayIndex, "planned")}
                            className="w-full text-xs py-1 px-2 border border-dashed border-gray-300 rounded hover:bg-gray-100 text-gray-600"
                          >
                            + Add Activity
                          </button>
                        )}
                      </td>
                      <td style={{ display: "none" }} className="px-4 py-3 text-sm font-medium text-gray-800 border-r border-gray-400 align-top">
                        {idx === 0 && (
                          <div className="whitespace-normal text-justify leading-relaxed mb-2">{day.hotelInfo}</div>
                        )}
                        <div className="space-y-2">
                          {(day.hotelActivities?.length ?? 0) > 0 ? (
                            <>
                              {(day.hotelActivities || []).map((activity, actIdx) => (
                                <div key={actIdx} className="flex items-start justify-between gap-2 p-2 bg-purple-50 rounded border border-purple-200">
                                  <div className="flex-1">
                                    <div className="font-semibold text-gray-900">{activity.name}</div>
                                    <div className="text-sm font-semibold text-gray-700">{activity.timings[0]}</div>
                                    {isEditMode ? (
                                      <label className="mt-2 block text-xs text-gray-600">
                                        Participants (max {selectedTour?.totalPax ?? selectedTour?.pax ?? 1})
                                        <input
                                          type="number"
                                          min={1}
                                          max={Math.max(1, selectedTour?.totalPax ?? selectedTour?.pax ?? 1)}
                                          value={getActivityParticipantCount(activity)}
                                          onChange={(e) => handleActivityParticipantsChange(day.scheduleDayIndex, actIdx, Number(e.target.value), "hotel")}
                                          className="mt-1 w-20 rounded border border-gray-300 bg-white px-2 py-1 text-sm"
                                        />
                                      </label>
                                    ) : (
                                      <div className="mt-1 text-sm font-semibold text-gray-700">Participants: {getActivityParticipantCount(activity)} / {selectedTour?.totalPax ?? selectedTour?.pax ?? 1}</div>
                                    )}
                                    {isEditMode && (
                                      <input
                                        type="text"
                                        placeholder="Add notes (optional)"
                                        value={activity.notes || ""}
                                        onChange={(e) => handleActivityNoteChange(day.scheduleDayIndex, actIdx, e.target.value, "hotel")}
                                        className="mt-2 w-full text-xs p-1 border border-gray-300 rounded bg-white focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                                      />
                                    )}
                                    {!isEditMode && activity.notes && (
                                      <div className="text-sm font-semibold text-gray-800 mt-1 italic">Note: {activity.notes}</div>
                                    )}
                                  </div>
                                  {isEditMode && (
                                    <button
                                      onClick={() => handleActivityChange(day.scheduleDayIndex, actIdx, null, "hotel")}
                                      className="text-red-500 hover:text-red-700 font-bold text-sm flex-shrink-0"
                                    >
                                      ✕
                                    </button>
                                  )}
                                </div>
                              ))}
                            </>
                          ) : (
                            <>
                              {idx === dayItinerary.length - 1 ? (
                                <div className="whitespace-normal text-gray-600 italic text-xs">{day.hotelInfo}</div>
                              ) : (
                                <div className="whitespace-normal text-gray-500 italic">*Free activity</div>
                              )}
                            </>
                          )}
                          {idx > 0 && isEditMode && (
                            <button
                              onClick={() => handleAddActivity(day.scheduleDayIndex, "hotel")}
                              className="w-full text-xs py-1 px-2 border border-dashed border-gray-300 rounded hover:bg-purple-50 text-gray-600 font-medium"
                            >
                              + Add Activity
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="border-r border-gray-400 px-4 py-4 align-top text-sm font-semibold text-gray-800">
                        {idx === dayItinerary.length - 1 ? (
                          <span className="text-gray-500">—</span>
                        ) : (
                          <>
                            {isEditMode ? (() => {
                              const hotel = hotelStays.find((stay) => stay.date === day.date)?.hotel ?? (day.hotelStay === "-" ? "" : day.hotelStay);
                              const isAirbnb = /^Airbnb(?:\s*[-:]\s*)?/i.test(hotel);
                              const choice = isAirbnb ? "AIRBNB" : HOTEL_OPTIONS.includes(hotel) ? hotel : hotel ? "OTHER" : "";
                              return (
                                <div className="space-y-1.5">
                                  <select
                                    value={choice}
                                    onChange={(event) => handleHotelStayChange(day.date, event.target.value === "AIRBNB" ? "Airbnb" : event.target.value === "OTHER" ? "" : event.target.value)}
                                    className="w-full rounded border border-gray-300 bg-white px-2 py-1.5 text-sm font-medium text-gray-900"
                                  >
                                    <option value="">Not set</option>
                                    {HOTEL_OPTIONS.filter((option) => option !== "Airbnb").map((option) => <option key={option} value={option}>{option}</option>)}
                                    <option value="AIRBNB">Airbnb</option>
                                    <option value="OTHER">Other</option>
                                  </select>
                                  {(choice === "AIRBNB" || choice === "OTHER") && (
                                    <input
                                      type="text"
                                      value={isAirbnb ? hotel.replace(/^Airbnb(?:\s*[-:]\s*)?/i, "") : hotel}
                                      onChange={(event) => handleHotelStayChange(day.date, choice === "AIRBNB" ? `Airbnb - ${event.target.value}` : event.target.value)}
                                      placeholder={choice === "AIRBNB" ? "Enter Airbnb name or address" : "Enter hotel name"}
                                      className="w-full rounded border border-gray-300 bg-white px-2 py-1.5 text-sm font-medium text-gray-900"
                                    />
                                  )}
                                </div>
                              );
                            })() : (
                              <div>{day.hotelStay !== "-" ? day.hotelStay : <span className="text-gray-500">Not set</span>}</div>
                            )}
                            <div className="mt-1 text-xs font-medium text-gray-500">{day.date}</div>
                          </>
                        )}
                      </td>
                      <td className="px-4 py-4 align-top text-sm font-medium text-gray-900">
                        <div className="space-y-2">
                          {idx !== 0 && (
                            <>
                              {isEditMode && notesEditingDay === idx ? (
                                <textarea
                                  value={day.note}
                                  onChange={(e) => handleNoteChange(day.scheduleDayIndex, e.target.value)}
                                  onBlur={() => setNotesEditingDay(null)}
                                  className="w-full px-2 py-1 text-xs border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                                  rows={2}
                                  placeholder="Add a note..."
                                  autoFocus
                                />
                              ) : (
                                <div
                                  onClick={() => isEditMode && setNotesEditingDay(idx)}
                                  className={`p-1.5 rounded border border-dashed border-gray-300 transition-colors min-h-8 flex items-center justify-center ${
                                    isEditMode ? "cursor-pointer hover:bg-blue-50" : "cursor-default"
                                  }`}
                                >
                                  {day.note ? (
                                    <div className="whitespace-pre-wrap text-gray-800 text-sm font-semibold text-center">{day.note}</div>
                                  ) : (
                                    <div className={`italic text-xs ${isEditMode ? "text-gray-400" : "text-gray-300"}`}>+ Note</div>
                                  )}
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <FlightGroupsDialog
          open={flightGroupsDialogOpen}
          groups={flightGroupsDraft}
          totalPax={selectedTour?.totalPax ?? selectedTour?.pax ?? 0}
          saving={savingFlightGroups}
          onOpenChange={setFlightGroupsDialogOpen}
          onChange={setFlightGroupsDraft}
          onSave={handleSaveFlightGroups}
        />

        {/* Activity Picker Modal */}
        <ActivityPickerModal
          open={activityPickerOpen}
          onOpenChange={setActivityPickerOpen}
          activities={ACTIVITY_TIMINGS}
          availableActivityKeys={selectedTour ? getAvailableActivities(selectedTour) : []}
          selectedDayLabel={selectedActivityDay?.day || (selectedDayForActivity !== null ? `Day ${selectedDayForActivity + 1}` : "")}
          selectedDate={selectedActivityDay?.date || ""}
          maxParticipants={Math.max(1, selectedTour?.totalPax ?? selectedTour?.pax ?? 1)}
          onSelectActivity={handleSelectActivity}
        />

        {/* Email Recipients Dialog */}
        <EmailRecipientsDialog
          open={showEmailDialog}
          onOpenChange={setShowEmailDialog}
          onConfirm={handleConfirmEmailRecipients}
          tourName={selectedTour ? `${selectedTour.leader || selectedTour.name} (${selectedTour.pax} pax)` : undefined}
          isLoading={isSaving}
        />

        {/* Print Language Dialog */}
        <PrintLanguageDialog
          open={showPrintLanguageDialog}
          onOpenChange={setShowPrintLanguageDialog}
          onConfirm={handlePrintWithLanguage}
        />
      </div>
    </div>
  );
}
