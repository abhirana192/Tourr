import { useState, useEffect } from "react";
import { useToday } from "@/hooks/useToday";
import { AlertCircle, Loader2, Edit2, Save, X, Printer, FileSpreadsheet } from "lucide-react";
import { ActivityVehicleAssignmentEditor, type ActivityVanAssignment } from "@/components/ActivityVehicleAssignmentEditor";
import { getBookedNights, getLastContactDayIndex, getStayProgress } from "@/lib/tourStay";
import { getTourFlightGroups, getTourScheduleStartDate, type TourFlightGroup } from "@/lib/flightGroups";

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
  arrival_notes?: string;
  departure_notes?: string;
  activity_notes?: string;
  activity_schedule?: string;
  flight_groups?: string;
  schedule_start_date?: string;
}

interface Activity {
  name: string;
  timings: string[];
  participants?: number;
  notes?: string;
}

interface ActivitySchedule {
  [dayIndex: number]: {
    plannedActivities: Activity[];
    arrivalActivities: Activity[];
    hotelActivities: Activity[];
    note: string;
  };
}

interface Staff {
  id: string;
  email: string;
  name: string;
  role: "admin" | "staff";
  created_at: string;
}

interface GuestActivityRow {
  tourId: string;
  guestName: string;
  language: string;
  pax: number;
  tourName: string;
  invoiceNumber: string;
  agent: string;
  tourDuration: string;
  arrival: string;
  arrivalTime: string;
  arrivalFlight: string;
  departure: string;
  departureTime: string;
  departureFlight: string;
  accommodation: string;
  departureAccommodation: string;
  arrival_notes?: string;
  departure_notes?: string;
  activityTiming?: string;
  dayNumber?: number;
  activityDate?: string;
  activityName?: string;
  activityParticipants?: number;
  activityNotes?: string;
  gearCollectionReminder?: string;
  activitySchedule?: unknown;
  fallbackDuration?: string;
  flightGroupId?: string;
  flightGroups?: TourFlightGroup[];
  scheduleAnchor?: string;
  stayArrival?: string;
  stayDeparture?: string;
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

const GEAR_COLLECTION_REMINDER = "Collect borrowed gear, shoes, and clothing from this guest today; this is their last scheduled activity before airport departure.";

interface ActivityData {
  activityKey: string;
  activityName: string;
  guests: GuestActivityRow[];
}

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (character) => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  "\"": "&quot;",
  "'": "&#39;",
})[character] || character);

const getHotelStays = (value?: string): Array<{ date: string; hotel: string }> => {
  try {
    const stays = JSON.parse(value || "[]");
    return Array.isArray(stays)
      ? stays.filter((stay): stay is { date: string; hotel: string } =>
          typeof stay?.date === "string" && typeof stay?.hotel === "string",
        )
      : [];
  } catch {
    return [];
  }
};

const getDateOffset = (date: string, offset: number) => {
  if (!date) return "";
  const value = new Date(`${date}T00:00:00Z`);
  if (!Number.isFinite(value.getTime())) return "";
  value.setUTCDate(value.getUTCDate() + offset);
  return value.toISOString().slice(0, 10);
};

const groupGuestsByAccommodation = (guests: GuestActivityRow[]) => {
  const groups = new Map<string, GuestActivityRow[]>();
  for (const guest of guests) {
    const accommodation = guest.accommodation?.trim() || "Not specified";
    const group = groups.get(accommodation) || [];
    group.push(guest);
    groups.set(accommodation, group);
  }
  return Array.from(groups.entries()).sort(([a], [b]) => a.localeCompare(b, undefined, { sensitivity: "base" }));
};

interface ActivityAssignment {
  id: string;
  assignment_type: "arrival" | "departure" | "activity";
  assignment_key: string;
  activity_date: string;
  van: string;
  employees: string;
  vehicles?: string;
  created_at: string;
  updated_at: string;
}

interface TableAssignment {
  van: string;
  employees: string[];
  notes: string;
  vehicles?: ActivityVanAssignment[];
}

const getActivityVehicleAssignments = (assignment?: TableAssignment): ActivityVanAssignment[] => {
  if (assignment?.vehicles?.length) return assignment.vehicles;
  if (assignment?.van) return [{ van: assignment.van, employees: assignment.employees }];
  return [];
};

const getVehicleAssignmentText = (assignment: TableAssignment) =>
  getActivityVehicleAssignments(assignment)
    .map((vehicle, index) => `${vehicle.van || `Van ${index + 1}`}: ${vehicle.employees.join(", ") || "-"}`)
    .join("; ") || "-";

const getVehicleAssignmentHtml = (assignment: TableAssignment) =>
  getActivityVehicleAssignments(assignment)
    .map((vehicle, index) => `${escapeHtml(vehicle.van || `Van ${index + 1}`)}: ${escapeHtml(vehicle.employees.join(", ") || "-")}`)
    .join("<br/>") || "-";

