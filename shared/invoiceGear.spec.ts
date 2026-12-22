import { describe, expect, it } from "vitest";
import { hasRequiredInvoiceGearSizes, invoiceGearNotes, isSizedGearActivity } from "./invoiceGear";

describe("invoice gear sizes", () => {
  it("requires a size for sized rental items", () => {
    expect(isSizedGearActivity("Winter Gear – Full Set" )).toBe(true);
    expect(hasRequiredInvoiceGearSizes([{ activityKey: "Parka", quantity: 2 }])).toBe(false);
    expect(hasRequiredInvoiceGearSizes([{ activityKey: "Parka", quantity: 2, gearSize: "M" }])).toBe(false);
    expect(hasRequiredInvoiceGearSizes([{ activityKey: "Parka", quantity: 2, gearSize: "M, L" }])).toBe(true);
  });

  it("does not require sizes for non-sized rentals or zero quantity", () => {
    expect(isSizedGearActivity("Tripod")).toBe(false);
    expect(hasRequiredInvoiceGearSizes([{ activityKey: "Tripod", quantity: 1 }])).toBe(true);
    expect(hasRequiredInvoiceGearSizes([{ activityKey: "Parka", quantity: 0 }])).toBe(true);
  });

  it("creates internal tour notes without adding them to invoice descriptions", () => {
    expect(invoiceGearNotes([
      { description: "Parka", quantity: 1, gearSize: "XL" },
      { description: "Tripod", quantity: 1 },
    ])).toBe("Parka: XL");
  });
});
