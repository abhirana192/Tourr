const getDatePart = (value: string) => value.trim().match(/^\d{4}-\d{2}-\d{2}/)?.[0] || "";

export const getBookedNights = (arrival: string, departure: string, fallbackDuration = "") => {
  const arrivalDate = getDatePart(arrival);
  const departureDate = getDatePart(departure);
  if (arrivalDate && departureDate) {
    const start = new Date(`${arrivalDate}T00:00:00Z`).getTime();
    const end = new Date(`${departureDate}T00:00:00Z`).getTime();
    if (Number.isFinite(start) && Number.isFinite(end) && end > start) {
      return Math.round((end - start) / 86400000);
    }
  }

  const fallback = fallbackDuration.match(/\/\s*(\d+)/)?.[1] || fallbackDuration.match(/\d+/)?.[0];
  return fallback ? Number(fallback) : 0;
};

export const getLastContactDayIndex = (scheduleValue: unknown, bookedNights: number): number | null => {
  let schedule = scheduleValue;
  if (typeof schedule === "string") {
    try {
      schedule = JSON.parse(schedule);
    } catch {
      return null;
    }
  }
  if (!schedule || typeof schedule !== "object" || Array.isArray(schedule)) return null;

  const finalActivityDays = Object.entries(schedule).flatMap(([key, day]) => {
    const dayIndex = Number(key);
    if (!Number.isInteger(dayIndex) || dayIndex < 0 || dayIndex >= Math.max(1, bookedNights)) return [];
    if (!day || typeof day !== "object") return [];
    const activityDay = day as Record<string, unknown>;
    const hasActivities = ["plannedActivities", "arrivalActivities", "hotelActivities"].some(
      (field) => Array.isArray(activityDay[field]) && activityDay[field].length > 0,
    );
    return hasActivities ? [dayIndex] : [];
  });

  return finalActivityDays.length > 0 ? Math.max(...finalActivityDays) : null;
};

export const getStayDayProgress = (dayIndex: number, bookedNights: number) =>
  bookedNights > 0 ? `${Math.min(Math.max(0, dayIndex) + 1, bookedNights)}/${bookedNights}` : "-";

export const getStayProgress = (
  arrival: string,
  departure: string,
  schedule: unknown,
  fallbackDuration = "",
  asOf = new Date(),
) => {
  const bookedNights = getBookedNights(arrival, departure, fallbackDuration);
  if (!bookedNights) return fallbackDuration || "-";

  const arrivalDate = getDatePart(arrival);
  if (!arrivalDate) {
    const legacyProgress = fallbackDuration.match(/(\d+)\s*\/\s*(\d+)/);
    return legacyProgress
      ? `${Math.min(Number(legacyProgress[1]), bookedNights)}/${bookedNights}`
      : getStayDayProgress(0, bookedNights);
  }

  const arrivalTime = new Date(`${arrivalDate}T00:00:00Z`).getTime();
  const currentDate = Date.UTC(asOf.getFullYear(), asOf.getMonth(), asOf.getDate());
  if (currentDate < arrivalTime) return `0/${bookedNights}`;

  const currentDayIndex = Math.min(
    Math.max(0, Math.floor((currentDate - arrivalTime) / 86400000)),
    bookedNights - 1,
  );
  const lastContactDay = getLastContactDayIndex(schedule, bookedNights);
  const progressDayIndex = lastContactDay === null
    ? currentDayIndex
    : Math.min(currentDayIndex, lastContactDay);

  return getStayDayProgress(progressDayIndex, bookedNights);
};
