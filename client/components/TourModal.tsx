import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { X } from "lucide-react";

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

interface TourModalProps {
  isOpen: boolean;
  tour: Tour | null;
  associatedInvoiceNumbers?: string[];
  onClose: () => void;
  onSubmit: (tour: Omit<Tour, "id" | "invoice">) => void;
}

const PREDEFINED_AGENTS = [
  { code: "OT", name: "Owen Travel" },
  { code: "DP", name: "Dragon Palace" },
  { code: "KK", name: "KKDay" },
  { code: "Trip", name: "Tripadvisor" },
  { code: "T4F", name: "Tour 4 Fun" },
  { code: "FE", name: "First Express Travel" },
  { code: "JG", name: "JiGuang Tour" },
];

const PREDEFINED_ACCOMMODATIONS = [
  "Explorer Hotel",
  "Chateau Nova Yellowknife",
  "Nova Inn Yellowknife",
  "Quality Inn & Suites Yellowknife",
  "Capital Suites Yellowknife",
  "Super 8 by Wyndham Yellowknife",
  "Discovery Inn",
];

export default function TourModal({ isOpen, tour, associatedInvoiceNumbers = [], onClose, onSubmit }: TourModalProps) {
  const [formData, setFormData] = useState<Omit<Tour, "id" | "invoice">>({
    start_date: "",
    language: "",
    name: "",
    email: "",
    pax: 0,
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

  const [agentType, setAgentType] = useState<"predefined" | "other">("predefined");
  const [accommodationType, setAccommodationType] = useState<"predefined" | "airbnb" | "other">("predefined");
  const [customAccommodation, setCustomAccommodation] = useState("");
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
      const isPredefined = PREDEFINED_AGENTS.some(a => a.code === rest.agent);
      setAgentType(isPredefined ? "predefined" : "other");

      const savedAccommodation = rest.accommodation || "";
      const airbnbMatch = savedAccommodation.match(/^Airbnb(?:\s*[-:]\s*(.*))?$/i);
      if (PREDEFINED_ACCOMMODATIONS.includes(savedAccommodation)) {
        setAccommodationType("predefined");
        setCustomAccommodation("");
      } else if (airbnbMatch) {
        setAccommodationType("airbnb");
        setCustomAccommodation(airbnbMatch[1] || "");
      } else {
        setAccommodationType("other");
        setCustomAccommodation(savedAccommodation);
      }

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
    } else {
      setFormData({
        start_date: "",
        language: "",
    name: "",
    email: "",
    pax: 0,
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
      setAgentType("predefined");
      setAccommodationType("predefined");
      setCustomAccommodation("");
      setHotelStays([]);
      setArrivalDate("");
      setArrivalTime("");
      setArrivalFlight("");
      setDepartureDate("");
      setDepartureTime("");
      setDepartureFlight("");
    }
  }, [tour, isOpen]);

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
    setFormData((prev) => ({
      ...prev,
      [name]: name === "pax" ? parseInt(value) || 0 : value,
    }));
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

    onSubmit(updatedTourData);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-lg max-w-4xl w-full max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex justify-between items-center p-6 border-b border-gray-300 sticky top-0 bg-white">
          <h2 className="text-2xl font-bold text-gray-900">
            {tour ? "Edit Tour" : "Add New Tour"}
          </h2>
          <button
            onClick={onClose}
            className="text-gray-500 hover:text-gray-700 p-1"
          >
            <X size={24} />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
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
                {associatedInvoiceNumbers.length > 0 ? associatedInvoiceNumbers.join(", ") : "Not assigned yet"}
              </div>
              <p className="mt-1 text-xs text-gray-500">Assign or change invoices on the Invoices page.</p>
            </div>

            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">Payment / Balance Due</label>
              <Input
                type="text"
                name="payment"
                value={formData.payment}
                onChange={handleChange}
                placeholder="Amount still due"
                className="border border-gray-300 rounded px-3 py-2 w-full"
              />
              <p className="mt-1 text-xs text-gray-500">Invoice saves update this amount automatically. You can also edit it here.</p>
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
            <div className="md:col-span-2 lg:col-span-1">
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
                min="0"
              />
            </div>

            {/* MEMBERS */}
            {formData.pax > 1 && (
              <div className="md:col-span-2 lg:col-span-3">
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Member Names (Optional) - {formData.pax - 1} more member{formData.pax - 1 !== 1 ? "s" : ""}
                </label>
                <div className="space-y-2">
                  {Array.from({ length: formData.pax - 1 }).map((_, idx) => (
                    <Input
                      key={idx}
                      type="text"
                      placeholder={`Member ${idx + 1}`}
                      value={members[idx] || ""}
                      onChange={(e) => {
                        const newMembers = [...members];
                        newMembers[idx] = e.target.value;
                        setMembers(newMembers);
                      }}
                      className="border border-gray-300 rounded px-3 py-2 w-full text-sm"
                    />
                  ))}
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
                className="border border-gray-300 rounded px-3 py-2 w-full"
              />
            </div>

            {/* DNR */}
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">
                DNR
              </label>
              <Input
                type="text"
                name="dnr"
                value={formData.dnr}
                onChange={handleChange}
                className="border border-gray-300 rounded px-3 py-2 w-full"
              />
            </div>

            {/* T/D */}
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">
                T/D
              </label>
              <Input
                type="text"
                name="td"
                value={formData.td}
                onChange={handleChange}
                className="border border-gray-300 rounded px-3 py-2 w-full"
              />
            </div>

            {/* AGENT */}
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">
                Agent
              </label>
              <div className="space-y-2">
                <select
                  name="agent"
                  value={agentType === "other" ? "OTHER" : formData.agent}
                  onChange={(e) => {
                    if (e.target.value === "OTHER") {
                      setAgentType("other");
                      setFormData(prev => ({ ...prev, agent: "" }));
                    } else {
                      setAgentType("predefined");
                      setFormData(prev => ({ ...prev, agent: e.target.value }));
                    }
                  }}
                  className="border border-gray-300 rounded px-3 py-2 w-full"
                  required
                >
                  <option value="">-- Select Agent --</option>
                  {PREDEFINED_AGENTS.map((agent) => (
                    <option key={agent.code} value={agent.code}>
                      {agent.code} - {agent.name}
                    </option>
                  ))}
                  <option value="OTHER">Other</option>
                </select>

                {agentType === "other" && (
                  <Input
                    type="text"
                    name="agent"
                    placeholder="Enter agent name"
                    value={formData.agent}
                    onChange={handleChange}
                    className="border border-gray-300 rounded px-3 py-2 w-full"
                    required
                  />
                )}
              </div>
            </div>

            {/* ARRIVAL */}
            <div className="md:col-span-3">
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
            <div className="md:col-span-3">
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

            {/* ACCOMMODATION */}
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">
                Default Hotel (fills empty nights)
              </label>
              <div className="space-y-2">
                <select
                  value={accommodationType === "airbnb" ? "AIRBNB" : accommodationType === "other" ? "OTHER" : formData.accommodation}
                  onChange={(e) => {
                    const value = e.target.value;
                    if (value === "AIRBNB") {
                      setAccommodationType("airbnb");
                      setCustomAccommodation("");
                      setFormData((prev) => ({ ...prev, accommodation: "Airbnb" }));
                    } else if (value === "OTHER") {
                      setAccommodationType("other");
                      setCustomAccommodation("");
                      setFormData((prev) => ({ ...prev, accommodation: "" }));
                    } else {
                      setAccommodationType("predefined");
                      setCustomAccommodation("");
                      setFormData((prev) => ({ ...prev, accommodation: value }));
                    }
                  }}
                  className="border border-gray-300 rounded px-3 py-2 w-full"
                >
                  <option value="">-- Select Accommodation --</option>
                  {PREDEFINED_ACCOMMODATIONS.map((hotel) => (
                    <option key={hotel} value={hotel}>{hotel}</option>
                  ))}
                  <option value="AIRBNB">Airbnb</option>
                  <option value="OTHER">Other</option>
                </select>

                {(accommodationType === "airbnb" || accommodationType === "other") && (
                  <Input
                    type="text"
                    name="accommodation"
                    placeholder={accommodationType === "airbnb" ? "Enter Airbnb name or address" : "Enter accommodation name"}
                    value={customAccommodation}
                    onChange={(e) => {
                      const value = e.target.value;
                      setCustomAccommodation(value);
                      setFormData((prev) => ({
                        ...prev,
                        accommodation: accommodationType === "airbnb" ? `Airbnb - ${value}` : value,
                      }));
                    }}
                    className="border border-gray-300 rounded px-3 py-2 w-full"
                    required
                  />
                )}
              </div>
            </div>

            {/* HOTEL STAYS */}
            <div className="md:col-span-3">
              <label className="mb-1 block text-sm font-semibold text-gray-700">Hotel Stay by Night</label>
              <div className="space-y-2 rounded-lg border border-gray-200 p-3">
                {hotelStays.length > 0 ? hotelStays.map((stay, index) => (
                  <div key={stay.date} className="grid grid-cols-1 gap-2 sm:grid-cols-[150px_1fr] sm:items-center">
                    <div className="text-sm font-medium text-gray-700">Night of {new Date(`${stay.date}T00:00:00`).toLocaleDateString()}</div>
                    {(() => {
                      const isAirbnb = /^Airbnb(?:\s*[-:]\s*)?/i.test(stay.hotel);
                      const choice = PREDEFINED_ACCOMMODATIONS.includes(stay.hotel) ? stay.hotel : isAirbnb ? "AIRBNB" : stay.hotel ? "OTHER" : "";
                      const updateHotel = (hotel: string) => setHotelStays((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, hotel } : item));
                      return (
                        <div className="space-y-1.5">
                          <select
                            value={choice}
                            onChange={(event) => updateHotel(event.target.value === "AIRBNB" ? "Airbnb" : event.target.value === "OTHER" ? "" : event.target.value)}
                            className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm"
                          >
                            <option value="">Not set</option>
                            {PREDEFINED_ACCOMMODATIONS.map((hotel) => <option key={hotel} value={hotel}>{hotel}</option>)}
                            <option value="AIRBNB">Airbnb</option>
                            <option value="OTHER">Other</option>
                          </select>
                          {(choice === "AIRBNB" || choice === "OTHER") && (
                            <Input
                              type="text"
                              value={isAirbnb ? stay.hotel.replace(/^Airbnb(?:\s*[-:]\s*)?/i, "") : stay.hotel}
                              onChange={(event) => updateHotel(choice === "AIRBNB" ? `Airbnb - ${event.target.value}` : event.target.value)}
                              placeholder={choice === "AIRBNB" ? "Enter Airbnb name or address" : "Enter hotel name"}
                              className="w-full"
                            />
                          )}
                        </div>
                      );
                    })()}
                  </div>
                )) : (
                  <p className="text-sm text-gray-500">Set arrival and departure dates to enter a hotel for each night.</p>
                )}
              </div>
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

            {/* ACTIVITIES SECTION */}
            <div className="md:col-span-3">
              <label className="block text-sm font-semibold text-gray-700 mb-3">
                Activities
              </label>
              <div className="space-y-3 border-t border-gray-200 pt-3">
                {[
                  { key: "nlt", label: "Aurora Viewing" },
                  { key: "city_tour", label: "City Tour" },
                  { key: "hiking", label: "Cameron Fall Hiking" },
                  { key: "fishing", label: "Ice Fishing" },
                  { key: "dog_sledging", label: "Dog Sledging" },
                  { key: "snowmobile_atv", label: "Snowmobile" },
                  { key: "aurora_village", label: "Ice Lake Tour" },
                  { key: "aurora_village_activity", label: "Aurora Village" },
                ].map(({ key, label }) => {
                  const activityDetail = getActivityDetailsForModal(key as keyof typeof activityNameToKey);
                  const hasSchedule = activityDetail.details !== "";

                  return (
                    <div
                      key={key}
                      className={`p-3 rounded border ${
                        hasSchedule
                          ? "bg-green-50 border-green-200"
                          : "bg-gray-50 border-gray-200"
                      }`}
                    >
                      <div className="flex items-start justify-between mb-2">
                        <div>
                          <p className="text-sm font-semibold text-gray-900">{label}</p>
                          {hasSchedule && (
                            <p className="text-xs text-gray-600 mt-1">
                              {activityDetail.details}
                            </p>
                          )}
                        </div>
                        <select
                          name={key}
                          value={formData[key as keyof typeof formData] as string}
                          onChange={handleChange}
                          className="text-xs border border-gray-300 rounded px-2 py-1"
                        >
                          <option value="">Not Assigned</option>
                          <option value="Yes">Yes</option>
                          <option value="No">No</option>
                        </select>
                      </div>
                      <Input
                        type="text"
                        placeholder="Add notes (optional)"
                        value={activityNotes[key] || ""}
                        onChange={(e) =>
                          setActivityNotes((prev) => ({
                            ...prev,
                            [key]: e.target.value,
                          }))
                        }
                        className="text-xs border border-gray-300 rounded px-2 py-1 w-full"
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            {/* RESERVATION NUMBER */}
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">
                Reservation Number
              </label>
              <Input
                type="text"
                name="reservation_number"
                value={formData.reservation_number}
                onChange={handleChange}
                className="border border-gray-300 rounded px-3 py-2 w-full"
              />
            </div>

            {/* REMARKS */}
            <div className="md:col-span-2 lg:col-span-3">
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

          {/* Footer */}
          <div className="flex justify-end gap-3 border-t border-gray-300 pt-6">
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
              {tour ? "Update Tour" : "Add Tour"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
