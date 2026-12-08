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

  it("counts the current calendar day of the stay", () => {
    const schedule = {
      0: { plannedActivities: [{ name: "City Tour" }] },
      1: { plannedActivities: [{ name: "Ice Fishing" }] },
      2: { plannedActivities: [{ name: "Dog Sledging" }] },
      3: { plannedActivities: [{ name: "Snowmobile" }] },
    };
    expect(getStayProgress("2026-11-13", "2026-11-17", schedule, "", new Date("2026-11-13T12:00:00Z"))).toBe("1/4");
    expect(getStayProgress("2026-11-13", "2026-11-17", schedule, "", new Date("2026-11-14T12:00:00Z"))).toBe("2/4");
    expect(getStayProgress("2026-11-13", "2026-11-17", schedule, "", new Date("2026-11-15T12:00:00Z"))).toBe("3/4");
    expect(getStayProgress("2026-11-13", "2026-11-17", schedule, "", new Date("2026-11-16T12:00:00Z"))).toBe("4/4");
  });

  it("stays at the last activity day for the rest of the trip", () => {
    const schedule = {
      0: { plannedActivities: [{ name: "City Tour" }] },
      1: { plannedActivities: [{ name: "Ice Fishing" }] },
    };
    expect(getStayProgress("2026-11-13", "2026-11-17", schedule, "", new Date("2026-11-15T12:00:00Z"))).toBe("2/4");
    expect(getStayProgress("2026-11-13", "2026-11-17", schedule, "", new Date("2026-11-16T12:00:00Z"))).toBe("2/4");
  });

  it("shows zero progress before arrival", () => {
    expect(getStayProgress("2026-11-13", "2026-11-17", {}, "", new Date("2026-11-12T12:00:00Z"))).toBe("0/4");
    expect(getStayProgress("2026-11-13", "2026-11-16", {}, "", new Date("2026-11-12T12:00:00Z"))).toBe("0/3");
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
    expect(getStayProgress("", "", {}, "2/4")).toBe("2/4");
  });
});
