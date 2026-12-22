import type { RequestHandler } from "express";
import { createWalkInInvoice as createWalkInInvoiceInSqlite, deleteInvoice as deleteInvoiceFromSqlite, deleteQuotationPreset as deleteQuotationPresetFromSqlite, getInvoicePaymentReceipt, getInvoices as getInvoicesFromSqlite, getQuotationPresets as getQuotationPresetsFromSqlite, getTourById, saveInvoice as saveInvoiceToSqlite, saveQuotationPreset as saveQuotationPresetToSqlite, updateQuotationStatus as updateQuotationStatusInSqlite, updateWalkInInvoice as updateWalkInInvoiceInSqlite } from "../db";
import { sendInvoiceEmail, sendNotificationEmail, type EmailNotification } from "../email";
import { getSessionFromRequest } from "./auth";
import { invoicePaymentTotal } from "../../shared/invoicePayments";
import { hasRequiredInvoiceGearSizes } from "../../shared/invoiceGear";

const getAdminSession = (req: Parameters<RequestHandler>[0], res: Parameters<RequestHandler>[1]) => {
  const session = getSessionFromRequest(req);
  if (!session) {
    res.status(401).json({ error: "Authentication required" });
    return null;
  }
  if (session.role !== "admin") {
    res.status(403).json({ error: "Admin access required" });
    return null;
  }
  return session;
};

export const getInvoiceReferences: RequestHandler = async (req, res) => {
  const session = getSessionFromRequest(req);
  if (!session) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }
  try {
    const invoices = await getInvoicesFromSqlite();
    res.json(invoices.filter((invoice) => invoice.documentType === "invoice").map((invoice) => ({
      id: invoice.id,
      tourId: invoice.tourId || "",
      invoiceNumber: invoice.invoiceNumber || "",
      customerName: invoice.customerName || "",
      customerEmail: invoice.customerEmail || "",
      paidAmount: (Number(invoice.paymentCredit) || 0) + invoicePaymentTotal(invoice.payments),
      isWalkIn: Boolean(invoice.walkInCreatedBy),
      scheduleActionsAvailable: Boolean(invoice.walkInCreatedBy && (session.role === "admin" || session.role === "staff" && invoice.walkInCreatedBy === session.userId)),
    })));
  } catch (error) {
    console.error("Error fetching invoice references:", error);
    res.status(500).json({ error: "Failed to fetch invoice references" });
  }
};

export const getWalkInInvoice: RequestHandler = async (req, res) => {
  const session = getSessionFromRequest(req);
  if (!session) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }
  try {
    const invoice = (await getInvoicesFromSqlite()).find((entry: any) =>
      entry.id === req.params.invoiceId && entry.documentType === "invoice" && entry.walkInCreatedBy,
    );
    if (!invoice) {
      res.status(404).json({ error: "Walk-in invoice not found" });
      return;
    }
    if (session.role !== "admin" && (session.role !== "staff" || invoice.walkInCreatedBy !== session.userId)) {
      res.status(403).json({ error: "You can only access invoices created from your walk-in bookings." });
      return;
    }
    res.json(invoice);
  } catch (error) {
    console.error("Error fetching walk-in invoice:", error);
    res.status(500).json({ error: "Failed to fetch walk-in invoice" });
  }
};

export const getQuotationPresets: RequestHandler = async (req, res) => {
  if (!getAdminSession(req, res)) return;
  const search = typeof req.query.search === "string" ? req.query.search.slice(0, 120) : "";
  const requestedPage = Number(req.query.page);
  const requestedPageSize = Number(req.query.pageSize);
  const page = Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const pageSize = Number.isInteger(requestedPageSize) && requestedPageSize > 0 ? Math.min(requestedPageSize, 50) : 20;
  try {
    res.json(await getQuotationPresetsFromSqlite(search, page, pageSize));
  } catch (error) {
    console.error("Error fetching quotation presets:", error);
    res.status(500).json({ error: "Failed to fetch quotation presets" });
  }
};

