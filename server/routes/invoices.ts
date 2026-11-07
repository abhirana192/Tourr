import type { RequestHandler } from "express";
import { deleteInvoice as deleteInvoiceFromSqlite, getInvoices as getInvoicesFromSqlite, saveInvoice as saveInvoiceToSqlite } from "../db";
import { sendInvoiceEmail } from "../email";
import { getSessionFromRequest } from "./auth";

const escapeHtml = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, (character) => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
}[character] || character));

const money = (value: number) => new Intl.NumberFormat("en-CA", {
  style: "currency",
  currency: "CAD",
}).format(value);

export const getInvoices: RequestHandler = async (req, res) => {
  if (!getSessionFromRequest(req)) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }

  try {
    res.json(await getInvoicesFromSqlite());
  } catch (error) {
    console.error("Error fetching invoices:", error);
    res.status(500).json({ error: "Failed to fetch invoices" });
  }
};

export const saveInvoice: RequestHandler = async (req, res) => {
  if (!getSessionFromRequest(req)) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }

  const invoice = req.body;
  if (!invoice || typeof invoice !== "object" || typeof invoice.id !== "string" || !invoice.id ||
    typeof invoice.invoiceNumber !== "string" || typeof invoice.customerName !== "string" ||
    typeof invoice.items === "undefined" || !Array.isArray(invoice.items)) {
    res.status(400).json({ error: "Invalid invoice data" });
    return;
  }

  try {
    res.json(await saveInvoiceToSqlite(invoice));
  } catch (error) {
    console.error("Error saving invoice:", error);
    res.status(500).json({ error: "Failed to save invoice" });
  }
};

export const deleteInvoice: RequestHandler = async (req, res) => {
  if (!getSessionFromRequest(req)) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }

  const id = req.params.id;
  if (!id) {
    res.status(400).json({ error: "Invoice ID is required" });
    return;
  }

  try {
    const deleted = await deleteInvoiceFromSqlite(id);
    if (!deleted) {
      res.status(404).json({ error: "Invoice not found" });
      return;
    }
    res.json({ success: true });
  } catch (error) {
    console.error("Error deleting invoice:", error);
    res.status(500).json({ error: "Failed to delete invoice" });
  }
};

export const emailInvoice: RequestHandler = async (req, res) => {
  const sender = getSessionFromRequest(req);
  if (!sender) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }

  const { invoice, recipients } = req.body;
  if (!invoice || typeof invoice !== "object" || !Array.isArray(invoice.items) ||
    !Array.isArray(recipients) || recipients.length === 0 ||
    recipients.length > 20 || recipients.some((email: unknown) =>
      typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    )) {
    res.status(400).json({ error: "Provide an invoice and valid recipient email addresses" });
    return;
  }

  const itemRows = invoice.items.map((item: any) => {
    const quantity = Number(item.quantity) || 0;
    const unitPrice = Number(item.unitPrice) || 0;
    const discount = Number(item.discount) || 0;
    return `<tr><td>${escapeHtml(item.description)}</td><td style="text-align:center">${quantity}</td><td style="text-align:right">${money(unitPrice)}</td><td style="text-align:right">${money(discount)}</td><td style="text-align:right">${money(quantity * unitPrice - discount)}</td></tr>`;
  }).join("");
  const subtotal = invoice.items.reduce((total: number, item: any) =>
    total + (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0) - (Number(item.discount) || 0), 0);
  const gst = Number(invoice.gst) || 0;
  const paymentCredit = Number(invoice.paymentCredit) || 0;
  const balanceDue = subtotal + gst - paymentCredit;
  const lineBreaks = (value: unknown) => escapeHtml(value).replace(/\r?\n/g, "<br>");
  const subjectNumber = String(invoice.invoiceNumber || "").replace(/[\r\n]/g, " ").slice(0, 80);
  const subject = `Invoice ${subjectNumber || "from JiGuang Tour"}`;
  const html = `<!doctype html><html><body style="margin:0;background:#f1f5f9;padding:24px;font-family:Arial,sans-serif;color:#172033"><main style="max-width:760px;margin:auto;background:#fff;padding:28px;border:1px solid #d1d5db"><header style="display:flex;justify-content:space-between;gap:20px;border-bottom:2px solid #172033;padding-bottom:16px"><div><h1 style="margin:0 0 8px;font-size:24px">${escapeHtml(invoice.companyName)}</h1><div>${escapeHtml(invoice.companyAddress)}</div><div>${escapeHtml(invoice.companyPhones)}</div><div>${escapeHtml(invoice.companyEmail)}</div><small>GST No.: ${escapeHtml(invoice.gstNumber)}</small></div><div><b>Invoice Date:</b> ${escapeHtml(invoice.invoiceDate)}<br><b>Invoice #:</b> ${escapeHtml(invoice.invoiceNumber)}<br><b>Your Ref:</b> ${escapeHtml(invoice.yourRef)}<br><b>O/Rep:</b> ${escapeHtml(invoice.orderRep)}<br><b>O/Ref:</b> ${escapeHtml(invoice.orderRef)}</div></header><h2 style="font-size:16px;margin:20px 0 4px">BILL TO: ${escapeHtml(invoice.customerName)}</h2><div>${escapeHtml(invoice.customerEmail)}</div><p>${lineBreaks(invoice.description)}</p><p><b>Tour period:</b> ${escapeHtml(invoice.periodStart)} – ${escapeHtml(invoice.periodEnd)}</p><table style="width:100%;border-collapse:collapse" border="1" cellpadding="8"><thead style="background:#f3f4f6"><tr><th style="text-align:left">Items</th><th>Unit</th><th>Price</th><th>Discount</th><th>Net Amount (CAD)</th></tr></thead><tbody>${itemRows}</tbody></table><table style="width:50%;margin:16px 0 16px auto;border-collapse:collapse" border="1" cellpadding="8"><tbody><tr><th style="text-align:left">Sub Total</th><td style="text-align:right">${money(subtotal)}</td></tr><tr><th style="text-align:left">GST</th><td style="text-align:right">${money(gst)}</td></tr><tr><th style="text-align:left">Payment / Credit</th><td style="text-align:right">${money(paymentCredit)}</td></tr><tr style="background:#84cc16"><th style="text-align:left">Balance Due</th><td style="text-align:right">${money(balanceDue)}</td></tr></tbody></table>${invoice.remarks ? `<p><b>Remarks:</b><br>${lineBreaks(invoice.remarks)}</p>` : ""}<hr><div style="font-size:12px;line-height:1.5">${lineBreaks(invoice.terms)}</div></main></body></html>`;
  const text = `${invoice.companyName}\nInvoice ${invoice.invoiceNumber}\nCustomer: ${invoice.customerName}\nTour: ${invoice.description}\nPeriod: ${invoice.periodStart} - ${invoice.periodEnd}\nSubtotal: ${money(subtotal)}\nGST: ${money(gst)}\nPayment/Credit: ${money(paymentCredit)}\nBalance due: ${money(balanceDue)}\n\n${invoice.terms}`;

  try {
    await sendInvoiceEmail(recipients, subject, html, text, sender.email, sender.name);
    res.json({ success: true, recipientCount: recipients.length });
  } catch (error) {
    console.error("Error sending invoice:", error);
    res.status(503).json({ error: error instanceof Error ? error.message : "Could not send invoice" });
  }
};