export default function Summary() {
  const today = useToday();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activitiesData, setActivitiesData] = useState<ActivityData[]>([]);
  const [filterFromDate, setFilterFromDate] = useState(() => {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, "0");
    const date = String(today.getDate()).padStart(2, "0");
    return `${year}-${month}-${date}`;
  });
  const [filterToDate, setFilterToDate] = useState(() => {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, "0");
    const date = String(today.getDate()).padStart(2, "0");
    return `${year}-${month}-${date}`;
  });
  const [staffList, setStaffList] = useState<Staff[]>([]);
  const [assignments, setAssignments] = useState<Map<string, ActivityAssignment>>(new Map());
  const [tableAssignments, setTableAssignments] = useState<Map<string, TableAssignment>>(new Map());
  const [editingTableKey, setEditingTableKey] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [allTourGuests, setAllTourGuests] = useState<GuestActivityRow[]>([]);
  const [activityNotesByTour, setActivityNotesByTour] = useState<Map<string, Record<string, string>>>(new Map());
  const getGuestStayProgress = (guest: GuestActivityRow) => {
    if (!guest.flightGroupId) {
      return getStayProgress(guest.stayArrival || guest.arrival, guest.stayDeparture || guest.departure, guest.activitySchedule, guest.fallbackDuration, today);
    }

    const anchor = guest.scheduleAnchor || guest.stayArrival || guest.arrival;
    const anchorTime = Date.parse(`${anchor}T00:00:00Z`);
    const groupTime = Date.parse(`${guest.arrival}T00:00:00Z`);
    const dayOffset = Math.round((groupTime - anchorTime) / 86400000);
    let schedule = guest.activitySchedule;
    if (typeof schedule === "string") {
      try {
        schedule = JSON.parse(schedule);
      } catch {
        schedule = {};
      }
    }
    const groupSchedule = schedule && typeof schedule === "object" && !Array.isArray(schedule)
      ? Object.fromEntries(Object.entries(schedule).map(([dayIndex, day]) => [String(Number(dayIndex) - dayOffset), day]))
      : {};

    return getStayProgress(guest.arrival, guest.departure, groupSchedule, guest.fallbackDuration, today);
  };
  const [editingNotes, setEditingNotes] = useState<Map<string, { arrival_notes: string; departure_notes: string }>>(new Map());
  const [editingActivityNotes, setEditingActivityNotes] = useState<Map<string, string>>(new Map());

  const saveTableAssignment = async (
    assignmentType: "arrival" | "departure" | "activity",
    assignmentKey: string,
    activityDate: string,
    van: string,
    employees: string[],
    vehicles?: ActivityVanAssignment[],
  ) => {
    try {
      setIsSaving(true);
      const response = await fetch("/api/assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assignmentType,
          assignmentKey,
          activityDate,
          van,
          employees: employees.join(","),
          ...(vehicles ? { vehicles } : {}),
        }),
      });

      if (!response.ok) {
        throw new Error("Failed to save assignment");
      }

      const savedAssignment: ActivityAssignment = await response.json();
      const key = `${assignmentType}-${assignmentKey}-${activityDate}`;
      const newTableAssignments = new Map(tableAssignments);
      newTableAssignments.set(key, {
        van,
        employees,
        notes: tableAssignments.get(key)?.notes || "",
        ...(vehicles ? { vehicles } : {}),
      });
      setTableAssignments(newTableAssignments);
    } catch (err) {
      console.error("Error saving assignment:", err);
      alert("Failed to save assignment");
    } finally {
      setIsSaving(false);
    }
  };

  const updateVehicleAssignments = (key: string, vehicles: ActivityVanAssignment[]) => {
    setTableAssignments((prev) => {
      const next = new Map(prev);
      const assignment = prev.get(key) || { van: "", employees: [], notes: "" };
      next.set(key, {
        ...assignment,
        van: vehicles[0]?.van || "",
        employees: Array.from(new Set(vehicles.flatMap((vehicle) => vehicle.employees))),
        vehicles,
      });
      return next;
    });
  };

  const saveGuestNotes = async (guest: GuestActivityRow, arrival_notes: string, departure_notes: string) => {
    if (!guest.flightGroupId || !guest.flightGroups) return;
    try {
      setIsSaving(true);
      const groups = guest.flightGroups.map((group) => group.id === guest.flightGroupId
        ? { ...group, arrival_notes, departure_notes }
        : group,
      );
      const response = await fetch(`/api/tours/${guest.tourId}/flight-groups`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ groups }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Failed to save notes");

      setAllTourGuests((previous) => previous.map((row) => row.tourId === guest.tourId
        ? {
            ...row,
            flightGroups: groups,
            ...(row.flightGroupId === guest.flightGroupId ? { arrival_notes, departure_notes } : {}),
          }
        : row,
      ));
      const nextEditingNotes = new Map(editingNotes);
      nextEditingNotes.delete(`${guest.tourId}-${guest.flightGroupId}`);
      setEditingNotes(nextEditingNotes);
    } catch (err) {
      console.error("Error saving notes:", err);
      alert(err instanceof Error ? err.message : "Failed to save notes");
    } finally {
      setIsSaving(false);
    }
  };

  const saveActivityNotes = async (tourId: string, activityName: string, notes: string) => {
    try {
      setIsSaving(true);

      const currentActivityNotes = {
        ...(activityNotesByTour.get(tourId) || {}),
        [activityName]: notes,
      };

      const response = await fetch(`/api/tours/${tourId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          activity_notes: JSON.stringify(currentActivityNotes),
        }),
      });

      if (!response.ok) {
        throw new Error("Failed to save activity notes");
      }

      setActivityNotesByTour((prev) => new Map(prev).set(tourId, currentActivityNotes));
      setActivitiesData((prev) =>
        prev.map((activity) =>
          activity.activityName === activityName
            ? {
                ...activity,
                guests: activity.guests.map((guest) =>
                  guest.tourId === tourId ? { ...guest, activityNotes: notes } : guest,
                ),
              }
            : activity,
        ),
      );

      // Clear editing state for this activity note
      const key = `${tourId}-${activityName}`;
      const newEditingActivityNotes = new Map(editingActivityNotes);
      newEditingActivityNotes.delete(key);
      setEditingActivityNotes(newEditingActivityNotes);
    } catch (err) {
      console.error("Error saving activity notes:", err);
      alert("Failed to save activity notes");
    } finally {
      setIsSaving(false);
    }
  };

  const extractDateAndTime = (value: any) => {
    if (!value) return { date: "", time: "", flight: "" };
    const str = String(value).trim();

    if (str.includes("|")) {
      const parts = str.split("|");
      const date = parts[0]?.trim() || "";
      const time = parts[1]?.trim() || "";
      const flight = parts[2]?.trim() || "";
      return { date, time, flight };
    }

    if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
      const date = str.substring(0, 10);
      const remainder = str.substring(10).trim().replace(/^T/, "");
      const [time = "", ...flightParts] = remainder.split(/\s+/);
      if (/^\d{1,2}:\d{2}$/.test(time)) {
        return { date, time, flight: flightParts.join(" ") };
      }
      return { date, time: remainder, flight: "" };
    }

    return { date: str, time: "", flight: "" };
  };

  const getTimeInMinutes = (value: string) => {
    const match = value.match(/(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?/i);
    if (!match) return Number.POSITIVE_INFINITY;

    let hours = Number(match[1]);
    const minutes = Number(match[2] || 0);
    const meridiem = match[3]?.toUpperCase();
    if (meridiem) hours = (hours % 12) + (meridiem === "PM" ? 12 : 0);
    return hours * 60 + minutes;
  };

  useEffect(() => {
    const fetchStaffAndAssignments = async () => {
      try {
        const staffResponse = await fetch("/api/staff");
        if (staffResponse.ok) {
          const staffData = await staffResponse.json();
          setStaffList(staffData || []);
        }
      } catch (err) {
        console.warn("Failed to fetch staff:", err);
      }

      try {
        const assignmentsResponse = await fetch("/api/assignments");
        if (assignmentsResponse.ok) {
          const assignmentsData: ActivityAssignment[] = await assignmentsResponse.json();
          const assignmentMap = new Map<string, TableAssignment>();

          for (const assignment of assignmentsData) {
            const key = `${assignment.assignment_type}-${assignment.assignment_key}-${assignment.activity_date}`;
            const employees = assignment.employees ? assignment.employees.split(",") : [];
            const vehicles: ActivityVanAssignment[] = assignment.vehicles
              ? JSON.parse(assignment.vehicles)
              : [];
            assignmentMap.set(key, {
              van: assignment.van,
              employees,
              notes: "",
              vehicles: vehicles.length ? vehicles : assignment.assignment_type === "activity" && assignment.van
                ? [{ van: assignment.van, employees }]
                : [],
            });
          }

          setTableAssignments(assignmentMap);
        }
      } catch (err) {
        console.warn("Failed to fetch assignments:", err);
      }
    };

    fetchStaffAndAssignments();
  }, []);

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        setError("");

        const toursResponse = await fetch("/api/tours");
        if (!toursResponse.ok) {
          throw new Error("Failed to fetch tours");
        }
        const tours: Tour[] = await toursResponse.json();

        const activityMap = new Map<string, Map<string, GuestActivityRow>>();
        const allTourGuests: GuestActivityRow[] = [];

        // Parse activity notes if they exist
        const activityNotesMap = new Map<string, { [key: string]: string }>();

        for (const tour of tours) {
          if (tour.activity_notes) {
            try {
              activityNotesMap.set(tour.id, JSON.parse(tour.activity_notes));
            } catch {
              activityNotesMap.set(tour.id, {});
            }
          } else {
            activityNotesMap.set(tour.id, {});
          }
        }
        setActivityNotesByTour(activityNotesMap);

        for (const tour of tours) {
          const tourArrivalData = extractDateAndTime(tour.arrival);
          const tourDepartureData = extractDateAndTime(tour.departure);
          const flightGroups = getTourFlightGroups(tour);
          const activityGuestName = flightGroups.map((group) => group.leader).filter(Boolean).join(" / ") || tour.name;
          const stayArrival = tourArrivalData.date;
          const stayDeparture = tourDepartureData.date;
          const guestBaseRow: GuestActivityRow = {
            tourId: tour.id,
            guestName: activityGuestName,
            language: tour.language,
            pax: tour.pax,
            tourName: tour.name,
            invoiceNumber: tour.invoice,
            agent: tour.agent,
            tourDuration: getStayProgress(tour.arrival, tour.departure, tour.activity_schedule, tour.td, today),
            activitySchedule: tour.activity_schedule,
            fallbackDuration: tour.td,
            stayArrival,
            stayDeparture,
            scheduleAnchor: getTourScheduleStartDate(tour),
            arrival: tourArrivalData.date,
            arrivalTime: tourArrivalData.time,
            arrivalFlight: tourArrivalData.flight,
            departure: tourDepartureData.date,
            departureTime: tourDepartureData.time,
            departureFlight: tourDepartureData.flight,
            accommodation: tour.accommodation,
            departureAccommodation: tour.accommodation,
            arrival_notes: tour.arrival_notes || "",
            departure_notes: tour.departure_notes || "",
            flightGroups,
          };
          const hotelStays = getHotelStays(tour.hotel_stays);
          const hotelByDate = new Map(hotelStays.map((stay) => [stay.date, stay.hotel.trim()]));
          const getHotelForDate = (date: string) => {
            if (hotelByDate.size === 0) return tour.accommodation || "Not specified";
            return hotelByDate.get(date)?.trim() || "Not specified";
          };
          guestBaseRow.accommodation = getHotelForDate(tourArrivalData.date);
          guestBaseRow.departureAccommodation = getHotelForDate(getDateOffset(tourDepartureData.date, -1));
          for (const group of flightGroups) {
            const arrivalData = extractDateAndTime(group.arrival);
            const departureData = extractDateAndTime(group.departure);
            allTourGuests.push({
              ...guestBaseRow,
              guestName: group.leader || tour.name,
              pax: group.pax,
              flightGroupId: group.id,
              arrival: arrivalData.date,
              arrivalTime: arrivalData.time,
              arrivalFlight: arrivalData.flight,
              departure: departureData.date,
              departureTime: departureData.time,
              departureFlight: departureData.flight,
              arrival_notes: group.arrival_notes,
              departure_notes: group.departure_notes,
              accommodation: getHotelForDate(arrivalData.date),
              departureAccommodation: getHotelForDate(getDateOffset(departureData.date, -1)),
            });
          }

          try {
            const scheduleResponse = await fetch(`/api/tours/${tour.id}/schedule`);
            if (scheduleResponse.ok) {
              const scheduleData = await scheduleResponse.json();
              const schedule: ActivitySchedule = scheduleData.schedule || {};
              guestBaseRow.activitySchedule = schedule;
              const bookedNights = getBookedNights(tour.arrival, tour.departure, tour.td);
              const lastContactDayIndex = getLastContactDayIndex(schedule, bookedNights);
              guestBaseRow.tourDuration = getStayProgress(tour.arrival, tour.departure, schedule, tour.td, today);

              for (const [dayIndexStr, dayData] of Object.entries(schedule)) {
                const dayIndex = parseInt(dayIndexStr);
                const allActivities = [
                  ...(dayData.plannedActivities || []),
                  ...(dayData.arrivalActivities || []),
                  ...(dayData.hotelActivities || []),
                ];

                for (const activity of allActivities) {
                  for (const [key, timingData] of Object.entries(ACTIVITY_TIMINGS)) {
                    if (timingData.name === activity.name) {
                      if (!activityMap.has(key)) {
                        activityMap.set(key, new Map());
                      }

                      // Calculate the actual activity date
                      const activityDateStr = getDateOffset(getTourScheduleStartDate(tour), dayIndex);

                      const tourActivityNotes = activityNotesMap.get(tour.id) || {};
                      const activityNote = tourActivityNotes[timingData.name] || "";

                      const guestRow: GuestActivityRow = {
                        ...guestBaseRow,
                        activityTiming: activity.timings?.[0] || "",
                        dayNumber: dayIndex + 1,
                        activityDate: activityDateStr,
                        accommodation: getHotelForDate(activityDateStr),
                        activityName: timingData.name,
                        activityParticipants: Math.min(
                          Math.max(1, Math.floor(activity.participants ?? tour.pax)),
                          Math.max(1, tour.pax),
                        ),
                        activityNotes: activityNote,
                        gearCollectionReminder: lastContactDayIndex !== null && dayIndex === lastContactDayIndex
                          ? GEAR_COLLECTION_REMINDER
                          : undefined,
                      };

                      activityMap.get(key)!.set(`${tour.id}-${activityDateStr}`, guestRow);
                      break;
                    }
                  }
                }
              }
            }
          } catch (err) {
            console.warn(`Failed to fetch schedule for tour ${tour.id}:`, err);
          }
        }

        const result: ActivityData[] = [];
        for (const [key, timingData] of Object.entries(ACTIVITY_TIMINGS)) {
          const guestMap = activityMap.get(key);
          const guests: GuestActivityRow[] = guestMap
            ? Array.from(guestMap.values()).sort((a, b) =>
                (a.activityDate || "").localeCompare(b.activityDate || "") || a.guestName.localeCompare(b.guestName),
              )
            : [];
          result.push({
            activityKey: key,
            activityName: timingData.name,
            guests,
          });
        }

        result.sort((a, b) => b.guests.length - a.guests.length);
        setActivitiesData(result);
        setAllTourGuests(allTourGuests);
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : "Unknown error occurred";
        setError(errorMessage);
        console.error("Summary fetch error:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
        <span className="ml-2 text-gray-600">Loading activity data...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-lg border border-red-200 p-6 max-w-md">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-medium text-red-900">Error loading data</p>
              <p className="text-red-700 text-sm mt-1">{error}</p>
            </div>
          </div>
        </div>
      </div>
    );
  }


  // Filter guests based on date range
  const uniqueGuestsByTour = Array.from(new Map(allTourGuests.map((guest) => [
    guest.flightGroupId ? `${guest.tourId}-${guest.flightGroupId}` : `${guest.tourName}-${guest.invoiceNumber}`,
    guest,
  ])).values());

  const arrivals = uniqueGuestsByTour.filter((guest) => {
    if (!guest.arrival) return false;
    return guest.arrival >= filterFromDate && guest.arrival <= filterToDate;
  }).sort((a, b) => a.arrival.localeCompare(b.arrival) || getTimeInMinutes(a.arrivalTime) - getTimeInMinutes(b.arrivalTime));

  const departures = uniqueGuestsByTour.filter((guest) => {
    if (!guest.departure) return false;
    return guest.departure >= filterFromDate && guest.departure <= filterToDate;
  }).sort((a, b) => a.departure.localeCompare(b.departure) || getTimeInMinutes(a.departureTime) - getTimeInMinutes(b.departureTime));

  console.log("Date filter:", { filterFromDate, filterToDate });
  console.log("Arrivals:", arrivals.length);
  console.log("Departures:", departures.length);

  const filteredActivities = activitiesData.map((activity) => ({
    ...activity,
    guests: (activity.guests || []).filter((guest) => {
      // Use activityDate if available (for scheduled activities), otherwise use arrival date
      const dateToCheck = guest.activityDate || guest.arrival;
      if (!dateToCheck) return false;
      return dateToCheck >= filterFromDate && dateToCheck <= filterToDate;
    }),
  }));
  const arrivalAssignmentKey = `arrival-arrival-${filterFromDate}`;
  const departureAssignmentKey = `departure-departure-${filterToDate}`;
  const arrivalAssignment = tableAssignments.get(arrivalAssignmentKey) || { van: "", employees: [], notes: "", vehicles: [] };
  const departureAssignment = tableAssignments.get(departureAssignmentKey) || { van: "", employees: [], notes: "", vehicles: [] };
  const arrivalVehicles = getActivityVehicleAssignments(arrivalAssignment);
  const departureVehicles = getActivityVehicleAssignments(departureAssignment);

  return (
    <div className="min-h-screen bg-gray-50 p-4 pt-6">
      <div className="max-w-full mx-auto">
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-gray-900">Summary</h1>
          <p className="text-gray-600 mt-1">Complete guest and activity overview</p>
        </div>

        {/* Date Filter */}
        <div className="bg-white rounded-lg border border-gray-200 p-4 mb-6 shadow-sm">
          <div className="flex flex-wrap gap-4 items-end">
            <div className="flex-1 min-w-[200px]">
              <label className="block text-sm font-medium text-gray-700 mb-2">From Date</label>
              <input
                type="date"
                value={filterFromDate}
                onChange={(e) => setFilterFromDate(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div className="flex-1 min-w-[200px]">
              <label className="block text-sm font-medium text-gray-700 mb-2">To Date</label>
              <input
                type="date"
                value={filterToDate}
                onChange={(e) => setFilterToDate(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <button
              onClick={() => {
                const today = new Date();
                const year = today.getFullYear();
                const month = String(today.getMonth() + 1).padStart(2, "0");
                const date = String(today.getDate()).padStart(2, "0");
                const todayStr = `${year}-${month}-${date}`;
                setFilterFromDate(todayStr);
                setFilterToDate(todayStr);
              }}
              className="px-4 py-2 bg-gray-600 text-white rounded-md hover:bg-gray-700 text-sm font-medium"
            >
              Reset to Today
            </button>
            <button
              onClick={async () => {
                const XLSX = await import("xlsx-js-style");
                const workbook = XLSX.utils.book_new();
                const overviewSheet = XLSX.utils.aoa_to_sheet([
                  ["Summary Report"],
                  ["From Date", filterFromDate],
                  ["To Date", filterToDate],
                  ["Arrivals", arrivals.length],
                  ["Arrival Pax", arrivals.reduce((sum, guest) => sum + (guest.pax || 0), 0)],
                  ["Departures", departures.length],
                  ["Departure Pax", departures.reduce((sum, guest) => sum + (guest.pax || 0), 0)],
                  ["Activity Participants", filteredActivities.reduce((sum, activity) => sum + activity.guests.reduce((total, guest) => total + (guest.activityParticipants ?? guest.pax ?? 0), 0), 0)],
                ]);
                const arrivalsSheet = XLSX.utils.aoa_to_sheet([
                  ["Name", "Language", "Pax", "Tour Duration", "Hotel", "Agent", "Arrival Date", "Arrival Time", "Arrival Flight", "Notes"],
                  ...arrivals.map((guest) => [guest.guestName, guest.language, guest.pax, getGuestStayProgress(guest), guest.accommodation, guest.agent, guest.arrival, guest.arrivalTime, guest.arrivalFlight, guest.arrival_notes || ""]),
                ]);
                const departuresSheet = XLSX.utils.aoa_to_sheet([
                  ["Name", "Language", "Pax", "Tour Duration", "Hotel", "Agent", "Departure Date", "Departure Time", "Departure Flight", "Notes"],
                  ...departures.map((guest) => [guest.guestName, guest.language, guest.pax, getGuestStayProgress(guest), guest.departureAccommodation, guest.agent, guest.departure, guest.departureTime, guest.departureFlight, guest.departure_notes || ""]),
                ]);
                const activitySheetRows: (string | number)[][] = [
                  ["ACTIVITY PARTICIPANT REPORT"],
                  ["Date Range", `${filterFromDate} to ${filterToDate}`],
                  ["Activity Types", filteredActivities.filter((activity) => activity.guests.length > 0).length],
                  ["Activity Guest Entries", filteredActivities.reduce((sum, activity) => sum + activity.guests.length, 0)],
                  [],
                ];
                const activitySectionMerges: ReturnType<typeof XLSX.utils.decode_range>[] = [];
                const accommodationSectionMerges: ReturnType<typeof XLSX.utils.decode_range>[] = [];
                const activitySectionRows: number[] = [];
                const accommodationSectionRows: number[] = [];
                const activityHeaderRows: number[] = [];
                const activityGuestRows: number[] = [];
                const activityHeaders = ["No.", "Guest", "Language", "Pax", "Activity Participants", "Tour", "Invoice", "Agent", "Activity Date", "Day", "Time", "Arrival", "Departure", "Activity Notes"];

                for (const activity of filteredActivities) {
                  if (activity.guests.length === 0) continue;
                  const activityParticipantTotal = activity.guests.reduce((sum, guest) => sum + (guest.activityParticipants ?? guest.pax ?? 0), 0);
                  activitySheetRows.push([`${activity.activityName} — ${activity.guests.length} guest${activity.guests.length !== 1 ? "s" : ""} scheduled (${activityParticipantTotal} participants)`]);
                  activitySectionRows.push(activitySheetRows.length);
                  activitySectionMerges.push(XLSX.utils.decode_range(`A${activitySheetRows.length}:N${activitySheetRows.length}`));

                  for (const [accommodation, guests] of groupGuestsByAccommodation(activity.guests)) {
                    const hotelParticipantTotal = guests.reduce((sum, guest) => sum + (guest.activityParticipants ?? guest.pax ?? 0), 0);
                    activitySheetRows.push([`${accommodation} — ${guests.length} guest${guests.length !== 1 ? "s" : ""} (${hotelParticipantTotal} participants)`]);
                    accommodationSectionRows.push(activitySheetRows.length);
                    accommodationSectionMerges.push(XLSX.utils.decode_range(`A${activitySheetRows.length}:N${activitySheetRows.length}`));
                    activitySheetRows.push(activityHeaders);
                    activityHeaderRows.push(activitySheetRows.length);
                    guests.forEach((guest, index) => {
                      activitySheetRows.push([
                        index + 1,
                        guest.guestName,
                        guest.language,
                        guest.pax,
                        guest.activityParticipants ?? guest.pax,
                        guest.tourName,
                        guest.invoiceNumber,
                        guest.agent,
                        guest.activityDate || guest.arrival,
                        guest.dayNumber || "",
                        guest.activityTiming || "",
                        [guest.arrival, guest.arrivalTime, guest.arrivalFlight].filter(Boolean).join(" "),
                        [guest.departure, guest.departureTime, guest.departureFlight].filter(Boolean).join(" "),
                        [guest.activityNotes, guest.gearCollectionReminder].filter(Boolean).join("\n"),
                      ]);
                      activityGuestRows.push(activitySheetRows.length);
                    });
                    activitySheetRows.push([]);
                  }
                }

                const activitiesSheet = XLSX.utils.aoa_to_sheet(activitySheetRows);
                activitiesSheet["!merges"] = [
                  XLSX.utils.decode_range("A1:N1"),
                  ...activitySectionMerges,
                  ...accommodationSectionMerges,
                ];
                activitiesSheet["!rows"] = [{ hpt: 32 }, { hpt: 22 }, { hpt: 22 }, { hpt: 22 }];
                const activityCellBorder = {
                  top: { style: "thin", color: { rgb: "B8C7D8" } },
                  bottom: { style: "thin", color: { rgb: "B8C7D8" } },
                  left: { style: "medium", color: { rgb: "6B8299" } },
                  right: { style: "medium", color: { rgb: "6B8299" } },
                };
                const activityHeaderStyle = {
                  fill: { fgColor: { rgb: "4472C4" } },
                  font: { name: "Aptos", sz: 10, bold: true, color: { rgb: "FFFFFF" } },
                  alignment: { horizontal: "center", vertical: "center", wrapText: true },
                  border: activityCellBorder,
                };
                for (let column = 0; column < 14; column += 1) {
                  const titleCell = XLSX.utils.encode_cell({ r: 0, c: column });
                  if (!activitiesSheet[titleCell]) activitiesSheet[titleCell] = { t: "z" };
                  activitiesSheet[titleCell].s = {
                    fill: { fgColor: { rgb: "17365D" } },
                    font: { name: "Aptos Display", sz: 16, bold: true, color: { rgb: "FFFFFF" } },
                    alignment: { vertical: "center", horizontal: "left" },
                  };
                }
                for (let row = 1; row <= 3; row += 1) {
                  for (let column = 0; column < 14; column += 1) {
                    const cell = activitiesSheet[XLSX.utils.encode_cell({ r: row, c: column })];
                    if (cell) cell.s = {
                      fill: { fgColor: { rgb: row % 2 === 1 ? "DCE6F1" : "EAF1F8" } },
                      font: { name: "Aptos", sz: 10, bold: column === 0 || column === 1, color: { rgb: "17365D" } },
                      alignment: { vertical: "center" },
                      border: activityCellBorder,
                    };
                  }
                }
                for (const row of activitySectionRows) {
                  activitiesSheet["!rows"][row - 1] = { hpt: 26 };
                  for (let column = 0; column < 14; column += 1) {
                    const cellRef = XLSX.utils.encode_cell({ r: row - 1, c: column });
                    if (!activitiesSheet[cellRef]) activitiesSheet[cellRef] = { t: "z" };
                    activitiesSheet[cellRef].s = {
                      fill: { fgColor: { rgb: "17365D" } },
                      font: { name: "Aptos", sz: 12, bold: true, color: { rgb: "FFFFFF" } },
                      alignment: { vertical: "center" },
                    };
                  }
                }
                for (const row of accommodationSectionRows) {
                  activitiesSheet["!rows"][row - 1] = { hpt: 23 };
                  for (let column = 0; column < 14; column += 1) {
                    const cellRef = XLSX.utils.encode_cell({ r: row - 1, c: column });
                    if (!activitiesSheet[cellRef]) activitiesSheet[cellRef] = { t: "z" };
                    activitiesSheet[cellRef].s = {
                      fill: { fgColor: { rgb: "DDEBF7" } },
                      font: { name: "Aptos", sz: 10, bold: true, color: { rgb: "1F4E78" } },
                      alignment: { vertical: "center" },
                      border: {
                        top: { style: "medium", color: { rgb: "6B8299" } },
                        bottom: { style: "medium", color: { rgb: "6B8299" } },
                      },
                    };
                  }
                }
                for (const row of activityHeaderRows) {
                  activitiesSheet["!rows"][row - 1] = { hpt: 24 };
                  for (let column = 0; column < 14; column += 1) {
                    const cell = activitiesSheet[XLSX.utils.encode_cell({ r: row - 1, c: column })];
                    if (cell) cell.s = activityHeaderStyle;
                  }
                }
                for (const [index, row] of activityGuestRows.entries()) {
                  activitiesSheet["!rows"][row - 1] = { hpt: 24 };
                  for (let column = 0; column < 14; column += 1) {
                    const cell = activitiesSheet[XLSX.utils.encode_cell({ r: row - 1, c: column })];
                    if (!cell) continue;
                    cell.s = {
                      fill: { fgColor: { rgb: index % 2 === 0 ? "FFFFFF" : "F1F6FB" } },
                      font: { name: "Aptos", sz: 10, color: { rgb: "24364B" } },
                      alignment: { vertical: "center", horizontal: [0, 3, 4, 8, 9].includes(column) ? "center" : "left", wrapText: [1, 11, 12, 13].includes(column) },
                      border: activityCellBorder,
                    };
                  }
                }
                const assignmentsSheet = XLSX.utils.aoa_to_sheet([
                  ["Assignment", "Van", "Staff", "Notes"],
                  ...Array.from(tableAssignments)
                    .filter(([key]) => {
                      const assignmentDate = key.match(/\d{4}-\d{2}-\d{2}$/)?.[0];
                      return assignmentDate && assignmentDate >= filterFromDate && assignmentDate <= filterToDate;
                    })
                    .map(([key, assignment]) => {
                      const vehicles = getActivityVehicleAssignments(assignment);
                      return [
                        key,
                        vehicles.map((vehicle, index) => vehicle.van || `Van ${index + 1}`).join(", "),
                        vehicles.map((vehicle) => vehicle.employees.join(", ") || "-").join("; "),
                        assignment.notes,
                      ];
                    }),
                ]);
                overviewSheet["!cols"] = [{ wch: 28 }, { wch: 24 }];
                arrivalsSheet["!cols"] = [{ wch: 26 }, { wch: 14 }, { wch: 8 }, { wch: 16 }, { wch: 22 }, { wch: 18 }, { wch: 14 }, { wch: 14 }, { wch: 18 }, { wch: 32 }];
                departuresSheet["!cols"] = arrivalsSheet["!cols"];
                activitiesSheet["!cols"] = [{ wch: 8 }, { wch: 26 }, { wch: 14 }, { wch: 8 }, { wch: 20 }, { wch: 24 }, { wch: 16 }, { wch: 18 }, { wch: 14 }, { wch: 8 }, { wch: 24 }, { wch: 28 }, { wch: 28 }, { wch: 32 }];
                assignmentsSheet["!cols"] = [{ wch: 36 }, { wch: 18 }, { wch: 36 }, { wch: 32 }];
                XLSX.utils.book_append_sheet(workbook, overviewSheet, "Overview");
                XLSX.utils.book_append_sheet(workbook, arrivalsSheet, "Arrivals");
                XLSX.utils.book_append_sheet(workbook, departuresSheet, "Departures");
                XLSX.utils.book_append_sheet(workbook, activitiesSheet, "Activities");
                XLSX.utils.book_append_sheet(workbook, assignmentsSheet, "Assignments");
                XLSX.writeFile(workbook, `summary-hotel-sections-${filterFromDate}-to-${filterToDate}.xlsx`);
              }}
              className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 text-sm font-medium flex items-center gap-2"
            >
              <FileSpreadsheet size={16} /> Export Excel
            </button>
            <button
              onClick={() => {
                const printWindow = window.open("", "", "height=900,width=1200");
                if (!printWindow) {
                  alert("Failed to open print window");
                  return;
                }

                const arrivalsTableRows = arrivals.map((guest) => `
                  <tr>
                    <td style="padding: 8px; font-size: 11px; border: 1px solid #ddd;">${escapeHtml(guest.guestName)}</td>
                    <td style="padding: 8px; font-size: 11px; border: 1px solid #ddd;">${escapeHtml(guest.language)}</td>
                    <td style="padding: 8px; font-size: 11px; border: 1px solid #ddd; text-align: center;">${guest.pax}</td>
                    <td style="padding: 8px; font-size: 11px; border: 1px solid #ddd;">${escapeHtml(getGuestStayProgress(guest) || "-")}</td>
                    <td style="padding: 8px; font-size: 11px; border: 1px solid #ddd;">${escapeHtml(guest.accommodation)}</td>
                    <td style="padding: 8px; font-size: 11px; border: 1px solid #ddd;">${escapeHtml(guest.agent)}</td>
                    <td style="padding: 8px; font-size: 11px; border: 1px solid #ddd;">${escapeHtml(guest.arrivalTime || "-")}</td>
                    <td style="padding: 8px; font-size: 11px; border: 1px solid #ddd;">${escapeHtml(guest.arrivalFlight || "-")}</td>
                    <td style="padding: 8px; font-size: 11px; border: 1px solid #ddd;">${escapeHtml(guest.arrival_notes || "-")}</td>
                  </tr>
                `).join("");

                const departuresTableRows = departures.map((guest) => `
                  <tr>
                    <td style="padding: 8px; font-size: 11px; border: 1px solid #ddd;">${escapeHtml(guest.guestName)}</td>
                    <td style="padding: 8px; font-size: 11px; border: 1px solid #ddd;">${escapeHtml(guest.language)}</td>
                    <td style="padding: 8px; font-size: 11px; border: 1px solid #ddd; text-align: center;">${guest.pax}</td>
                    <td style="padding: 8px; font-size: 11px; border: 1px solid #ddd;">${escapeHtml(getGuestStayProgress(guest) || "-")}</td>
                    <td style="padding: 8px; font-size: 11px; border: 1px solid #ddd;">${escapeHtml(guest.departureAccommodation)}</td>
                    <td style="padding: 8px; font-size: 11px; border: 1px solid #ddd;">${escapeHtml(guest.agent)}</td>
                    <td style="padding: 8px; font-size: 11px; border: 1px solid #ddd;">${escapeHtml(guest.departureTime || "-")}</td>
                    <td style="padding: 8px; font-size: 11px; border: 1px solid #ddd;">${escapeHtml(guest.departureFlight || "-")}</td>
                    <td style="padding: 8px; font-size: 11px; border: 1px solid #ddd;">${escapeHtml(guest.departure_notes || "-")}</td>
                  </tr>
                `).join("");

                let activitiesSections = "";
                filteredActivities.forEach((activity) => {
                  if (activity.guests.length === 0) return;
                  const activityParticipantCount = activity.guests.reduce((sum, guest) => sum + (guest.activityParticipants ?? guest.pax ?? 0), 0);
                  const isAuroraVillage = activity.activityKey === "aurora_village_activity";
                  let tableHeaders = "";
                  let tableRows = "";

                  if (isAuroraVillage) {
                    tableHeaders = `
                      <tr style="background-color: #f3f4f6; border: 1px solid #ddd;">
                        <th style="padding: 8px; font-size: 11px; font-weight: bold; border: 1px solid #ddd;">No.</th>
                        <th style="padding: 8px; font-size: 11px; font-weight: bold; border: 1px solid #ddd;">Name</th>
                        <th style="padding: 8px; font-size: 11px; font-weight: bold; border: 1px solid #ddd;">Language</th>
                        <th style="padding: 8px; font-size: 11px; font-weight: bold; border: 1px solid #ddd; text-align: center;">Pax</th>
                        <th style="padding: 8px; font-size: 11px; font-weight: bold; border: 1px solid #ddd; text-align: center;">Activity Participants</th>
                        <th style="padding: 8px; font-size: 11px; font-weight: bold; border: 1px solid #ddd;">T/D</th>
                        <th style="padding: 8px; font-size: 11px; font-weight: bold; border: 1px solid #ddd;">Hotel</th>
                        <th style="padding: 8px; font-size: 11px; font-weight: bold; border: 1px solid #ddd;">Agent</th>
                        <th style="padding: 8px; font-size: 11px; font-weight: bold; border: 1px solid #ddd;">Arrival Time</th>
                        <th style="padding: 8px; font-size: 11px; font-weight: bold; border: 1px solid #ddd;">Arrival Flight</th>
                        <th style="padding: 8px; font-size: 11px; font-weight: bold; border: 1px solid #ddd;">Departure Time</th>
                        <th style="padding: 8px; font-size: 11px; font-weight: bold; border: 1px solid #ddd;">Departure Flight</th>
                        <th style="padding: 8px; font-size: 11px; font-weight: bold; border: 1px solid #ddd;">Notes</th>
                      </tr>
                    `;
                    tableRows = groupGuestsByAccommodation(activity.guests).map(([accommodation, guests]) => {
                      const participantCount = guests.reduce((sum, guest) => sum + (guest.activityParticipants ?? guest.pax ?? 0), 0);
                      const accommodationHeader = `<tr class="hotel-group-row"><th colspan="13">${escapeHtml(accommodation)} — ${guests.length} guest${guests.length !== 1 ? "s" : ""} (${participantCount} participants)</th></tr>`;
                      const guestRows = guests.map((guest, index) => `
                      <tr>
                        <td style="padding: 8px; font-size: 11px; border: 1px solid #ddd; text-align: center;">${index + 1}</td>
                        <td style="padding: 8px; font-size: 11px; border: 1px solid #ddd;">${escapeHtml(guest.guestName)}<br/><small>${escapeHtml(guest.activityDate || "-")}</small></td>
                        <td style="padding: 8px; font-size: 11px; border: 1px solid #ddd;">${escapeHtml(guest.language)}</td>
                        <td style="padding: 8px; font-size: 11px; border: 1px solid #ddd; text-align: center;">${guest.pax}</td>
                        <td style="padding: 8px; font-size: 11px; border: 1px solid #ddd; text-align: center;">${guest.activityParticipants ?? guest.pax}</td>
                        <td style="padding: 8px; font-size: 11px; border: 1px solid #ddd;">${escapeHtml(getGuestStayProgress(guest) || "-")}</td>
                        <td style="padding: 8px; font-size: 11px; border: 1px solid #ddd;">${escapeHtml(guest.accommodation)}</td>
                        <td style="padding: 8px; font-size: 11px; border: 1px solid #ddd;">${escapeHtml(guest.agent)}</td>
                        <td style="padding: 8px; font-size: 11px; border: 1px solid #ddd;">${escapeHtml(guest.arrivalTime || "-")}</td>
                        <td style="padding: 8px; font-size: 11px; border: 1px solid #ddd;">${escapeHtml(guest.arrivalFlight || "-")}</td>
                        <td style="padding: 8px; font-size: 11px; border: 1px solid #ddd;">${escapeHtml(guest.departureTime || "-")}</td>
                        <td style="padding: 8px; font-size: 11px; border: 1px solid #ddd;">${escapeHtml(guest.departureFlight || "-")}</td>
                        <td style="padding: 8px; font-size: 11px; border: 1px solid #ddd;">${escapeHtml([guest.arrival_notes || guest.departure_notes, guest.gearCollectionReminder].filter(Boolean).join(" | ") || "-")}</td>
                      </tr>
                    `).join("");
                      return `${accommodationHeader}${guestRows}`;
                    }).join("");
                  } else {
                    tableHeaders = `
                      <tr style="background-color: #f3f4f6; border: 1px solid #ddd;">
                        <th style="padding: 8px; font-size: 11px; font-weight: bold; border: 1px solid #ddd;">No.</th>
                        <th style="padding: 8px; font-size: 11px; font-weight: bold; border: 1px solid #ddd;">Name</th>
                        <th style="padding: 8px; font-size: 11px; font-weight: bold; border: 1px solid #ddd;">Language</th>
                        <th style="padding: 8px; font-size: 11px; font-weight: bold; border: 1px solid #ddd; text-align: center;">Pax</th>
                        <th style="padding: 8px; font-size: 11px; font-weight: bold; border: 1px solid #ddd; text-align: center;">Activity Participants</th>
                        <th style="padding: 8px; font-size: 11px; font-weight: bold; border: 1px solid #ddd;">Tour</th>
                        <th style="padding: 8px; font-size: 11px; font-weight: bold; border: 1px solid #ddd;">Invoice</th>
                        <th style="padding: 8px; font-size: 11px; font-weight: bold; border: 1px solid #ddd;">Agent</th>
                        <th style="padding: 8px; font-size: 11px; font-weight: bold; border: 1px solid #ddd;">Hotel</th>
                        <th style="padding: 8px; font-size: 11px; font-weight: bold; border: 1px solid #ddd;">Arrival</th>
                        <th style="padding: 8px; font-size: 11px; font-weight: bold; border: 1px solid #ddd;">Departure</th>
                        <th style="padding: 8px; font-size: 11px; font-weight: bold; border: 1px solid #ddd;">Notes</th>
                      </tr>
                    `;
                    tableRows = groupGuestsByAccommodation(activity.guests).map(([accommodation, guests]) => {
                      const participantCount = guests.reduce((sum, guest) => sum + (guest.activityParticipants ?? guest.pax ?? 0), 0);
                      const accommodationHeader = `<tr class="hotel-group-row"><th colspan="12">${escapeHtml(accommodation)} — ${guests.length} guest${guests.length !== 1 ? "s" : ""} (${participantCount} participants)</th></tr>`;
                      const guestRows = guests.map((guest, index) => {
                        const arrivalInfo = [guest.arrival, guest.arrivalTime].filter(Boolean).join(" ") + (guest.arrivalFlight ? ` | ${guest.arrivalFlight}` : "");
                        const departureInfo = [guest.departure, guest.departureTime].filter(Boolean).join(" ") + (guest.departureFlight ? ` | ${guest.departureFlight}` : "");
                        return `
                        <tr>
                          <td style="padding: 8px; font-size: 11px; border: 1px solid #ddd; text-align: center;">${index + 1}</td>
                          <td style="padding: 8px; font-size: 11px; border: 1px solid #ddd;">${escapeHtml(guest.guestName)}<br/><small>${escapeHtml(guest.activityDate || "-")}</small></td>
                        <td style="padding: 8px; font-size: 11px; border: 1px solid #ddd;">${escapeHtml(guest.language)}</td>
                          <td style="padding: 8px; font-size: 11px; border: 1px solid #ddd; text-align: center;">${guest.pax}</td>
                          <td style="padding: 8px; font-size: 11px; border: 1px solid #ddd; text-align: center;">${guest.activityParticipants ?? guest.pax}</td>
                          <td style="padding: 8px; font-size: 11px; border: 1px solid #ddd;">${escapeHtml(guest.tourName)}</td>
                          <td style="padding: 8px; font-size: 11px; border: 1px solid #ddd;">${escapeHtml(guest.invoiceNumber)}</td>
                          <td style="padding: 8px; font-size: 11px; border: 1px solid #ddd;">${escapeHtml(guest.agent)}</td>
                          <td style="padding: 8px; font-size: 11px; border: 1px solid #ddd;">${escapeHtml(guest.accommodation)}</td>
                          <td style="padding: 8px; font-size: 11px; border: 1px solid #ddd;">${escapeHtml(arrivalInfo)}</td>
                          <td style="padding: 8px; font-size: 11px; border: 1px solid #ddd;">${escapeHtml(departureInfo)}</td>
                          <td style="padding: 8px; font-size: 11px; border: 1px solid #ddd;">${escapeHtml([guest.arrival_notes || guest.departure_notes, guest.gearCollectionReminder].filter(Boolean).join(" | ") || "-")}</td>
                        </tr>
                      `;
                      }).join("");
                      return `${accommodationHeader}${guestRows}`;
                    }).join("");
                  }
                  const activityAssignment = tableAssignments.get(`activity-${activity.activityKey}-${filterFromDate}`) || { van: "", employees: [], notes: "", vehicles: [] };
                  const activityVehicleSummary = getActivityVehicleAssignments(activityAssignment)
                    .map((vehicle, index) => `${escapeHtml(vehicle.van || `Van ${index + 1}`)}: ${escapeHtml(vehicle.employees.join(", ") || "-")}`)
                    .join("<br/>") || "-";
                  activitiesSections += `
                    <div class="activity-block">
                      <h3 class="activity-title">${escapeHtml(activity.activityName)} (${activity.guests.length} guest${activity.guests.length !== 1 ? 's' : ''} scheduled, ${activityParticipantCount} participants)</h3>
                      <div class="assignment-strip">
                        <div><strong>Vans and staff</strong><br/>${activityVehicleSummary}</div>
                        ${activityAssignment.notes ? `<div><strong>Notes:</strong> ${escapeHtml(activityAssignment.notes)}</div>` : ""}
                      </div>
                      <table class="report-table activity-table">
                        <thead>${tableHeaders}</thead>
                        <tbody>${tableRows}</tbody>
                      </table>
                    </div>
                  `;
                });

                const htmlContent = `
                  <html>
                    <head>
                      <title>Summary Report</title>
                      <style>
                        @page { size: landscape; margin: 12mm 10mm; }
                        * { box-sizing: border-box; }
                        body { margin: 0; font-family: 'Segoe UI', Arial, sans-serif; color: #1e293b; background: #fff; font-size: 10px; }
                        .report-header { padding: 22px 26px; background: #142c4c; color: #fff; border-radius: 10px; margin-bottom: 16px; }
                        .eyebrow { margin: 0 0 5px; color: #9fc5ef; font-size: 9px; font-weight: 700; letter-spacing: 1.5px; text-transform: uppercase; }
                        h1 { margin: 0; color: #fff; font-size: 24px; font-weight: 700; letter-spacing: .2px; }
                        .date-range { margin: 7px 0 0; color: #d8e5f3; font-size: 11px; }
                        .summary-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin: 0 0 22px; }
                        .metric { padding: 12px 15px; border: 1px solid #d8e2ed; border-radius: 8px; background: #f7f9fc; }
                        .metric-label { display: block; margin-bottom: 4px; color: #64748b; font-size: 9px; font-weight: 700; letter-spacing: .6px; text-transform: uppercase; }
                        .metric-value { color: #17365d; font-size: 19px; font-weight: 700; }
                        h2 { margin: 24px 0 10px; padding: 8px 11px; border-left: 4px solid #047857; background: #edf7f2; color: #075c46; font-size: 14px; page-break-after: avoid; }
                        h2.arrival-heading { border-color: #27805d; background: #edf7f2; color: #075c46; }
                        h2.departure-heading { border-color: #c2414c; background: #fff1f1; color: #9f2734; }
                        h2.activity-heading { border-color: #315c91; background: #eef4fb; color: #214a79; }
                        table { width: 100%; border-collapse: collapse; margin: 8px 0 18px; font-size: 9px; }
                        .report-table th { padding: 7px 6px !important; border: 1px solid #cbd5e1 !important; background: #e7f2ec !important; color: #164e3b !important; font-size: 8px !important; font-weight: 700 !important; text-align: left; }
                        .departure-table th { background: #f9e9ea !important; color: #782b34 !important; }
                        .activity-table th { background: #e8eef7 !important; color: #1e3a5f !important; }
                        .activity-table .hotel-group-row th { padding: 7px 8px !important; border: 1px solid #aebfd3 !important; background: #dce8f5 !important; color: #1e3a5f !important; font-size: 9px !important; text-align: left !important; }
                        .report-table td { padding: 6px !important; border: 1px solid #d5dde6 !important; color: #26364a; font-size: 9px !important; vertical-align: top; }
                        .report-table tbody tr:nth-child(even) { background: #f6f8fb; }
                        .assignment-strip { margin: 0 0 9px; padding: 8px 10px; border: 1px solid #d7e2ee; border-radius: 6px; background: #f7f9fc; color: #475569; line-height: 1.5; }
                        .activity-block { margin: 16px 0 20px; page-break-inside: auto; }
                        .activity-title { margin: 0 0 8px; padding: 8px 10px; border-bottom: 2px solid #315c91; background: #f1f5fa; color: #214a79; font-size: 12px; page-break-after: avoid; }
                        .empty-state { padding: 12px; border: 1px dashed #cbd5e1; border-radius: 6px; color: #64748b; font-style: italic; }
                        thead { display: table-header-group; }
                        tr { page-break-inside: avoid; }
                        @media print {
                          body { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
                          .report-header { border-radius: 0; }
                          h2 { margin-top: 16px; }
                          .activity-block, .report-table { break-inside: auto; }
                        }
                      </style>
                    </head>
                    <body>
                      <header class="report-header">
                        <p class="eyebrow">Tour operations</p>
                        <h1>Summary Report</h1>
                        <p class="date-range">Reporting period: ${escapeHtml(filterFromDate)} – ${escapeHtml(filterToDate)}</p>
                      </header>
                      <div class="summary-grid">
                        <div class="metric"><span class="metric-label">Arrival passengers</span><span class="metric-value">${arrivals.reduce((sum, guest) => sum + (guest.pax || 0), 0)}</span></div>
                        <div class="metric"><span class="metric-label">Departure passengers</span><span class="metric-value">${departures.reduce((sum, guest) => sum + (guest.pax || 0), 0)}</span></div>
                        <div class="metric"><span class="metric-label">Activity participants</span><span class="metric-value">${filteredActivities.reduce((sum, activity) => sum + activity.guests.reduce((total, guest) => total + (guest.activityParticipants ?? guest.pax ?? 0), 0), 0)}</span></div>
                      </div>
                      ${(() => { const arrivalPaxCount = arrivals.reduce((sum, guest) => sum + (guest.pax || 0), 0); return `<h2 class="arrival-heading">Arrivals · ${arrivalPaxCount} passengers</h2>`; })()}
                      ${(() => {
                        const arrivalAssignment = tableAssignments.get(arrivalAssignmentKey) || { van: "", employees: [], notes: "", vehicles: [] };
                        return arrivals.length === 0 ? '<p class="empty-state">No arrivals in this period</p>' : `
                          <div class="assignment-strip"><strong>Vans and staff</strong><br/>${getVehicleAssignmentHtml(arrivalAssignment)}</div>
                          <table class="report-table arrival-table"><thead><tr><th>Name</th><th>Language</th><th>Pax</th><th>T/D</th><th>Hotel</th><th>Agent</th><th>Arrival Time</th><th>Arrival Flight</th><th>Notes</th></tr></thead><tbody>${arrivalsTableRows}</tbody></table>
                        `;
                      })()}
                      ${(() => { const departurePaxCount = departures.reduce((sum, guest) => sum + (guest.pax || 0), 0); return `<h2 class="departure-heading">Departures · ${departurePaxCount} passengers</h2>`; })()}
                      ${(() => {
                        const departureAssignment = tableAssignments.get(departureAssignmentKey) || { van: "", employees: [], notes: "", vehicles: [] };
                        return departures.length === 0 ? '<p class="empty-state">No departures in this period</p>' : `
                          <div class="assignment-strip"><strong>Vans and staff</strong><br/>${getVehicleAssignmentHtml(departureAssignment)}</div>
                          <table class="report-table departure-table"><thead><tr><th>Name</th><th>Language</th><th>Pax</th><th>T/D</th><th>Hotel</th><th>Agent</th><th>Departure Time</th><th>Departure Flight</th><th>Notes</th></tr></thead><tbody>${departuresTableRows}</tbody></table>
                        `;
                      })()}
                      <div><h2 class="activity-heading">Activities by Type</h2>${filteredActivities.every((a) => a.guests.length === 0) ? '<p class="empty-state">No activities scheduled in this period</p>' : activitiesSections}</div>
                    </body>
                  </html>
                `;

                printWindow.document.write(htmlContent);
                printWindow.document.close();
                setTimeout(() => { printWindow.print(); }, 250);
              }}
              className="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 text-sm font-medium flex items-center gap-2"
            >
              <Printer size={16} /> Print
            </button>
          </div>
          <p className="text-xs text-gray-500 mt-2">Showing data from {filterFromDate} to {filterToDate}</p>
        </div>

        {/* Arrivals Table */}
        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden shadow-sm mb-8">
          <div className="bg-gradient-to-r from-green-50 to-green-100 border-b border-green-200 px-6 py-4">
            <div className="flex justify-between items-start">
              <div>
                <h2 className="text-xl font-bold text-green-900">Arrivals</h2>
                <p className="text-sm text-green-700 mt-1">{arrivals.reduce((sum, guest) => sum + (guest.pax || 0), 0)} guest{arrivals.reduce((sum, guest) => sum + (guest.pax || 0), 0) !== 1 ? "s" : ""}</p>
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-3">
                {editingTableKey === "arrival" ? (
                  <>
                    <ActivityVehicleAssignmentEditor
                      vehicles={arrivalVehicles}
                      staffList={staffList}
                      editing
                      onChange={(vehicles) => updateVehicleAssignments(arrivalAssignmentKey, vehicles)}
                    />
                    <div className="flex gap-2">
                      <button
                        onClick={async () => {
                          const assignment = tableAssignments.get(arrivalAssignmentKey) || arrivalAssignment;
                          const vehicles = getActivityVehicleAssignments(assignment);
                          await saveTableAssignment("arrival", "arrival", filterFromDate, assignment.van, assignment.employees, vehicles);
                          setEditingTableKey(null);
                        }}
                        disabled={isSaving}
                        className="px-3 py-1 bg-green-600 text-white rounded text-sm hover:bg-green-700 disabled:bg-gray-400"
                      >
                        Save
                      </button>
                      <button
                        onClick={() => setEditingTableKey(null)}
                        className="px-3 py-1 bg-gray-400 text-white rounded text-sm hover:bg-gray-500"
                      >
                        Cancel
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="flex items-start justify-between gap-4">
                    <ActivityVehicleAssignmentEditor
                      vehicles={arrivalVehicles}
                      staffList={staffList}
                      editing={false}
                      onChange={() => undefined}
                    />
                    <button
                      onClick={() => setEditingTableKey("arrival")}
                      className="px-3 py-1 bg-blue-600 text-white rounded text-sm hover:bg-blue-700"
                    >
                      Assign
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="bg-gray-100 border-b border-gray-200">
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 border-r border-gray-200">Name</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 border-r border-gray-200">Language</th>
                  <th className="px-4 py-3 text-center text-xs font-semibold text-gray-700 border-r border-gray-200">Pax</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 border-r border-gray-200">T/D</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 border-r border-gray-200">Hotel</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 border-r border-gray-200">Agent</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 border-r border-gray-200">Arrival Time</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 border-r border-gray-200">Flight No.</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 border-r border-gray-200">Notes</th>
                </tr>
              </thead>
              <tbody>
                {arrivals.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-gray-500">
                      No arrivals scheduled for this date range
                    </td>
                  </tr>
                ) : (
                  arrivals.map((guest, idx) => {
                    const isEditing = editingNotes.get(`${guest.tourId}-${guest.flightGroupId || "primary"}`);
                    return (
                      <tr key={idx} className={`border-b border-gray-200 hover:bg-green-50 ${idx % 2 === 0 ? "bg-white" : "bg-gray-50"}`}>
                        <td className="px-4 py-3 text-sm text-gray-900 border-r border-gray-200 font-medium">{guest.guestName}</td>
                        <td className="px-4 py-3 text-sm text-gray-600 border-r border-gray-200">{guest.language}</td>
                        <td className="px-4 py-3 text-sm text-gray-900 text-center border-r border-gray-200 font-medium">{guest.pax}</td>
                        <td className="px-4 py-3 text-sm text-gray-600 border-r border-gray-200">{getGuestStayProgress(guest)}</td>
                        <td className="px-4 py-3 text-sm text-gray-600 border-r border-gray-200">{guest.accommodation}</td>
                        <td className="px-4 py-3 text-sm text-gray-600 border-r border-gray-200">{guest.agent}</td>
                        <td className="px-4 py-3 text-sm text-gray-600 border-r border-gray-200">{guest.arrivalTime || "-"}</td>
                        <td className="px-4 py-3 text-sm text-gray-600 border-r border-gray-200">{guest.arrivalFlight || "-"}</td>
                        <td className="px-4 py-3 text-sm border-r border-gray-200">
                          {isEditing ? (
                            <div className="flex gap-1 items-center">
                              <input
                                type="text"
                                value={isEditing.arrival_notes}
                                onChange={(e) => {
                                  const updated = new Map(editingNotes);
                                  updated.set(`${guest.tourId}-${guest.flightGroupId || "primary"}`, { ...isEditing, arrival_notes: e.target.value });
                                  setEditingNotes(updated);
                                }}
                                placeholder="Add note..."
                                className="flex-1 px-2 py-1 text-xs border border-gray-300 rounded focus:ring-2 focus:ring-green-500 focus:border-transparent"
                              />
                              <button
                                onClick={() => saveGuestNotes(guest, isEditing.arrival_notes, isEditing.departure_notes)}
                                disabled={isSaving}
                                className="px-2 py-1 bg-green-600 text-white text-xs rounded hover:bg-green-700 disabled:bg-gray-400"
                              >
                                ✓
                              </button>
                              <button
                                onClick={() => {
                                  const updated = new Map(editingNotes);
                                  updated.delete(`${guest.tourId}-${guest.flightGroupId || "primary"}`);
                                  setEditingNotes(updated);
                                }}
                                className="px-2 py-1 bg-gray-400 text-white text-xs rounded hover:bg-gray-500"
                              >
                                ✕
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={() => {
                                const updated = new Map(editingNotes);
                                updated.set(`${guest.tourId}-${guest.flightGroupId || "primary"}`, {
                                  arrival_notes: guest.arrival_notes || "",
                                  departure_notes: guest.departure_notes || "",
                                });
                                setEditingNotes(updated);
                              }}
                              className="text-xs text-gray-600 hover:text-gray-900 hover:underline cursor-pointer"
                            >
                              {guest.arrival_notes ? "✎ " + guest.arrival_notes.substring(0, 30) + (guest.arrival_notes.length > 30 ? "..." : "") : "Add note"}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Departures Table */}
        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden shadow-sm mb-8">
          <div className="bg-gradient-to-r from-red-50 to-red-100 border-b border-red-200 px-6 py-4">
            <div className="flex justify-between items-start">
              <div>
                <h2 className="text-xl font-bold text-red-900">Departures</h2>
                <p className="text-sm text-red-700 mt-1">{departures.reduce((sum, guest) => sum + (guest.pax || 0), 0)} guest{departures.reduce((sum, guest) => sum + (guest.pax || 0), 0) !== 1 ? "s" : ""}</p>
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-3">
                {editingTableKey === "departure" ? (
                  <>
                    <ActivityVehicleAssignmentEditor
                      vehicles={departureVehicles}
                      staffList={staffList}
                      editing
                      onChange={(vehicles) => updateVehicleAssignments(departureAssignmentKey, vehicles)}
                    />
                    <div className="flex gap-2">
                      <button
                        onClick={async () => {
                          const assignment = tableAssignments.get(departureAssignmentKey) || departureAssignment;
                          const vehicles = getActivityVehicleAssignments(assignment);
                          await saveTableAssignment("departure", "departure", filterToDate, assignment.van, assignment.employees, vehicles);
                          setEditingTableKey(null);
                        }}
                        disabled={isSaving}
                        className="px-3 py-1 bg-red-600 text-white rounded text-sm hover:bg-red-700 disabled:bg-gray-400"
                      >
                        Save
                      </button>
                      <button
                        onClick={() => setEditingTableKey(null)}
                        className="px-3 py-1 bg-gray-400 text-white rounded text-sm hover:bg-gray-500"
                      >
                        Cancel
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="flex items-start justify-between gap-4">
                    <ActivityVehicleAssignmentEditor
                      vehicles={departureVehicles}
                      staffList={staffList}
                      editing={false}
                      onChange={() => undefined}
                    />
                    <button
                      onClick={() => setEditingTableKey("departure")}
                      className="px-3 py-1 bg-blue-600 text-white rounded text-sm hover:bg-blue-700"
                    >
                      Assign
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="bg-gray-100 border-b border-gray-200">
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 border-r border-gray-200">Name</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 border-r border-gray-200">Language</th>
                  <th className="px-4 py-3 text-center text-xs font-semibold text-gray-700 border-r border-gray-200">Pax</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 border-r border-gray-200">T/D</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 border-r border-gray-200">Hotel</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 border-r border-gray-200">Agent</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 border-r border-gray-200">Departure Time</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 border-r border-gray-200">Flight No.</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 border-r border-gray-200">Notes</th>
                </tr>
              </thead>
              <tbody>
                {departures.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-gray-500">
                      No departures scheduled for this date range
                    </td>
                  </tr>
                ) : (
                  departures.map((guest, idx) => {
                    const isEditing = editingNotes.get(`${guest.tourId}-${guest.flightGroupId || "primary"}`);
                    return (
                      <tr key={idx} className={`border-b border-gray-200 hover:bg-red-50 ${idx % 2 === 0 ? "bg-white" : "bg-gray-50"}`}>
                        <td className="px-4 py-3 text-sm text-gray-900 border-r border-gray-200 font-medium">{guest.guestName}</td>
                        <td className="px-4 py-3 text-sm text-gray-600 border-r border-gray-200">{guest.language}</td>
                        <td className="px-4 py-3 text-sm text-gray-900 text-center border-r border-gray-200 font-medium">{guest.pax}</td>
                        <td className="px-4 py-3 text-sm text-gray-600 border-r border-gray-200">{getGuestStayProgress(guest)}</td>
                        <td className="px-4 py-3 text-sm text-gray-600 border-r border-gray-200">{guest.departureAccommodation}</td>
                        <td className="px-4 py-3 text-sm text-gray-600 border-r border-gray-200">{guest.agent}</td>
                        <td className="px-4 py-3 text-sm text-gray-600 border-r border-gray-200">{guest.departureTime || "-"}</td>
                        <td className="px-4 py-3 text-sm text-gray-600 border-r border-gray-200">{guest.departureFlight || "-"}</td>
                        <td className="px-4 py-3 text-sm border-r border-gray-200">
                          {isEditing ? (
                            <div className="flex gap-1 items-center">
                              <input
                                type="text"
                                value={isEditing.departure_notes}
                                onChange={(e) => {
                                  const updated = new Map(editingNotes);
                                  updated.set(`${guest.tourId}-${guest.flightGroupId || "primary"}`, { ...isEditing, departure_notes: e.target.value });
                                  setEditingNotes(updated);
                                }}
                                placeholder="Add note..."
                                className="flex-1 px-2 py-1 text-xs border border-gray-300 rounded focus:ring-2 focus:ring-red-500 focus:border-transparent"
                              />
                              <button
                                onClick={() => saveGuestNotes(guest, isEditing.arrival_notes, isEditing.departure_notes)}
                                disabled={isSaving}
                                className="px-2 py-1 bg-red-600 text-white text-xs rounded hover:bg-red-700 disabled:bg-gray-400"
                              >
                                ✓
                              </button>
                              <button
                                onClick={() => {
                                  const updated = new Map(editingNotes);
                                  updated.delete(`${guest.tourId}-${guest.flightGroupId || "primary"}`);
                                  setEditingNotes(updated);
                                }}
                                className="px-2 py-1 bg-gray-400 text-white text-xs rounded hover:bg-gray-500"
                              >
                                ✕
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={() => {
                                const updated = new Map(editingNotes);
                                updated.set(`${guest.tourId}-${guest.flightGroupId || "primary"}`, {
                                  arrival_notes: guest.arrival_notes || "",
                                  departure_notes: guest.departure_notes || "",
                                });
                                setEditingNotes(updated);
                              }}
                              className="text-xs text-gray-600 hover:text-gray-900 hover:underline cursor-pointer"
                            >
                              {guest.departure_notes ? "✎ " + guest.departure_notes.substring(0, 30) + (guest.departure_notes.length > 30 ? "..." : "") : "Add note"}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Activities Section Header */}
        <div className="mb-6">
          <h2 className="text-2xl font-bold text-gray-900">Activities by Type</h2>
          <p className="text-gray-600 mt-1">Guest details for all scheduled activities</p>
        </div>

        <div className="space-y-8">
          {filteredActivities.map((activityData) => {
            const activityAssignmentKey = `activity-${activityData.activityKey}-${filterFromDate}`;
            const activityAssignment = tableAssignments.get(activityAssignmentKey) || { van: "", employees: [], notes: "", vehicles: [] };
            const activityVehicles = getActivityVehicleAssignments(activityAssignment);
            return (
            <div key={activityData.activityKey} className="bg-white rounded-lg border border-gray-200 overflow-hidden shadow-sm">
              {/* Activity Header */}
              <div className="bg-gradient-to-r from-blue-50 to-blue-100 border-b border-blue-200 px-6 py-4">
                <div className="flex justify-between items-start">
                  <div>
                    <h2 className="text-xl font-bold text-blue-900">{activityData.activityName}</h2>
                    <p className="text-sm text-blue-700 mt-1">{activityData.guests.length} guest{activityData.guests.length !== 1 ? "s" : ""} scheduled · {activityData.guests.reduce((sum, guest) => sum + (guest.activityParticipants ?? guest.pax ?? 0), 0)} participants</p>
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col gap-3">
                    {editingTableKey === activityAssignmentKey ? (
                      <>
                        <ActivityVehicleAssignmentEditor
                          vehicles={activityVehicles}
                          staffList={staffList}
                          editing
                          onChange={(vehicles) => updateVehicleAssignments(activityAssignmentKey, vehicles)}
                        />
                        <label className="block text-xs font-medium text-gray-700">
                          Notes
                          <textarea
                            value={activityAssignment.notes}
                            onChange={(event) => {
                              const next = new Map(tableAssignments);
                              next.set(activityAssignmentKey, { ...activityAssignment, notes: event.target.value });
                              setTableAssignments(next);
                            }}
                            placeholder="Add notes for this activity..."
                            className="mt-1 h-20 w-full rounded border border-gray-300 px-2 py-1 text-sm"
                          />
                        </label>
                        <div className="flex gap-2">
                          <button
                            onClick={async () => {
                              const assignment = tableAssignments.get(activityAssignmentKey) || activityAssignment;
                              const vehicles = getActivityVehicleAssignments(assignment);
                              await saveTableAssignment(
                                "activity",
                                activityData.activityKey,
                                filterFromDate,
                                assignment.van,
                                assignment.employees,
                                vehicles,
                              );
                              setEditingTableKey(null);
                            }}
                            disabled={isSaving}
                            className="px-3 py-1 bg-blue-600 text-white rounded text-sm hover:bg-blue-700 disabled:bg-gray-400"
                          >
                            Save
                          </button>
                          <button
                            onClick={() => setEditingTableKey(null)}
                            className="px-3 py-1 bg-gray-400 text-white rounded text-sm hover:bg-gray-500"
                          >
                            Cancel
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex flex-col gap-3">
                          <ActivityVehicleAssignmentEditor
                            vehicles={activityVehicles}
                            staffList={staffList}
                            editing={false}
                            onChange={() => undefined}
                          />
                          {activityAssignment.notes.trim() && (
                            <div className="text-sm bg-yellow-50 border border-yellow-200 rounded p-2">
                              <span className="text-gray-600">Notes: </span>
                              <span className="text-gray-900">{activityAssignment.notes}</span>
                            </div>
                          )}
                        </div>
                        <button
                          onClick={() => setEditingTableKey(activityAssignmentKey)}
                          className="px-3 py-1 bg-blue-600 text-white rounded text-sm hover:bg-blue-700 flex-shrink-0"
                        >
                          Assign
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Table or No Participants Message */}
              {activityData.guests.length === 0 ? (
                <div className="p-8 text-center text-gray-500">
                  <p>No participants scheduled for this activity</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse">
                    <thead>
                      <tr className="bg-gray-100 border-b border-gray-200">
                        {activityData.activityKey === "aurora_village_activity" ? (
                          <>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 border-r border-gray-200">No.</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 border-r border-gray-200">Name</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 border-r border-gray-200">Language</th>
                            <th className="px-4 py-3 text-center text-xs font-semibold text-gray-700 border-r border-gray-200">Pax</th>
                            <th className="px-4 py-3 text-center text-xs font-semibold text-gray-700 border-r border-gray-200">Activity Participants</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 border-r border-gray-200">T/D</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 border-r border-gray-200">Hotel</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 border-r border-gray-200">Agent</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 border-r border-gray-200">Arrival Time</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 border-r border-gray-200">Arrival Flight</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 border-r border-gray-200">Departure Time</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 border-r border-gray-200">Departure Flight</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700">Notes</th>
                          </>
                        ) : (
                          <>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 border-r border-gray-200">No.</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 border-r border-gray-200">Name</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 border-r border-gray-200">Language</th>
                            <th className="px-4 py-3 text-center text-xs font-semibold text-gray-700 border-r border-gray-200">Pax</th>
                            <th className="px-4 py-3 text-center text-xs font-semibold text-gray-700 border-r border-gray-200">Activity Participants</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 border-r border-gray-200">Tour</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 border-r border-gray-200">Invoice</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 border-r border-gray-200">Agent</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 border-r border-gray-200">Hotel</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 border-r border-gray-200">Arr</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 border-r border-gray-200">Dep</th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700">Notes</th>
                          </>
                        )}
                      </tr>
                    </thead>
                    {groupGuestsByAccommodation(activityData.guests).map(([accommodation, guests]) => (
                      <tbody key={accommodation}>
                        <tr className="bg-blue-50 border-b border-blue-200">
                          <td colSpan={activityData.activityKey === "aurora_village_activity" ? 13 : 12} className="px-4 py-2 text-sm font-semibold text-blue-900">
                            {accommodation} — {guests.length} guest{guests.length !== 1 ? "s" : ""} <span className="font-normal text-blue-700">({guests.reduce((sum, guest) => sum + (guest.activityParticipants ?? guest.pax ?? 0), 0)} participants)</span>
                          </td>
                        </tr>
                        {guests.map((guest, idx) => {
                        const arrivalInfo = [guest.arrival, guest.arrivalTime].filter(Boolean).join(" ") + (guest.arrivalFlight ? ` | ${guest.arrivalFlight}` : "");
                        const departureInfo = [guest.departure, guest.departureTime].filter(Boolean).join(" ") + (guest.departureFlight ? ` | ${guest.departureFlight}` : "");
                        const noteKey = `${guest.tourId}-${activityData.activityName}`;
                        const isEditingActivityNote = editingActivityNotes.has(noteKey);

                        if (activityData.activityKey === "aurora_village_activity") {
                          return (
                            <tr key={`${guest.tourId}-${guest.activityDate}`} className={`border-b border-gray-200 hover:bg-blue-50 ${idx % 2 === 0 ? "bg-white" : "bg-gray-50"}`}>
                              <td className="px-4 py-3 text-sm text-gray-600 border-r border-gray-200">{idx + 1}</td>
                              <td className="px-4 py-3 text-sm text-gray-900 border-r border-gray-200 font-medium">{guest.guestName}<div className="text-xs font-normal text-gray-500">{guest.activityDate || "-"}</div></td>
                              <td className="px-4 py-3 text-sm text-gray-600 border-r border-gray-200">{guest.language}</td>
                              <td className="px-4 py-3 text-sm text-gray-900 text-center border-r border-gray-200 font-medium">{guest.pax}</td>
                              <td className="px-4 py-3 text-sm text-gray-900 text-center border-r border-gray-200 font-medium">{guest.activityParticipants ?? guest.pax}</td>
                              <td className="px-4 py-3 text-sm text-gray-600 border-r border-gray-200">{getGuestStayProgress(guest) || "-"}</td>
                              <td className="px-4 py-3 text-sm text-gray-600 border-r border-gray-200">{guest.accommodation}</td>
                              <td className="px-4 py-3 text-sm text-gray-600 border-r border-gray-200">{guest.agent}</td>
                              <td className="px-4 py-3 text-sm text-gray-600 border-r border-gray-200">{guest.arrivalTime || "-"}</td>
                              <td className="px-4 py-3 text-sm text-gray-600 border-r border-gray-200">{guest.arrivalFlight || "-"}</td>
                              <td className="px-4 py-3 text-sm text-gray-600 border-r border-gray-200">{guest.departureTime || "-"}</td>
                              <td className="px-4 py-3 text-sm text-gray-600 border-r border-gray-200">{guest.departureFlight || "-"}</td>
                              <td className="px-4 py-3 text-sm border-r border-gray-200">
                                {isEditingActivityNote ? (
                                  <div className="flex gap-1 items-center">
                                    <input
                                      type="text"
                                      value={editingActivityNotes.get(noteKey) || ""}
                                      onChange={(e) => {
                                        const updated = new Map(editingActivityNotes);
                                        updated.set(noteKey, e.target.value);
                                        setEditingActivityNotes(updated);
                                      }}
                                      placeholder="Add note..."
                                      className="flex-1 px-2 py-1 text-xs border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                                    />
                                    <button
                                      onClick={() => saveActivityNotes(guest.tourId, activityData.activityName, editingActivityNotes.get(noteKey) || "")}
                                      disabled={isSaving}
                                      className="px-2 py-1 bg-blue-600 text-white text-xs rounded hover:bg-blue-700 disabled:bg-gray-400"
                                    >
                                      ✓
                                    </button>
                                    <button
                                      onClick={() => {
                                        const updated = new Map(editingActivityNotes);
                                        updated.delete(noteKey);
                                        setEditingActivityNotes(updated);
                                      }}
                                      className="px-2 py-1 bg-gray-400 text-white text-xs rounded hover:bg-gray-500"
                                    >
                                      ✕
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    onClick={() => {
                                      const updated = new Map(editingActivityNotes);
                                      updated.set(noteKey, guest.activityNotes || "");
                                      setEditingActivityNotes(updated);
                                    }}
                                    className="text-xs text-gray-600 hover:text-gray-900 hover:underline cursor-pointer"
                                  >
                                    {guest.activityNotes ? "✎ " + guest.activityNotes.substring(0, 30) + (guest.activityNotes.length > 30 ? "..." : "") : "Add note"}
                                  </button>
                                )}
                                {guest.gearCollectionReminder && <div className="mt-1 text-xs font-semibold text-amber-800">{guest.gearCollectionReminder}</div>}
                              </td>
                            </tr>
                          );
                        }

                        return (
                          <tr key={`${guest.tourId}-${guest.activityDate}`} className={`border-b border-gray-200 hover:bg-blue-50 ${idx % 2 === 0 ? "bg-white" : "bg-gray-50"}`}>
                            <td className="px-4 py-3 text-sm text-gray-600 border-r border-gray-200">{idx + 1}</td>
                            <td className="px-4 py-3 text-sm text-gray-900 border-r border-gray-200 font-medium">{guest.guestName}<div className="text-xs font-normal text-gray-500">{guest.activityDate || "-"}</div></td>
                            <td className="px-4 py-3 text-sm text-gray-600 border-r border-gray-200">{guest.language}</td>
                            <td className="px-4 py-3 text-sm text-gray-900 text-center border-r border-gray-200 font-medium">{guest.pax}</td>
                            <td className="px-4 py-3 text-sm text-gray-900 text-center border-r border-gray-200 font-medium">{guest.activityParticipants ?? guest.pax}</td>
                            <td className="px-4 py-3 text-sm text-gray-600 border-r border-gray-200">{guest.tourName}</td>
                            <td className="px-4 py-3 text-sm text-gray-600 border-r border-gray-200">{guest.invoiceNumber}</td>
                            <td className="px-4 py-3 text-sm text-gray-600 border-r border-gray-200">{guest.agent}</td>
                            <td className="px-4 py-3 text-sm text-gray-600 border-r border-gray-200">{guest.accommodation}</td>
                            <td className="px-4 py-3 text-sm text-gray-600 border-r border-gray-200">{arrivalInfo}</td>
                            <td className="px-4 py-3 text-sm text-gray-600 border-r border-gray-200">{departureInfo}</td>
                            <td className="px-4 py-3 text-sm border-r border-gray-200">
                              {isEditingActivityNote ? (
                                <div className="flex gap-1 items-center">
                                  <input
                                    type="text"
                                    value={editingActivityNotes.get(noteKey) || ""}
                                    onChange={(e) => {
                                      const updated = new Map(editingActivityNotes);
                                      updated.set(noteKey, e.target.value);
                                      setEditingActivityNotes(updated);
                                    }}
                                    placeholder="Add note..."
                                    className="flex-1 px-2 py-1 text-xs border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                                  />
                                  <button
                                    onClick={() => saveActivityNotes(guest.tourId, activityData.activityName, editingActivityNotes.get(noteKey) || "")}
                                    disabled={isSaving}
                                    className="px-2 py-1 bg-blue-600 text-white text-xs rounded hover:bg-blue-700 disabled:bg-gray-400"
                                  >
                                    ✓
                                  </button>
                                  <button
                                    onClick={() => {
                                      const updated = new Map(editingActivityNotes);
                                      updated.delete(noteKey);
                                      setEditingActivityNotes(updated);
                                    }}
                                    className="px-2 py-1 bg-gray-400 text-white text-xs rounded hover:bg-gray-500"
                                  >
                                    ✕
                                  </button>
                                </div>
                              ) : (
                                <button
                                  onClick={() => {
                                    const updated = new Map(editingActivityNotes);
                                    updated.set(noteKey, guest.activityNotes || "");
                                    setEditingActivityNotes(updated);
                                  }}
                                  className="text-xs text-gray-600 hover:text-gray-900 hover:underline cursor-pointer"
                                >
                                  {guest.activityNotes ? "✎ " + guest.activityNotes.substring(0, 30) + (guest.activityNotes.length > 30 ? "..." : "") : "Add note"}
                                </button>
                              )}
                              {guest.gearCollectionReminder && <div className="mt-1 text-xs font-semibold text-amber-800">{guest.gearCollectionReminder}</div>}
                            </td>
                          </tr>
                        );
                        })}
                      </tbody>
                    ))}
                  </table>
                </div>
              )}
            </div>
            );
          })}
        </div>

      </div>
    </div>
  );
}
