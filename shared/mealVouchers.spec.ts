import { describe, expect, it } from "vitest";
import { getMealVoucherCards, getMealVoucherCounts, getMealVoucherIssues, getMealVoucherPurchases, mealVoucherDnr, mealVoucherPurchasesFromDnr } from "./mealVouchers";

describe("meal voucher purchases", () => {
  it("counts paid B, Y, and MP sets from invoice items", () => {
    const purchases = getMealVoucherPurchases([
      { activityKey: "B - Breakfast", description: "B - Breakfast", quantity: 3, unitPrice: 10, discount: 0 },
      { activityKey: "Y - Dinner", description: "Y - Dinner", quantity: 2, unitPrice: 15, discount: 0 },
      { activityKey: "MP - 2 Breakfast + 2 Dinner", description: "MP - 2 Breakfast + 2 Dinner", quantity: 1, unitPrice: 40, discount: 0 },
      { activityKey: "B - Breakfast", description: "B - Breakfast", quantity: 5, unitPrice: 0, discount: 0 },
    ]);

    expect(purchases).toEqual({ B: 3, Y: 2, MP: 1 });
    expect(getMealVoucherCounts(purchases)).toEqual({ breakfast: 5, dinner: 4 });
    expect(getMealVoucherCards(purchases)).toHaveLength(9);
  });

  it("writes voucher quantities into DNR without a prefix and preserves other text", () => {
    const dnr = mealVoucherDnr("group note | MV: B1", { B: 2, Y: 1, MP: 2 });

    expect(dnr).toBe("group note | B2 Y1 MP2");
    expect(mealVoucherPurchasesFromDnr(dnr)).toEqual({ B: 2, Y: 1, MP: 2 });
    expect(mealVoucherPurchasesFromDnr("group note | MV: B1 Y2")).toEqual({ B: 1, Y: 2, MP: 0 });
  });

  it("assigns purchased vouchers to tour dates and uses the tour range for overflow", () => {
    expect(getMealVoucherIssues(
      { B: 1, Y: 1, MP: 0 },
      ["2026-11-13"],
      { start: "2026-11-13", end: "2026-11-16" },
    )).toEqual([
      { meal: "Breakfast", code: "B", validDate: "2026-11-13", validRangeStart: "2026-11-13", validRangeEnd: "2026-11-13", rangeOnly: false },
      { meal: "Dinner", code: "Y", validDate: "2026-11-13 – 2026-11-16", validRangeStart: "2026-11-13", validRangeEnd: "2026-11-16", rangeOnly: true },
    ]);
  });

  it("removes stale voucher codes when no codes are purchased", () => {
    expect(mealVoucherDnr("note | MV: B1", { B: 0, Y: 0, MP: 0 })).toBe("note");
    expect(mealVoucherDnr("note | B1", { B: 0, Y: 0, MP: 0 })).toBe("note");
  });

  it("does not count included activities as purchases", () => {
    expect(getMealVoucherPurchases([
      { kind: "included-activity", activityKey: "MP - 2 Breakfast + 2 Dinner", quantity: 4, unitPrice: 0 },
    ])).toEqual({ B: 0, Y: 0, MP: 0 });
  });
});
