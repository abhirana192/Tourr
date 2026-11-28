import { describe, expect, it } from "vitest";
import { calculateInvoiceBalanceDue, calculateInvoiceTotalAfterTax, invoicePaymentTotal, normalizeInvoicePayments, type InvoicePayment } from "./invoicePayments";

const payments: InvoicePayment[] = [
  { id: "p1", amount: 50, date: "2026-06-20", method: "Cash", otherMethod: "", receipts: [] },
  { id: "p2", amount: 25, date: "2026-06-21", method: "Other", otherMethod: "Money order", receipts: [] },
  { id: "p3", amount: 0, date: "2026-06-21", method: "Credit", otherMethod: "", receipts: [] },
];

describe("invoice payments", () => {
  it("totals signed payment and refund entries", () => {
    expect(invoicePaymentTotal([...payments, { ...payments[0], id: "r1", amount: -20 }])).toBe(55);
  });

  it("adds tips after tax and clamps negative tips to zero", () => {
    expect(calculateInvoiceTotalAfterTax(100, 5, 12.5)).toBe(117.5);
    expect(calculateInvoiceTotalAfterTax(100, 5, -12.5)).toBe(105);
  });

  it("subtracts signed entries from the invoice total", () => {
    expect(calculateInvoiceBalanceDue(100, 0, [...payments, { ...payments[0], id: "r1", amount: -15 }])).toBe(40);
  });

  it("keeps overpayments as a negative balance due", () => {
    expect(calculateInvoiceBalanceDue(100, 0, [{ ...payments[0], amount: 125 }])).toBe(-25);
  });

  it("subtracts existing credits and recorded payments from the total", () => {
    expect(calculateInvoiceBalanceDue(100, 20, [{ ...payments[0], amount: 30 }])).toBe(50);
  });

  it("converts saved linked and independent refunds into negative payment entries", () => {
    const normalized = normalizeInvoicePayments(
      [{
        ...payments[0],
        amount: 50,
        refunds: [{ id: "linked-refund", amount: 20, date: "2026-06-22", method: "Bank", otherMethod: "" }],
      }],
      [{ id: "independent-refund", amount: 10, date: "2026-06-23", method: "Other", otherMethod: "Wire", remarks: "Returned", receipts: [] }],
    );
    expect(normalized.map(({ id, amount }) => [id, amount])).toEqual([
      ["p1", 50],
      ["linked-refund", -20],
      ["independent-refund", -10],
    ]);
    expect(normalized[2]).toMatchObject({ date: "2026-06-23", method: "Other", otherMethod: "Wire", remarks: "Returned" });
    expect(invoicePaymentTotal(normalized)).toBe(20);
  });

  it("preserves saved payment audit history while normalizing entries", () => {
    const history = [{ id: "history-1", action: "updated", at: "2026-06-24T10:30:00.000Z", changes: ["Amount: $50.00 → $75.00"], reason: "Corrected the amount", userId: "staff-1", userName: "Alex Staff", userEmail: "alex@example.com" }];
    const [normalized] = normalizeInvoicePayments([{ ...payments[0], history }]);
    expect(normalized.history).toEqual(history);
  });
});