export const saveQuotationPreset: RequestHandler = async (req, res) => {
  if (!getAdminSession(req, res)) return;
  const { id, name, document } = req.body || {};
  if (typeof id !== "string" || !id || typeof name !== "string" || !name.trim() || !document || typeof document !== "object" || document.documentType !== "quotation" || !Array.isArray(document.items)) {
    res.status(400).json({ error: "Provide a name and a quotation to save as a preset" });
    return;
  }
  try {
    const reusableDocument = {
      ...document,
      id: "",
      documentType: "quotation",
      quotationNumber: "",
      status: "draft",
      convertedFromQuotationId: undefined,
      convertedToInvoiceId: undefined,
      tourId: "",
      invoiceNumber: "",
      invoiceDate: "",
      customerName: "",
      customerEmail: "",
      periodStart: "",
      periodEnd: "",
    };
    res.json(await saveQuotationPresetToSqlite({ id, name, document: reusableDocument }));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not save quotation preset";
    res.status(/already exists/.test(message) ? 409 : 500).json({ error: message });
  }
};

export const deleteQuotationPreset: RequestHandler = async (req, res) => {
  if (!getAdminSession(req, res)) return;
  try {
    const deleted = await deleteQuotationPresetFromSqlite(req.params.id);
    if (!deleted) {
      res.status(404).json({ error: "Quotation preset not found" });
      return;
    }
    res.json({ success: true });
  } catch (error) {
    console.error("Error deleting quotation preset:", error);
    res.status(500).json({ error: "Failed to delete quotation preset" });
  }
};

