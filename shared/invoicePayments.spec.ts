import { describe, expect, it } from "vitest";
import { calculateInvoiceBalanceDue, invoicePaymentMethodsForItem, invoicePaymentNet, invoicePaymentRefundTotal, invoicePaymentTotal, invoiceRefundTotal, type InvoicePayment } from "./invoicePayments";

const payments: InvoicePayment[] = [
  { id: "p1", itemId: "activity-1", amount: 50, date: "2026-06-20", method: "Cash", otherMethod: "", receipts: [] },
  { id: "p2", itemId: "activity-1", amount: 25, date: "2026-06-21", method: "Other", otherMethod: "Money order", receipts: [] },
  { id: "p3", itemId: "activity-2", amount: 0, date: "2026-06-21", method: "Credit", otherMethod: "", receipts: [] },
];

describe("invoice payments", () => {
  it("totals multiple payment entries", () => {
    expect(invoicePaymentTotal(payments)).toBe(75);
  });

  it("subtracts refunds from payments and invoice totals", () => {
    const refundedPayment = { ...payments[0], refunds: [{ id: "r1", amount: 20, date: "2026-06-22", method: "Bank" as const, otherMethod: "" }] };
    expect(invoicePaymentRefundTotal(refundedPayment.refunds)).toBe(20);
    expect(invoicePaymentNet(refundedPayment)).toBe(30);
    expect(invoicePaymentTotal([refundedPayment, payments[1]])).toBe(55);
    expect(calculateInvoiceBalanceDue(100, 0, [{ ...refundedPayment, amount: 125, refunds: [{ ...refundedPayment.refunds[0], amount: 25 }] }])).toBe(0);
  });

  it("subtracts independent refunds from the overall invoice balance", () => {
    const independentRefunds = [{ id: "r2", amount: 15, date: "2026-06-23", method: "Bank" as const, otherMethod: "", remarks: "Partial refund", receipts: [] }];
    expect(invoiceRefundTotal(independentRefunds)).toBe(15);
    expect(calculateInvoiceBalanceDue(100, 0, payments, independentRefunds)).toBe(40);
  });

  it("keeps overpayments as a negative balance due", () => {
    expect(calculateInvoiceBalanceDue(100, 0, [{ ...payments[0], amount: 125 }])).toBe(-25);
  });

  it("subtracts existing credits and recorded payments from the total", () => {
    expect(calculateInvoiceBalanceDue(100, 20, [{ ...payments[0], amount: 30 }])).toBe(50);
  });

  it("shows only the distinct methods for payments on an activity", () => {
    expect(invoicePaymentMethodsForItem("activity-1", payments)).toEqual(["Cash", "Money order"]);
    expect(invoicePaymentMethodsForItem("activity-2", payments)).toEqual([]);
    expect(invoicePaymentMethodsForItem("activity-1", [{ ...payments[0], refunds: [{ id: "r1", amount: 50, date: "2026-06-22", method: "Bank", otherMethod: "" }] }])).toEqual([]);
  });

  it("keeps unassigned payments off activity method labels", () => {
    expect(invoicePaymentMethodsForItem("activity-1", [
      { id: "p4", amount: 40, date: "2026-06-22", method: "Bank", otherMethod: "", receipts: [] },
    ])).toEqual([]);
  });
});
