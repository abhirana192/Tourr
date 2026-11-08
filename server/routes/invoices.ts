import type { RequestHandler } from "express";
import { deleteInvoice as deleteInvoiceFromSqlite, getInvoices as getInvoicesFromSqlite, getTourById, saveInvoice as saveInvoiceToSqlite, updateQuotationStatus as updateQuotationStatusInSqlite } from "../db";
import { sendInvoiceEmail } from "../email";
import { getSessionFromRequest } from "./auth";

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
  const isQuotation = invoice?.documentType === "quotation";
  if (!invoice || typeof invoice !== "object" || typeof invoice.id !== "string" || !invoice.id ||
    (isQuotation
      ? typeof invoice.quotationNumber !== "string" || !invoice.quotationNumber.trim()
      : typeof invoice.invoiceNumber !== "string" || !invoice.invoiceNumber.trim()) ||
    typeof invoice.customerName !== "string" || !Array.isArray(invoice.items)) {
    res.status(400).json({ error: isQuotation ? "Enter a quotation reference before saving" : "Enter an invoice number before saving" });
    return;
  }

  try {
    res.json(await saveInvoiceToSqlite(invoice));
  } catch (error) {
    console.error("Error saving invoice:", error);
    const duplicateReference = error instanceof Error && /already exists/.test(error.message);
    const conflict = error instanceof Error && /already exists|Only accepted quotations|already been converted|no longer exists|cannot change type|converted quotation cannot be changed/.test(error.message);
    res.status(conflict ? 409 : 500).json({ error: duplicateReference || conflict ? error.message : "Failed to save invoice" });
  }
};

export const updateQuotationStatus: RequestHandler = async (req, res) => {
  if (!getSessionFromRequest(req)) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }
  const id = req.params.id;
  const status = req.body?.status;
  if (!id || !["sent", "accepted"].includes(status)) {
    res.status(400).json({ error: "Provide a quotation and valid status" });
    return;
  }
  try {
    const quotation = await updateQuotationStatusInSqlite(id, status);
    if (!quotation) {
      res.status(404).json({ error: "Quotation not found" });
      return;
    }
    res.json(quotation);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not update quotation";
    res.status(409).json({ error: message });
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
    res.json({ success: true, ...deleted });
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

  const { invoiceId, recipients, pdfBase64, filename } = req.body;
  if (typeof invoiceId !== "string" || !invoiceId || !Array.isArray(recipients) || recipients.length === 0 || recipients.length > 20 ||
    recipients.some((email: unknown) => typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) ||
    typeof pdfBase64 !== "string" || pdfBase64.length > 8 * 1024 * 1024 ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(pdfBase64) || pdfBase64.length % 4 !== 0 ||
    typeof filename !== "string" || !/^[a-zA-Z0-9._ -]{1,120}\.pdf$/i.test(filename)) {
    res.status(400).json({ error: "Provide an invoice, valid recipients, and a PDF attachment" });
    return;
  }

  const pdf = Buffer.from(pdfBase64, "base64");
  if (pdf.length > 6 * 1024 * 1024 || pdf.subarray(0, 5).toString() !== "%PDF-") {
    res.status(400).json({ error: "The invoice PDF is invalid or too large" });
    return;
  }

  try {
    const savedInvoice = (await getInvoicesFromSqlite()).find((entry: any) => entry.id === invoiceId);
    if (!savedInvoice?.tourId) {
      res.status(409).json({ error: "Assign a guest and save the invoice before sending" });
      return;
    }
    const assignedTour = await getTourById(savedInvoice.tourId);
    if (!assignedTour || assignedTour.is_cancelled) {
      res.status(409).json({ error: "The assigned guest tour is no longer available" });
      return;
    }
    const isQuotation = savedInvoice.documentType === "quotation";
    const reference = (isQuotation ? savedInvoice.quotationNumber : savedInvoice.invoiceNumber) || "from JiGuang Tour";
    const subject = `${isQuotation ? "Quotation" : "Invoice"} ${String(reference).replace(/[\r\n]/g, " ").slice(0, 80)}`;

    await sendInvoiceEmail(recipients, subject, pdf, filename, sender.email, sender.name);
    const quotation = isQuotation && savedInvoice.status !== "accepted"
      ? await updateQuotationStatusInSqlite(savedInvoice.id, "sent")
      : savedInvoice;
    res.json({ success: true, recipientCount: recipients.length, status: quotation?.status });
  } catch (error) {
    console.error("Error sending invoice:", error);
    res.status(503).json({ error: error instanceof Error ? error.message : "Could not send invoice" });
  }
};