export const getInvoicePaymentReceiptFile: RequestHandler = async (req, res) => {
  if (!getAdminSession(req, res)) return;
  try {
    const receipt = await getInvoicePaymentReceipt(req.params.invoiceId, req.params.receiptId);
    if (!receipt) {
      res.status(404).json({ error: "Payment receipt not found" });
      return;
    }
    const filename = receipt.name.replace(/[\"\r\n]/g, "_");
    res.setHeader("Content-Type", receipt.mime_type);
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.send(Buffer.from(receipt.data_base64, "base64"));
  } catch (error) {
    console.error("Error fetching payment receipt:", error);
    res.status(500).json({ error: "Failed to fetch payment receipt" });
  }
};

export const getInvoices: RequestHandler = async (req, res) => {
  if (!getAdminSession(req, res)) return;

  try {
    res.json(await getInvoicesFromSqlite());
  } catch (error) {
    console.error("Error fetching invoices:", error);
    res.status(500).json({ error: "Failed to fetch invoices" });
  }
};

export const createWalkInInvoice: RequestHandler = async (req, res) => {
  const session = getSessionFromRequest(req);
  if (!session) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }
  if (session.role !== "admin" && session.role !== "staff") {
    res.status(403).json({ error: "Staff access required" });
    return;
  }

  const { tour, invoice } = req.body || {};
  const items = invoice?.items;
  if (!tour || typeof tour !== "object" || !invoice || typeof invoice !== "object" ||
    typeof tour.start_date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(tour.start_date) ||
    typeof invoice.customerName !== "string" || !invoice.customerName.trim() ||
    !Number.isInteger(Number(invoice.guestCount)) || Number(invoice.guestCount) < 1 || Number(invoice.guestCount) > 100 ||
    !Array.isArray(items) || items.length < 1 || items.length > 100 ||
    items.some((item: any) => !item || typeof item.description !== "string" ||
      !Number.isFinite(Number(item.quantity)) || Number(item.quantity) < 0 ||
      !Number.isFinite(Number(item.unitPrice)) || Number(item.unitPrice) < 0 ||
      item.adjustmentType !== undefined && !["discount", "tip"].includes(item.adjustmentType)) ||
    invoice.documentType !== undefined && invoice.documentType !== "invoice") {
    res.status(400).json({ error: "Complete the walk-in guest, date, and invoice item details." });
    return;
  }
  if (!hasRequiredInvoiceGearSizes(items)) {
    res.status(400).json({ error: "Enter a size for each gear item." });
    return;
  }

  const tourFields = ["start_date", "language", "name", "email", "pax", "group_id", "dnr", "td", "agent", "arrival", "departure", "accommodation", "hotel_stays", "gears", "snowshoe", "nlt", "city_tour", "hiking", "fishing", "dog_sledging", "snowmobile_atv", "aurora_village", "aurora_village_activity", "remarks", "leader_first_name", "leader_last_name", "members"];
  const safeTour = Object.fromEntries(tourFields.filter((field) => field in tour).map((field) => [field, tour[field]]));

  try {
    const result = await createWalkInInvoiceInSqlite(safeTour, { ...invoice, walkInCreatedBy: session.userId });
    const changes = Object.fromEntries(Object.entries(safeTour).map(([key, value]) => [key, { new: value }]));
    const notification: EmailNotification = {
      action: "create",
      type: "tour",
      changes,
      changedBy: { id: session.userId, name: session.name, email: session.email },
      recordId: result.tour.id,
      recordName: result.tour.name || result.invoice.invoiceNumber,
      timestamp: new Date().toISOString(),
    };
    let emailSent = null;
    try {
      emailSent = await sendNotificationEmail(notification, tour.customRecipients);
    } catch (error) {
      console.error("Walk-in invoice saved but tour notification failed:", error);
    }
    res.status(201).json({ ...result, emailSent });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not save walk-in invoice";
    const conflict = /already exists/.test(message);
    res.status(conflict ? 409 : 400).json({ error: message });
  }
};

export const updateWalkInInvoice: RequestHandler = async (req, res) => {
  const session = getSessionFromRequest(req);
  if (!session) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }
  if (session.role !== "admin" && session.role !== "staff") {
    res.status(403).json({ error: "Staff access required" });
    return;
  }

  const { tour, invoice } = req.body || {};
  const items = invoice?.items;
  if (!tour || typeof tour !== "object" || !invoice || typeof invoice !== "object" ||
    typeof tour.start_date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(tour.start_date) ||
    typeof invoice.customerName !== "string" || !invoice.customerName.trim() ||
    !Number.isInteger(Number(invoice.guestCount)) || Number(invoice.guestCount) < 1 || Number(invoice.guestCount) > 100 ||
    !Array.isArray(items) || items.length < 1 || items.length > 100 ||
    items.some((item: any) => !item || typeof item.description !== "string" ||
      !Number.isFinite(Number(item.quantity)) || Number(item.quantity) < 0 ||
      !Number.isFinite(Number(item.unitPrice)) || Number(item.unitPrice) < 0 ||
      item.adjustmentType !== undefined && !["discount", "tip"].includes(item.adjustmentType)) ||
    invoice.documentType !== undefined && invoice.documentType !== "invoice") {
    res.status(400).json({ error: "Complete the walk-in guest, date, and invoice item details." });
    return;
  }
  if (!hasRequiredInvoiceGearSizes(items)) {
    res.status(400).json({ error: "Enter a size for each gear item." });
    return;
  }

  const tourFields = ["start_date", "language", "name", "email", "pax", "group_id", "dnr", "td", "agent", "arrival", "departure", "accommodation", "hotel_stays", "gears", "snowshoe", "nlt", "city_tour", "hiking", "fishing", "dog_sledging", "snowmobile_atv", "aurora_village", "aurora_village_activity", "remarks", "leader_first_name", "leader_last_name", "members"];
  const safeTour = Object.fromEntries(tourFields.filter((field) => field in tour).map((field) => [field, tour[field]]));

  try {
    const existingInvoices = await getInvoicesFromSqlite();
    const existingInvoice = existingInvoices.find((entry: any) => entry.id === req.params.invoiceId && entry.documentType === "invoice" && entry.walkInCreatedBy);
    if (!existingInvoice) {
      res.status(404).json({ error: "Walk-in invoice not found" });
      return;
    }
    if (session.role !== "admin" && (session.role !== "staff" || existingInvoice.walkInCreatedBy !== session.userId)) {
      res.status(403).json({ error: "You can only edit invoices created from your walk-in bookings." });
      return;
    }

    const previousTour = await getTourById(existingInvoice.tourId);
    if (!previousTour) {
      res.status(404).json({ error: "Walk-in tour not found" });
      return;
    }
    const result = await updateWalkInInvoiceInSqlite(existingInvoice.id, safeTour, invoice);
    const changes = Object.fromEntries(Object.entries(safeTour).map(([key, value]) => [key, { old: previousTour[key], new: value }]));
    let emailSent = null;
    try {
      emailSent = await sendNotificationEmail({
        action: "update",
        type: "tour",
        changes,
        changedBy: { id: session.userId, name: session.name, email: session.email },
        recordId: result.tour?.id || existingInvoice.tourId,
        recordName: result.tour?.name || existingInvoice.invoiceNumber,
        timestamp: new Date().toISOString(),
      }, tour.customRecipients);
    } catch (error) {
      console.error("Walk-in invoice updated but tour notification failed:", error);
    }
    res.json({ ...result, emailSent });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not update walk-in invoice";
    const conflict = /already exists/.test(message);
    res.status(conflict ? 409 : 400).json({ error: message });
  }
};

