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

  it("requires and saves sizes for package-included winter gear internally", () => {
    const includedGear = { kind: "included-activity", activityKey: "Winter Gear – Full Set", quantity: 2 };
    expect(hasRequiredInvoiceGearSizes([includedGear])).toBe(false);
    expect(hasRequiredInvoiceGearSizes([{ ...includedGear, gearSize: "M, L" }])).toBe(true);
    expect(invoiceGearNotes([{ ...includedGear, gearSize: "M, L" }])).toBe("Winter Gear – Full Set: M, L");
  });

  it("creates internal tour notes without adding them to invoice descriptions", () => {
    expect(invoiceGearNotes([
      { description: "Parka", quantity: 1, gearSize: "XL" },
      { description: "Tripod", quantity: 1 },
    ])).toBe("Parka: XL");
  });
});
