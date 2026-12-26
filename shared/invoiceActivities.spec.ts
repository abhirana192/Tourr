import { describe, expect, it } from "vitest";
import { getBookedTourActivities, matchesScheduleActivity } from "./invoiceActivities";

describe("matchesScheduleActivity", () => {
  it.each([
    ["Yellowknife City Tour", "City Tour"],
    ["Cameron Falls Hiking Tour", "Cameron Fall Hiking"],
    ["Traditional Net Ice Fishing with Lunch", "Ice Fishing"],
    ["Rod Ice Fishing", "Ice Fishing"],
    ["Traditional Dog Sledding", "Dog Sledging"],
    ["U-Drive Dog Sledding", "Dog Sledging"],
    ["Snowmobile – Shared (1 for 2)", "Snowmobile"],
    ["Snowmobile – Single (1 for 1)", "Snowmobile"],
  ])("matches %s with %s", (booked, scheduled) => {
    expect(matchesScheduleActivity(booked, scheduled)).toBe(true);
  });

  it("does not treat gear or meal vouchers as scheduled activities", () => {
    expect(matchesScheduleActivity("Winter Gear – Full Set", "Dog Sledging")).toBe(false);
    expect(matchesScheduleActivity("MP - 2 Breakfast + 2 Dinner", "City Tour")).toBe(false);
  });
});

describe("getBookedTourActivities", () => {
  it("separates package inclusions from added invoice activities", () => {
    expect(getBookedTourActivities({
      winterPackageId: "E",
      description: "Package E\nIncluded activities: Aurora viewing, City tour, Ice fishing\nGuests: 4",
      items: [
        { kind: "package", description: "Winter Package #E" },
        { kind: "custom", description: "City tour" },
        { kind: "custom", description: "Parka" },
        { kind: "custom", description: "Discount", adjustmentType: "discount" },
      ],
    })).toEqual({
      packageId: "E",
      included: ["Aurora viewing", "City tour", "Ice fishing"],
      added: ["Parka"],
    });
  });

  it("deduplicates activities and ignores malformed or blank items", () => {
    expect(getBookedTourActivities({
      description: "Included activities: City tour, City tour",
      items: [null, { kind: "custom", description: "  City Tour " }, { kind: "custom", description: "  " }, { kind: "custom", description: "Dog sledding" }],
    })).toEqual({ packageId: "", included: ["City tour"], added: ["Dog sledding"] });
  });
});
