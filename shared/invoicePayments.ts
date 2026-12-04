export const PAYMENT_METHODS = ["Cash", "Debit", "Credit", "Mastercard", "e-Transfer", "Bank", "Other"] as const;

export type InvoicePaymentMethod = (typeof PAYMENT_METHODS)[number];

export type InvoicePaymentReceipt = {
  id: string;
  name: string;
  type: string;
  size: number;
  dataUrl?: string;
};

export type InvoicePaymentHistoryEntry = {
  id: string;
  action: "created" | "updated";
  at: string;
  changes: string[];
  reason?: string;
  userId?: string;
  userName?: string;
  userEmail?: string;
};

export type InvoicePayment = {
  id: string;
  amount: number;
  date: string;
  method: InvoicePaymentMethod;
  otherMethod: string;
  remarks?: string;
  receipts: InvoicePaymentReceipt[];
  history?: InvoicePaymentHistoryEntry[];
};

const normalizeInvoicePaymentHistory = (value: unknown): InvoicePaymentHistoryEntry[] => {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): InvoicePaymentHistoryEntry[] => {
    if (!entry || typeof entry !== "object") return [];
    const history = entry as Record<string, unknown>;
    if (!((history.action === "created" || history.action === "updated") && typeof history.at === "string" && Array.isArray(history.changes))) return [];
    return [{
      id: String(history.id || ""),
      action: history.action,
      at: history.at,
      changes: history.changes.filter((change): change is string => typeof change === "string"),
      ...(typeof history.reason === "string" ? { reason: history.reason } : {}),
      ...(typeof history.userId === "string" ? { userId: history.userId } : {}),
      ...(typeof history.userName === "string" ? { userName: history.userName } : {}),
      ...(typeof history.userEmail === "string" ? { userEmail: history.userEmail } : {}),
    }];
  });
};

export const normalizeInvoicePayments = (payments: unknown, independentRefunds: unknown = []): InvoicePayment[] => {
  const entries: InvoicePayment[] = [];
  if (Array.isArray(payments)) {
    payments.forEach((value) => {
      if (!value || typeof value !== "object") return;
      const payment = value as Record<string, unknown>;
      entries.push({
        id: String(payment.id || ""),
        amount: Number(payment.amount) || 0,
        date: String(payment.date || ""),
        method: payment.method as InvoicePaymentMethod,
        otherMethod: String(payment.otherMethod || ""),
        remarks: String(payment.remarks || ""),
        receipts: Array.isArray(payment.receipts) ? payment.receipts as InvoicePaymentReceipt[] : [],
        history: normalizeInvoicePaymentHistory(payment.history),
      });
      if (Array.isArray(payment.refunds)) {
        payment.refunds.forEach((value) => {
          if (!value || typeof value !== "object") return;
          const refund = value as Record<string, unknown>;
          entries.push({
            id: String(refund.id || ""),
            amount: -Math.abs(Number(refund.amount) || 0),
            date: String(refund.date || ""),
            method: refund.method as InvoicePaymentMethod,
            otherMethod: String(refund.otherMethod || ""),
            receipts: [],
          });
        });
      }
    });
  }
  if (Array.isArray(independentRefunds)) {
    independentRefunds.forEach((value) => {
      if (!value || typeof value !== "object") return;
      const refund = value as Record<string, unknown>;
      entries.push({
        id: String(refund.id || ""),
        amount: -Math.abs(Number(refund.amount) || 0),
        date: String(refund.date || ""),
        method: refund.method as InvoicePaymentMethod,
        otherMethod: String(refund.otherMethod || ""),
        remarks: String(refund.remarks || ""),
        receipts: Array.isArray(refund.receipts) ? refund.receipts as InvoicePaymentReceipt[] : [],
      });
    });
  }
  return entries.filter((entry) => entry.id);
};

export const invoicePaymentTotal = (payments: unknown) => {
  if (!Array.isArray(payments)) return 0;
  return payments.reduce((total, value) => {
    if (!value || typeof value !== "object") return total;
    return total + (Number((value as InvoicePayment).amount) || 0);
  }, 0);
};

export const calculateInvoiceTotalAfterTax = (subtotal: number, tax: number, adjustments: unknown) =>
  subtotal + tax + (Number(adjustments) || 0);

export const calculateInvoiceBalanceDue = (totalAfterTax: number, paymentCredit: unknown, payments: unknown) =>
  totalAfterTax - (Number(paymentCredit) || 0) - invoicePaymentTotal(payments);
