import { describe, expect, it } from "vitest";
import { nextInvoiceNumber } from "./invoiceNumbers";

describe("nextInvoiceNumber", () => {
  it("starts numbering at JGT001", () => {
    expect(nextInvoiceNumber([])).toBe("JGT001");
  });

  it("uses the highest existing JGT sequence", () => {
    expect(nextInvoiceNumber(["JGT001", "JGT014", "JGT008"])).toBe("JGT015");
  });

  it("ignores non-JGT and malformed invoice numbers", () => {
    expect(nextInvoiceNumber(["INV-200", "JGT", "JGT12A", "other"])).toBe("JGT001");
  });

  it("continues beyond three digits without truncating", () => {
    expect(nextInvoiceNumber(["JGT999"])).toBe("JGT1000");
  });
});
