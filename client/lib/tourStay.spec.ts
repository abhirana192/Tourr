import { describe, expect, it } from "vitest";
import { getBookedNights, getLastContactDayIndex, getStayDayProgress, getStayProgress } from "./tourStay";

describe("tour stay progress", () => {
  it("uses the arrival and departure dates to calculate booked nights", () => {
    expect(getBookedNights("2026-11-13 | 09:00 | FL1", "2026-11-17 | 10:00 | FL2")).toBe(4);
  });

  it("formats day fractions using one-based stay days", () => {
    expect(getStayDayProgress(0, 4)).toBe("1/4");
    expect(getStayDayProgress(1, 4)).toBe("2/4");
  });

  it("uses the last scheduled activity day as the progress numerator", () => {
    const schedule = {
      0: { plannedActivities: [{ name: "City Tour" }], arrivalActivities: [], hotelActivities: [] },
      1: { plannedActivities: [{ name: "Ice Fishing" }], arrivalActivities: [], hotelActivities: [] },
    };
    expect(getStayProgress("2026-11-13", "2026-11-17", schedule)).toBe("2/4");
  });

  it("does not count activity scheduled on departure day as a contact day", () => {
    const schedule = {
      0: { plannedActivities: [{ name: "City Tour" }] },
      4: { plannedActivities: [{ name: "Airport transfer" }] },
    };
    expect(getLastContactDayIndex(schedule, 4)).toBe(0);
  });

  it("does not identify a reminder day when no activities are scheduled", () => {
    expect(getLastContactDayIndex({}, 4)).toBeNull();
  });

  it("supports a duration value when arrival or departure dates are unavailable", () => {
    expect(getStayProgress("", "", {}, "4 nights")).toBe("1/4");
    expect(getStayProgress("", "", {}, "2/4")).toBe("1/4");
  });
});
