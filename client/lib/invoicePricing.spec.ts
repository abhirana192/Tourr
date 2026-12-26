import { describe, expect, it } from "vitest";
import { formatInvoicePriceOption, getInvoiceActivityValue, getInvoiceSuggestedPrice, INVOICE_PRICE_CATALOG } from "./invoicePricing";

describe("invoice price catalog", () => {
  it("provides suggested prices for activities and rentals", () => {
    expect(getInvoiceSuggestedPrice("Yellowknife City Tour")).toBe(80);
    expect(getInvoiceSuggestedPrice("Parka")).toBe(30);
    expect(getInvoiceSuggestedPrice("Tripod")).toBe(15);
  });

  it("keeps winter gear duration prices distinct", () => {
    const fullSets = INVOICE_PRICE_CATALOG.filter((entry) => entry.description === "Winter Gear – Full Set");
    expect(fullSets.map((entry) => entry.duration)).toEqual(["3 Days / 2 Nights", "4 Days / 3 Nights", "5 Days / 4 Nights"]);
    expect(fullSets.map((entry) => getInvoiceSuggestedPrice(getInvoiceActivityValue(entry)))).toEqual([80, 120, 150]);
  });

  it("shows pre-tax, after-tax, and optional tip prices in the activity selector", () => {
    expect(formatInvoicePriceOption(INVOICE_PRICE_CATALOG[0])).toContain("$125.00 before GST · $131.25 incl. GST · $136.25 with tips");
    expect(formatInvoicePriceOption(INVOICE_PRICE_CATALOG[1])).toContain("$80.00 before GST · $84.00 incl. GST");
  });

  it("returns no suggested price for activities outside the catalog", () => {
    expect(getInvoiceSuggestedPrice("Custom activity")).toBeUndefined();
  });
});
