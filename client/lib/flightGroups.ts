export interface TourFlightGroup {
  id: string;
  leader: string;
  pax: number;
  arrival: string;
  departure: string;
  members: string;
  arrival_notes: string;
  departure_notes: string;
}

const memberNameSeparator = "\u001f";

export const splitMemberName = (value: string) => {
  if (value.includes(memberNameSeparator)) {
    const [lastName = "", firstName = ""] = value.split(memberNameSeparator);
    return { firstName, lastName };
  }
  const [firstName = "", ...lastNameParts] = value.trim().split(/\s+/);
  return { firstName, lastName: lastNameParts.join(" ") };
};

export const joinMemberName = (firstName: string, lastName: string) => {
  const first = firstName.trim();
  const last = lastName.trim();
  return first || last ? `${last}${memberNameSeparator}${first}` : "";
};

export const formatMemberFullName = (value: string) => {
  if (!value.includes(memberNameSeparator)) return value;
  const { firstName, lastName } = splitMemberName(value);
  return [firstName, lastName].filter(Boolean).join(" ");
};

export const formatScheduleMemberName = (value: string) => {
  const { firstName, lastName } = splitMemberName(value);
  if (value.includes(memberNameSeparator)) return [lastName, firstName].filter(Boolean).join("/");
  return lastName ? `${lastName}/${firstName}` : firstName;
};

export const parseMemberNames = (value: unknown) => {
  if (typeof value !== "string") return [];
  try {
    const parsed = JSON.parse(value);
    if (Array.isArray(parsed)) return parsed.filter((name): name is string => typeof name === "string");
  } catch {}
  return value.split(",").map((name) => name.trim()).filter(Boolean);
};

const normalizeMembers = (value: unknown) => parseMemberNames(value).join(", ");

export interface FlightGroupTour {
  id: string;
  name: string;
  pax: number;
  leader?: string;
  arrival?: string;
  departure?: string;
  members?: string;
  arrival_notes?: string;
  departure_notes?: string;
  flight_groups?: string | TourFlightGroup[];
  schedule_start_date?: string;
  meal_voucher?: string;
}

export const getTourFlightGroups = (tour: FlightGroupTour): TourFlightGroup[] => {
  let groups: unknown = tour.flight_groups;
  if (typeof groups === "string") {
    try {
      groups = JSON.parse(groups);
    } catch {
      groups = [];
    }
  }

  if (Array.isArray(groups) && groups.length > 0) {
    return groups
      .filter((group): group is Record<string, unknown> => Boolean(group) && typeof group === "object")
      .map((group, index) => ({
        id: typeof group.id === "string" && group.id ? group.id : `flight-group-${index + 1}`,
        leader: typeof group.leader === "string" ? group.leader : "",
        pax: Number.isFinite(Number(group.pax)) ? Number(group.pax) : 0,
        arrival: typeof group.arrival === "string" ? group.arrival : "",
        departure: typeof group.departure === "string" ? group.departure : "",
        members: normalizeMembers(group.members),
        arrival_notes: typeof group.arrival_notes === "string" ? group.arrival_notes : "",
        departure_notes: typeof group.departure_notes === "string" ? group.departure_notes : "",
      }));
  }

  return [{
    id: "primary",
    leader: tour.leader || tour.name,
    pax: Number(tour.pax) || 0,
    arrival: tour.arrival || "",
    departure: tour.departure || "",
    members: normalizeMembers(tour.members),
    arrival_notes: tour.arrival_notes || "",
    departure_notes: tour.departure_notes || "",
  }];
};

export const getTourFirstArrivalDate = (tour: FlightGroupTour) =>
  getTourFlightGroups(tour)
    .map((group) => group.arrival.split("|")[0].trim())
    .filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date))
    .sort()[0] || tour.arrival?.split("|")[0].trim() || "";

export const getTourScheduleStartDate = (tour: FlightGroupTour) =>
  tour.schedule_start_date || getTourFirstArrivalDate(tour);

export const getTourScheduleEndDate = (tour: FlightGroupTour) =>
  getTourFlightGroups(tour)
    .map((group) => group.departure.split("|")[0].trim())
    .filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date))
    .sort()
    .slice(-1)[0] || tour.departure?.split("|")[0].trim() || "";

export const getTourFlightDetails = (tour: FlightGroupTour, kind: "arrival" | "departure") =>
  getTourFlightGroups(tour)
    .map((group) => group[kind])
    .filter(Boolean)
    .join("; ");

export const getMealVoucherDates = (arrival: string, departure: string, departureTime: string) => {
  if (!arrival || !departure || departure < arrival) return [arrival];

  const dates: string[] = [];
  const current = new Date(`${arrival}T00:00:00Z`);
  const last = new Date(`${departure}T00:00:00Z`);
  while (current < last) {
    dates.push(current.toISOString().slice(0, 10));
    current.setUTCDate(current.getUTCDate() + 1);
  }

  const time = departureTime.match(/\b(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?\b/i);
  if (!time) return [...dates, departure];

  const hour = Number(time[1]);
  const minute = Number(time[2] || 0);
  if (hour > 23 || minute > 59) return [...dates, departure];

  const meridiem = time[3] || departureTime.match(/\b(AM|PM)\b/i)?.[1];
  const hourOfDay = meridiem
    ? (hour % 12) + (meridiem.toUpperCase() === "PM" ? 12 : 0)
    : hour;
  return hourOfDay < 12 ? dates : [...dates, departure];
};

export const getTourMealVoucherDates = (tour: FlightGroupTour) => {
  if (String(tour.meal_voucher || "").trim().toLowerCase() !== "yes") return [];

  const dates = new Set<string>();
  for (const group of getTourFlightGroups(tour)) {
    const arrival = String(group.arrival || "").split("|")[0].trim();
    const departure = String(group.departure || "").split("|")[0].trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(arrival) || !/^\d{4}-\d{2}-\d{2}$/.test(departure)) continue;
    const departureValue = String(group.departure || "").trim();
    const departureTime = departureValue.includes("|")
      ? departureValue.split("|")[1]?.trim() || ""
      : departureValue.substring(10).trim().replace(/^T/, "").split(/\s+/).slice(0, 2).join(" ");
    getMealVoucherDates(arrival, departure, departureTime).forEach((date) => dates.add(date));
  }
  return [...dates].sort();
};
