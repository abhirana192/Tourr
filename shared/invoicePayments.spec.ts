import { describe, expect, it } from "vitest";
import { invoicePaymentMethodsForItem, invoicePaymentTotal, type InvoicePayment } from "./invoicePayments";

const payments: InvoicePayment[] = [
  { id: "p1", itemId: "activity-1", amount: 50, date: "2026-06-20", method: "Cash", otherMethod: "", receipts: [] },
  { id: "p2", itemId: "activity-1", amount: 25, date: "2026-06-21", method: "Other", otherMethod: "Money order", receipts: [] },
  { id: "p3", itemId: "activity-2", amount: 0, date: "2026-06-21", method: "Credit", otherMethod: "", receipts: [] },
];

describe("invoice payments", () => {
  it("totals multiple payment entries", () => {
    expect(invoicePaymentTotal(payments)).toBe(75);
  });

  it("shows only the distinct methods for payments on an activity", () => {
    expect(invoicePaymentMethodsForItem("activity-1", payments)).toEqual(["Cash", "Money order"]);
    expect(invoicePaymentMethodsForItem("activity-2", payments)).toEqual([]);
  });

  it("keeps unassigned payments off activity method labels", () => {
    expect(invoicePaymentMethodsForItem("activity-1", [
      { id: "p4", amount: 40, date: "2026-06-22", method: "Bank", otherMethod: "", receipts: [] },
    ])).toEqual([]);
  });
});