export const saveInvoice: RequestHandler = async (req, res) => {
  if (!getAdminSession(req, res)) return;

  const invoice = req.body;
  const isQuotation = invoice?.documentType === "quotation";
  if (!invoice || typeof invoice !== "object" || typeof invoice.id !== "string" || !invoice.id ||
    typeof invoice.customerName !== "string" || !invoice.customerName.trim() ||
    isQuotation && invoice.quotationNumber !== undefined && typeof invoice.quotationNumber !== "string" ||
    !Array.isArray(invoice.items)) {
    res.status(400).json({ error: isQuotation ? "Enter the customer name before saving the quotation" : "Enter the guest name before saving the invoice" });
    return;
  }
  if (!hasRequiredInvoiceGearSizes(invoice.items)) {
    res.status(400).json({ error: "Enter a size for each gear item." });
    return;
  }

  try {
    res.json(await saveInvoiceToSqlite(invoice));
  } catch (error) {
    console.error("Error saving invoice:", error);
    const errorMessage = error instanceof Error ? error.message : "Failed to save invoice";
    const invalidPayment = error instanceof Error && /payment|refund|receipt/i.test(error.message);
    const conflict = /already exists|Only accepted quotations|already been converted|no longer exists|cannot change type|converted quotation cannot be changed/.test(errorMessage);
    res.status(invalidPayment ? 400 : conflict ? 409 : 500).json({ error: invalidPayment || conflict ? errorMessage : "Failed to save invoice" });
  }
};

export const updateQuotationStatus: RequestHandler = async (req, res) => {
  if (!getAdminSession(req, res)) return;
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
  if (!getAdminSession(req, res)) return;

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
  if (sender.role !== "admin" && sender.role !== "staff") {
    res.status(403).json({ error: "Staff access required" });
    return;
  }

  const { invoiceId, recipients, pdfBase64, filename, message } = req.body;
  if (typeof invoiceId !== "string" || !invoiceId || !Array.isArray(recipients) || recipients.length === 0 || recipients.length > 20 ||
    (message !== undefined && (typeof message !== "string" || message.length > 10000)) ||
    recipients.some((email: unknown) => typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) ||
    typeof pdfBase64 !== "string" || pdfBase64.length > 8 * 1024 * 1024 ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(pdfBase64) || pdfBase64.length % 4 !== 0 ||
    typeof filename !== "string" || !/^[a-zA-Z0-9._ -]{1,120}\.pdf$/i.test(filename)) {
    res.status(400).json({ error: "Provide a saved document, valid recipients, and a PDF attachment" });
    return;
  }

  const pdf = Buffer.from(pdfBase64, "base64");
  if (pdf.length > 6 * 1024 * 1024 || pdf.subarray(0, 5).toString() !== "%PDF-") {
    res.status(400).json({ error: "The invoice PDF is invalid or too large" });
    return;
  }

  try {
    const savedInvoice = (await getInvoicesFromSqlite()).find((entry: any) => entry.id === invoiceId);
    if (!savedInvoice) {
      res.status(404).json({ error: "Saved document not found" });
      return;
    }
    if (sender.role !== "admin" && savedInvoice.walkInCreatedBy !== sender.userId) {
      res.status(403).json({ error: "You can only email invoices created from your walk-in booking." });
      return;
    }
    const isQuotation = savedInvoice.documentType === "quotation";
    if (savedInvoice.tourId) {
      const assignedTour = await getTourById(savedInvoice.tourId);
      if (!assignedTour || assignedTour.is_cancelled) {
        res.status(409).json({ error: "The assigned guest tour is no longer available" });
        return;
      }
    } else if (!isQuotation) {
      res.status(409).json({ error: "Save the invoice with guest details before sending" });
      return;
    }
    const reference = (isQuotation ? savedInvoice.quotationNumber : savedInvoice.invoiceNumber) || "from JiGuang Tour";
    const subject = `${isQuotation ? "Quotation" : "Invoice"} ${String(reference).replace(/[\r\n]/g, " ").slice(0, 80)}`;

    await sendInvoiceEmail(recipients, subject, pdf, filename, sender.email, sender.name, typeof message === "string" ? message : "", isQuotation);
    const quotation = isQuotation && savedInvoice.status !== "accepted"
      ? await updateQuotationStatusInSqlite(savedInvoice.id, "sent")
      : savedInvoice;
    res.json({ success: true, recipientCount: recipients.length, status: quotation?.status });
  } catch (error) {
    console.error("Error sending invoice:", error);
    res.status(503).json({ error: error instanceof Error ? error.message : "Could not send invoice" });
  }
};
