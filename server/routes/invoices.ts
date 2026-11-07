import type { RequestHandler } from "express";
import { deleteInvoice as deleteInvoiceFromSqlite, getInvoices as getInvoicesFromSqlite, getTourById, saveInvoice as saveInvoiceToSqlite } from "../db";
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
  if (!invoice || typeof invoice !== "object" || typeof invoice.id !== "string" || !invoice.id ||
    typeof invoice.invoiceNumber !== "string" || !invoice.invoiceNumber.trim() || typeof invoice.customerName !== "string" ||
    !Array.isArray(invoice.items)) {
    res.status(400).json({ error: "Invalid invoice data" });
    return;
  }

  try {
    res.json(await saveInvoiceToSqlite(invoice));
  } catch (error) {
    console.error("Error saving invoice:", error);
    const duplicateInvoice = error instanceof Error && error.message === "Invoice number already exists. Enter a unique invoice number.";
    res.status(duplicateInvoice ? 409 : 500).json({ error: duplicateInvoice ? error.message : "Failed to save invoice" });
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

  const { invoiceId, invoiceNumber, recipients, pdfBase64, filename } = req.body;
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

  const subjectNumber = typeof invoiceNumber === "string"
    ? invoiceNumber.replace(/[\r\n]/g, " ").slice(0, 80)
    : "";
  const subject = `Invoice ${subjectNumber || "from JiGuang Tour"}`;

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

    await sendInvoiceEmail(recipients, subject, pdf, filename, sender.email, sender.name);
    res.json({ success: true, recipientCount: recipients.length });
  } catch (error) {
    console.error("Error sending invoice:", error);
    res.status(503).json({ error: error instanceof Error ? error.message : "Could not send invoice" });
  }
};
