import "dotenv/config";
import express from "express";
import cors from "cors";
import crypto from "crypto";
import path from "path";
import { fileURLToPath } from "url";
import http from "http";
import { initializeWebSocket } from "./websocket";
import { getDatabase } from "./db";
import { handleDemo } from "./routes/demo";
import { getTours, createTour, updateTour, deleteTour, saveTourSchedule, saveTourFlightGroups, getTourSchedule, translateText } from "./routes/tours";
import { getAllStaff, createStaff, updateStaff, deleteStaff } from "./routes/staff";
import { login, logout, getSession } from "./routes/auth";
import { initializeDemo, initializePasswords } from "./routes/setup";
import { getAssignments, saveAssignment, deleteAssignment } from "./routes/assignments";
import { createWalkInInvoice, deleteInvoice, deleteQuotationPreset, getInvoicePaymentReceiptFile, getInvoiceReferences, getInvoices, getQuotationPresets, getWalkInInvoice, updateWalkInInvoice, saveInvoice, saveQuotationPreset, emailInvoice, updateQuotationStatus } from "./routes/invoices";
import { debugStatus, debugCreateAdminManual } from "./routes/debug";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export async function initializeServer() {
  await getDatabase();
  console.log("[Server] Persistent SQLite database initialized");
}

export function createServer() {
  const app = express();
  const httpServer = http.createServer(app);

  // Initialize WebSocket server
  initializeWebSocket(httpServer);

  // Middleware
  app.use(cors({
    origin: true,
    credentials: true,
  }));
  app.use("/api/invoices/send", express.json({ limit: "9mb" }));
  app.use("/api/walk-in-invoices", express.json({ limit: "20mb" }));
  app.use("/api/invoices", express.json({ limit: "20mb" }));
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  // Serve static files from the client build directory
  const clientBuildPath = path.join(__dirname, "../spa");
  console.log(`[Server] Serving static files from: ${clientBuildPath}`);
  app.use(express.static(clientBuildPath));

  // Example API routes
  app.get("/api/ping", (_req, res) => {
    const ping = process.env.PING_MESSAGE ?? "ping";
    res.json({ message: ping });
  });

  app.get("/api/demo", handleDemo);

  // Debug endpoints
  app.get("/api/debug/env", (_req, res) => {
    res.json({
      SUPABASE_URL: process.env.SUPABASE_URL ? "✓ set" : "✗ missing",
      SUPABASE_SERVICE_KEY: process.env.SUPABASE_SERVICE_KEY ? "✓ set" : "✗ missing",
      NODE_ENV: process.env.NODE_ENV,
    });
  });

  app.get("/api/debug/status", debugStatus);
  app.post("/api/debug/create-admin", debugCreateAdminManual);


  // API routes MUST come before the SPA fallback
  // Auth API routes
  app.post("/api/auth/login", login);
  app.post("/api/auth/logout", logout);
  app.get("/api/auth/session", getSession);

  // Setup/initialization routes
  app.post("/api/setup/initialize-demo", initializeDemo);
  app.post("/api/setup/initialize-passwords", initializePasswords);

  // Tour API routes
  app.get("/api/tours", getTours);
  app.get("/api/tours/:id/schedule", getTourSchedule);
  app.post("/api/tours", createTour);
  app.put("/api/tours/:id", updateTour);
  app.patch("/api/tours/:id", updateTour);
  app.delete("/api/tours/:id", deleteTour);
  app.post("/api/tours/:id/schedule", saveTourSchedule);
  app.put("/api/tours/:id/flight-groups", saveTourFlightGroups);
  app.post("/api/translate", translateText);

  // Staff API routes
  app.get("/api/staff", getAllStaff);
  app.post("/api/staff", createStaff);
  app.put("/api/staff/:id", updateStaff);
  app.delete("/api/staff/:id", deleteStaff);

  // Activity Assignment API routes
  app.get("/api/assignments", getAssignments);
  app.post("/api/assignments", saveAssignment);
  app.delete("/api/assignments/:id", deleteAssignment);

  // Invoice routes
  app.get("/api/quotation-presets", getQuotationPresets);
  app.post("/api/quotation-presets", saveQuotationPreset);
  app.delete("/api/quotation-presets/:id", deleteQuotationPreset);
  app.get("/api/invoice-references", getInvoiceReferences);
  app.get("/api/walk-in-invoices/:invoiceId", getWalkInInvoice);
  app.put("/api/walk-in-invoices/:invoiceId", updateWalkInInvoice);
  app.get("/api/invoices", getInvoices);
  app.get("/api/invoices/:invoiceId/payments/:receiptId", getInvoicePaymentReceiptFile);
  app.post("/api/invoices", saveInvoice);
  app.post("/api/walk-in-invoices", createWalkInInvoice);
  app.patch("/api/invoices/:id/status", updateQuotationStatus);
  app.post("/api/invoices/send", emailInvoice);
  app.delete("/api/invoices/:id", deleteInvoice);

  // SPA Fallback - serve index.html for all non-API routes
  // This allows client-side routing to work properly
  // MUST BE LAST - catch-all route
  app.use((_req, res) => {
    const indexPath = path.join(clientBuildPath, "index.html");
    console.log(`[Server] SPA fallback: serving ${indexPath}`);
    try {
      res.sendFile(indexPath, (err) => {
        if (err) {
          console.error(`[Server] Error sending file ${indexPath}:`, err.message);
          res.status(404).json({ error: "Application files not found" });
        }
      });
    } catch (err) {
      console.error(`[Server] Error in SPA fallback:`, err);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  return { app, httpServer };
}
