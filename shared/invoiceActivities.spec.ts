import { describe, expect, it } from "vitest";
import { getBookedTourActivities } from "./invoiceActivities";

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
