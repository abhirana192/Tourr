import { describe, expect, it } from "vitest";
import { formatScheduleMemberName, getMealVoucherDates, getTourFirstArrivalDate, getTourFlightDetails, getTourFlightGroups, getTourMealVoucherDates, getTourScheduleEndDate, getTourScheduleStartDate, joinMemberName, splitMemberName } from "./flightGroups";

describe("tour flight groups", () => {
  const tour = {
    id: "tour-1",
    name: "Booking Contact",
    pax: 5,
    arrival: "2026-11-13 | 09:00 | FL100",
    departure: "2026-11-17 | 10:00 | FL200",
    schedule_start_date: "2026-11-13",
    meal_voucher: "Yes",
    flight_groups: JSON.stringify([
      { id: "group-1", leader: "Alex One", pax: 2, arrival: "2026-11-13 | 09:00 | FL100", departure: "2026-11-17 | 10:00 | FL200", members: '["Taylor One"]' },
      { id: "group-2", leader: "Jordan Two", pax: 3, arrival: "2026-11-14 | 11:00 | FL300", departure: "2026-11-18 | 12:00 | FL400", members: "Casey Two, Riley Two" },
    ]),
  };

  it("keeps leaders, passengers, and flight details on separate groups", () => {
    const groups = getTourFlightGroups(tour);
    expect(groups.map((group) => [group.leader, group.pax])).toEqual([["Alex One", 2], ["Jordan Two", 3]]);
    expect(groups[0].members).toBe("Taylor One");
    expect(groups[1].members).toBe("Casey Two, Riley Two");
  });

  it("preserves split member names and formats them for Schedule", () => {
    const member = joinMemberName("Taylor Marie", "One Two");
    expect(splitMemberName(member)).toEqual({ firstName: "Taylor Marie", lastName: "One Two" });
    expect(formatScheduleMemberName(member)).toBe("One Two/Taylor Marie");
    expect(formatScheduleMemberName("Taylor One")).toBe("One/Taylor");
    expect(formatScheduleMemberName("Taylor")).toBe("Taylor");
  });

  it("uses the shared tour date range and lists each group's flights", () => {
    expect(getTourFirstArrivalDate(tour)).toBe("2026-11-13");
    expect(getTourScheduleStartDate(tour)).toBe("2026-11-13");
    expect(getTourScheduleEndDate(tour)).toBe("2026-11-18");
    expect(getTourFlightDetails(tour, "arrival")).toContain("FL100");
    expect(getTourFlightDetails(tour, "arrival")).toContain("FL300");
  });

  it("converts a legacy tour into one flight group", () => {
    const groups = getTourFlightGroups({ ...tour, flight_groups: undefined, members: '["Pat Legacy"]' });
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ id: "primary", leader: "Booking Contact", pax: 5, members: "Pat Legacy" });
  });

  it("excludes morning departure day from meal vouchers", () => {
    expect(getMealVoucherDates("2026-11-13", "2026-11-16", "08:30")).toEqual([
      "2026-11-13",
      "2026-11-14",
      "2026-11-15",
    ]);
  });

  it("includes departure day for later departures", () => {
    expect(getMealVoucherDates("2026-11-13", "2026-11-16", "5:00 PM")).toEqual([
      "2026-11-13",
      "2026-11-14",
      "2026-11-15",
      "2026-11-16",
    ]);
  });

  it("counts overlapping meal voucher dates only once across flight groups when purchased", () => {
    expect(getTourMealVoucherDates(tour)).toEqual([
      "2026-11-13",
      "2026-11-14",
      "2026-11-15",
      "2026-11-16",
      "2026-11-17",
      "2026-11-18",
    ]);
  });

  it("does not assign meal voucher dates when they were not purchased", () => {
    expect(getTourMealVoucherDates({ ...tour, meal_voucher: "" })).toEqual([]);
    expect(getTourMealVoucherDates({ ...tour, meal_voucher: undefined })).toEqual([]);
  });
});
