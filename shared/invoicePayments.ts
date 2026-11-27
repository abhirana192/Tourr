export const PAYMENT_METHODS = ["Cash", "Debit", "Credit", "Mastercard", "e-Transfer", "Bank", "Other"] as const;

export type InvoicePaymentMethod = (typeof PAYMENT_METHODS)[number];

export type InvoicePaymentReceipt = {
  id: string;
  name: string;
  type: string;
  size: number;
  dataUrl?: string;
};

export type InvoicePaymentRefund = {
  id: string;
  amount: number;
  date: string;
  method: InvoicePaymentMethod;
  otherMethod: string;
};

export type InvoiceRefund = {
  id: string;
  amount: number;
  date: string;
  method: InvoicePaymentMethod;
  otherMethod: string;
  remarks: string;
  receipts: InvoicePaymentReceipt[];
};

export type InvoicePayment = {
  id: string;
  itemId?: string;
  amount: number;
  date: string;
  method: InvoicePaymentMethod;
  otherMethod: string;
  remarks?: string;
  refunds?: InvoicePaymentRefund[];
  receipts: InvoicePaymentReceipt[];
};

export const invoicePaymentRefundTotal = (refunds: unknown) => {
  if (!Array.isArray(refunds)) return 0;
  return refunds.reduce((total, value) => {
    if (!value || typeof value !== "object") return total;
    return total + Math.max(0, Number((value as InvoicePaymentRefund).amount) || 0);
  }, 0);
};

export const invoicePaymentNet = (payment: InvoicePayment) => Math.max(0,
  (Number(payment.amount) || 0) - invoicePaymentRefundTotal(payment.refunds),
);

export const invoiceRefundTotal = (refunds: unknown) => {
  if (!Array.isArray(refunds)) return 0;
  return refunds.reduce((total, value) => {
    if (!value || typeof value !== "object") return total;
    return total + Math.max(0, Number((value as InvoiceRefund).amount) || 0);
  }, 0);
};

export const invoicePaymentTotal = (payments: unknown) => {
  if (!Array.isArray(payments)) return 0;
  return payments.reduce((total, value) => {
    if (!value || typeof value !== "object") return total;
    return total + invoicePaymentNet(value as InvoicePayment);
  }, 0);
};

export const calculateInvoiceBalanceDue = (totalAfterTax: number, paymentCredit: unknown, payments: unknown, refunds: unknown = []) =>
  totalAfterTax - (Number(paymentCredit) || 0) - invoicePaymentTotal(payments) + invoiceRefundTotal(refunds);

export const invoicePaymentMethodsForItem = (itemId: string, payments: InvoicePayment[]) => [...new Set(
  payments
    .filter((payment) => payment.itemId === itemId && invoicePaymentNet(payment) > 0)
    .map((payment) => payment.method === "Other" ? payment.otherMethod.trim() || "Other" : payment.method),
)];
