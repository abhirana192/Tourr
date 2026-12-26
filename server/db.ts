import initSqlJs, { Database as SqlJsDatabase } from "sql.js";
import fs from "fs";
import os from "os";
import path from "path";
import crypto from "crypto";
import { emptyMealVoucherPurchases, getMealVoucherPurchases, mealVoucherCardCount, mealVoucherDnr } from "../shared/mealVouchers";
import { nextInvoiceNumber } from "../shared/invoiceNumbers";
import { generateGroupId, normalizeGroupId } from "../shared/api";
import { invoiceGearNotes } from "../shared/invoiceGear";
import { getBookedTourActivities } from "../shared/invoiceActivities";
import { calculateInvoiceBalanceDue, calculateInvoiceTotalAfterTax, invoicePaymentTotal, normalizeInvoicePayments, PAYMENT_METHODS, type InvoicePayment, type InvoicePaymentReceipt } from "../shared/invoicePayments";

const defaultDataDirectory = process.env.LOCALAPPDATA
  ? path.join(process.env.LOCALAPPDATA, "Tour Manager")
  : process.env.XDG_DATA_HOME
    ? path.join(process.env.XDG_DATA_HOME, "tour-manager")
    : process.platform === "darwin"
      ? path.join(os.homedir(), "Library", "Application Support", "Tour Manager")
      : path.join(os.homedir(), ".local", "share", "tour-manager");
const dbPath = path.resolve(process.env.SQLITE_DB_PATH || path.join(defaultDataDirectory, "data.db"));

let db: SqlJsDatabase | null = null;
let initPromise: Promise<SqlJsDatabase> | null = null;

const tourColumns = [
  "invoice",
  "language",
  "name",
  "email",
  "pax",
  "group_id",
  "dnr",
  "td",
  "agent",
  "arrival",
  "departure",
  "flight_groups",
  "schedule_start_date",
  "accommodation",
  "hotel_stays",
  "gears",
  "snowshoe",
  "meal_voucher",
  "nlt",
  "city_tour",
  "hiking",
  "fishing",
  "dog_sledging",
  "snowmobile_atv",
  "aurora_village",
  "aurora_village_activity",
  "payment",
  "reservation_number",
  "remarks",
  "start_date",
  "activity_schedule",
  "booked_activities",
  "leader",
  "leader_first_name",
  "leader_last_name",
  "members",
  "arrival_notes",
  "departure_notes",
  "activity_notes",
  "is_cancelled",
] as const;

function hashPassword(password: string): string {
  return crypto.createHash("sha256").update(password + "salt").digest("hex");
}

function serializeValue(value: unknown): string | number | null {
  if (value === undefined || value === null) return null;
  if (typeof value === "boolean") return value ? 1 : 0;
  if (typeof value === "object") return JSON.stringify(value);
  return value as string | number;
}

function queryRows<T extends Record<string, any>>(
  database: SqlJsDatabase,
  query: string,
  values: any[] = [],
): T[] {
  const result = database.exec(query, values);
  if (result.length === 0) return [];
  return result[0].values.map((row) =>
    Object.fromEntries(result[0].columns.map((column, index) => [column, row[index]])),
  ) as T[];
}

function queryOne<T extends Record<string, any>>(
  database: SqlJsDatabase,
  query: string,
  values: any[] = [],
): T | null {
  return queryRows<T>(database, query, values)[0] || null;
}

function ensureUniqueInvoiceNumber(
  database: SqlJsDatabase,
  value: unknown,
  ignoredTourId = "",
  ignoredInvoiceId = "",
) {
  const invoiceNumber = String(value ?? "").trim();
  if (!invoiceNumber) return invoiceNumber;

  const conflictingTour = queryOne(database,
    "SELECT id FROM tours WHERE trim(invoice) <> '' AND lower(trim(invoice)) = lower(?) AND id <> ? LIMIT 1",
    [invoiceNumber, ignoredTourId],
  );
  const conflictingInvoice = queryOne(database,
    "SELECT id FROM invoices WHERE document_type = 'invoice' AND trim(invoice_number) <> '' AND lower(trim(invoice_number)) = lower(?) AND id <> ? LIMIT 1",
    [invoiceNumber, ignoredInvoiceId],
  );
  if (conflictingTour || conflictingInvoice) throw new Error("Invoice number already exists. Enter a unique invoice number.");
  return invoiceNumber;
}

function generateNextInvoiceNumber(database: SqlJsDatabase) {
  const existingNumbers = [
    ...queryRows<{ invoice_number: string }>(database, "SELECT invoice_number FROM invoices WHERE document_type = 'invoice'").map((row) => row.invoice_number),
    ...queryRows<{ invoice: string }>(database, "SELECT invoice FROM tours WHERE trim(invoice) <> ''").map((row) => row.invoice),
  ];
  return nextInvoiceNumber(existingNumbers);
}

function generateQuotationNumber(database: SqlJsDatabase) {
  const sequence = queryOne<{ next_number: number }>(database, "SELECT next_number FROM quotation_reference_sequence WHERE id = 1");
  let nextNumber = sequence?.next_number || 1;
  let quotationNumber = "";
  while (!quotationNumber) {
    const candidate = `QT-${String(nextNumber).padStart(4, "0")}`;
    nextNumber += 1;
    if (!queryOne(database, "SELECT id FROM invoices WHERE document_type = 'quotation' AND lower(trim(quotation_number)) = lower(?) LIMIT 1", [candidate])) {
      quotationNumber = candidate;
    }
  }
  database.run("UPDATE quotation_reference_sequence SET next_number = ? WHERE id = 1", [nextNumber]);
  return quotationNumber;
}

function ensureUniqueQuotationNumber(database: SqlJsDatabase, value: unknown, ignoredInvoiceId = "") {
  const quotationNumber = String(value ?? "").trim();
  if (!quotationNumber) return generateQuotationNumber(database);
  const conflictingQuotation = queryOne(database,
    "SELECT id FROM invoices WHERE document_type = 'quotation' AND trim(quotation_number) <> '' AND lower(trim(quotation_number)) = lower(?) AND id <> ? LIMIT 1",
    [quotationNumber, ignoredInvoiceId],
  );
  if (conflictingQuotation) throw new Error("Quotation reference already exists. Enter a unique quotation reference.");
  return quotationNumber;
}

function initializeSchema(database: SqlJsDatabase) {
  database.run(`
    CREATE TABLE IF NOT EXISTS staff (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      first_name TEXT NOT NULL,
      last_name TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL CHECK(role IN ('admin', 'staff')),
      password_hash TEXT,
      availability_status TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT
    )
  `);

  database.run(`
    CREATE TABLE IF NOT EXISTS tours (
      id TEXT PRIMARY KEY,
      invoice TEXT NOT NULL,
      language TEXT,
      name TEXT NOT NULL,
      email TEXT,
      pax INTEGER,
      group_id TEXT,
      dnr TEXT,
      td TEXT,
      agent TEXT,
      arrival TEXT,
      departure TEXT,
      flight_groups TEXT,
      schedule_start_date TEXT,
      accommodation TEXT,
      hotel_stays TEXT,
      gears TEXT,
      snowshoe TEXT,
      meal_voucher TEXT,
      nlt TEXT,
      city_tour TEXT,
      hiking TEXT,
      fishing TEXT,
      dog_sledging TEXT,
      snowmobile_atv TEXT,
      aurora_village TEXT,
      aurora_village_activity TEXT,
      payment TEXT,
      reservation_number TEXT,
      remarks TEXT,
      start_date TEXT NOT NULL,
      activity_schedule TEXT,
      booked_activities TEXT,
      leader TEXT,
      leader_first_name TEXT,
      leader_last_name TEXT,
      members TEXT,
      arrival_notes TEXT,
      departure_notes TEXT,
      activity_notes TEXT,
      is_cancelled INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT
    )
  `);

  const tourSchemaMigrations = [
    ["email", "TEXT"],
    ["hotel_stays", "TEXT"],
    ["meal_voucher", "TEXT"],
    ["flight_groups", "TEXT"],
    ["schedule_start_date", "TEXT"],
    ["activity_schedule", "TEXT"],
    ["booked_activities", "TEXT"],
    ["leader", "TEXT"],
    ["leader_first_name", "TEXT"],
    ["leader_last_name", "TEXT"],
    ["members", "TEXT"],
    ["arrival_notes", "TEXT"],
    ["departure_notes", "TEXT"],
    ["activity_notes", "TEXT"],
    ["is_cancelled", "INTEGER NOT NULL DEFAULT 0"],
    ["updated_at", "TEXT"],
  ];
  const existingTourColumns = new Set(
    queryRows<{ name: string }>(database, "PRAGMA table_info(tours)").map((column) => column.name),
  );
  for (const [column, definition] of tourSchemaMigrations) {
    if (!existingTourColumns.has(column)) {
      database.run(`ALTER TABLE tours ADD COLUMN ${column} ${definition}`);
    }
  }

  database.run(`
    CREATE TABLE IF NOT EXISTS tour_schedules (
      id TEXT PRIMARY KEY,
      tour_id TEXT NOT NULL UNIQUE,
      schedule_data TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (tour_id) REFERENCES tours(id) ON DELETE CASCADE
    )
  `);

  database.run(`
    CREATE TABLE IF NOT EXISTS assignments (
      id TEXT PRIMARY KEY,
      assignment_type TEXT NOT NULL CHECK (assignment_type IN ('arrival', 'departure', 'activity')),
      assignment_key TEXT NOT NULL,
      activity_date TEXT NOT NULL,
      van TEXT NOT NULL DEFAULT '',
      employees TEXT NOT NULL DEFAULT '',
      vehicles TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE (assignment_type, assignment_key, activity_date)
    )
  `);

  const assignmentColumns = new Set(
    queryRows<{ name: string }>(database, "PRAGMA table_info(assignments)").map((column) => column.name),
  );
  if (!assignmentColumns.has("vehicles")) {
    database.run("ALTER TABLE assignments ADD COLUMN vehicles TEXT NOT NULL DEFAULT '[]'");
  }

  database.run(`
    CREATE TABLE IF NOT EXISTS invoices (
      id TEXT PRIMARY KEY,
      tour_id TEXT NOT NULL DEFAULT '',
      invoice_number TEXT NOT NULL DEFAULT '',
      customer_name TEXT NOT NULL DEFAULT '',
      document_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      document_type TEXT NOT NULL DEFAULT 'invoice',
      quotation_number TEXT NOT NULL DEFAULT '',
      quotation_name TEXT NOT NULL DEFAULT ''
    )
  `);

  const invoiceColumns = new Set(queryRows<{ name: string }>(database, "PRAGMA table_info(invoices)").map((column) => column.name));
  if (!invoiceColumns.has("document_type")) database.run("ALTER TABLE invoices ADD COLUMN document_type TEXT NOT NULL DEFAULT 'invoice'");
  if (!invoiceColumns.has("quotation_number")) database.run("ALTER TABLE invoices ADD COLUMN quotation_number TEXT NOT NULL DEFAULT ''");
  if (!invoiceColumns.has("quotation_name")) database.run("ALTER TABLE invoices ADD COLUMN quotation_name TEXT NOT NULL DEFAULT ''");
  database.run("CREATE TABLE IF NOT EXISTS quotation_reference_sequence (id INTEGER PRIMARY KEY CHECK (id = 1), next_number INTEGER NOT NULL)");
  database.run("INSERT OR IGNORE INTO quotation_reference_sequence (id, next_number) VALUES (1, 1)");
  database.run("CREATE TABLE IF NOT EXISTS reservation_number_sequence (id INTEGER PRIMARY KEY CHECK (id = 1), next_number INTEGER NOT NULL)");
  const highestReservationNumber = queryRows<{ reservation_number: string }>(database, "SELECT reservation_number FROM tours")
    .map((tour) => /^RES-(\d+)$/i.exec(String(tour.reservation_number || "")))
    .reduce((highest, match) => Math.max(highest, match ? Number(match[1]) : 0), 0);
  database.run("INSERT OR IGNORE INTO reservation_number_sequence (id, next_number) VALUES (1, ?)", [highestReservationNumber + 1]);
  database.run(`
    CREATE TABLE IF NOT EXISTS quotation_presets (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      document_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `);
  database.run(`
    CREATE TABLE IF NOT EXISTS invoice_payment_receipts (
      id TEXT PRIMARY KEY,
      invoice_id TEXT NOT NULL,
      payment_id TEXT NOT NULL,
      name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size INTEGER NOT NULL,
      data_base64 TEXT NOT NULL
    )
  `);
  database.run("CREATE INDEX IF NOT EXISTS idx_invoice_payment_receipts_invoice ON invoice_payment_receipts(invoice_id)");

  database.run("CREATE INDEX IF NOT EXISTS idx_tours_start_date ON tours(start_date)");
  database.run("DROP INDEX IF EXISTS idx_quotation_name_unique");
  database.run("CREATE INDEX IF NOT EXISTS idx_quotation_presets_name ON quotation_presets(name)");
  database.run("CREATE INDEX IF NOT EXISTS idx_tours_invoice ON tours(invoice)");
  database.run("CREATE INDEX IF NOT EXISTS idx_tours_name ON tours(name)");
  database.run("CREATE INDEX IF NOT EXISTS idx_assignments_date ON assignments(activity_date)");
}

function saveDatabase() {
  if (!db) throw new Error("SQLite database is not initialized");
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const temporaryPath = `${dbPath}.${process.pid}.tmp`;
  fs.writeFileSync(temporaryPath, Buffer.from(db.export()));
  fs.renameSync(temporaryPath, dbPath);
}

async function initializeDatabase(): Promise<SqlJsDatabase> {
  if (db) return db;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const SQL = await initSqlJs();
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });

    if (fs.existsSync(dbPath)) {
      db = new SQL.Database(fs.readFileSync(dbPath));
      console.log(`[SQLite] Loaded database from ${dbPath}`);
    } else {
      db = new SQL.Database();
      console.log(`[SQLite] Created database at ${dbPath}`);
    }

    db.run("PRAGMA foreign_keys = ON");
    initializeSchema(db);
    backfillReservationNumbers(db);

    const admin = queryOne(db, "SELECT id FROM staff WHERE lower(first_name) = lower(?)", ["Admin"]);
    if (!admin) {
      const now = new Date().toISOString();
      db.run(
        `INSERT INTO staff (id, email, first_name, last_name, role, password_hash, availability_status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        ["admin-default", "admin@tourmanager.com", "Admin", "User", "admin", hashPassword("admin123"), "available", now],
      );
    }

    saveDatabase();
    return db;
  })();

  return initPromise;
}

export async function getDatabase(): Promise<SqlJsDatabase> {
  if (!db) await initializeDatabase();
  return db as SqlJsDatabase;
}

export async function getAllStaff() {
  const database = await getDatabase();
  return queryRows(database, "SELECT id, email, first_name, last_name, role, created_at, availability_status FROM staff ORDER BY created_at ASC");
}

export async function getStaffById(id: string) {
  const database = await getDatabase();
  return queryOne(database, "SELECT * FROM staff WHERE id = ?", [id]);
}

export async function getStaffByEmail(email: string) {
  const database = await getDatabase();
  return queryOne(database, "SELECT * FROM staff WHERE lower(email) = lower(?)", [email]);
}

export async function getStaffByFirstName(firstName: string) {
  const database = await getDatabase();
  return queryOne(database, "SELECT * FROM staff WHERE lower(first_name) = lower(?)", [firstName]);
}

export async function createStaff(data: any) {
  const database = await getDatabase();
  const staff = {
    ...data,
    id: data.id || `staff-${Date.now()}`,
    last_name: data.last_name || "",
    created_at: data.created_at || new Date().toISOString(),
  };
  database.run(
    `INSERT INTO staff (id, email, first_name, last_name, role, password_hash, availability_status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [staff.id, staff.email, staff.first_name, staff.last_name, staff.role, staff.password_hash || null, staff.availability_status || "available", staff.created_at],
  );
  saveDatabase();
  return getStaffById(staff.id);
}

export async function updateStaff(id: string, updates: any) {
  const database = await getDatabase();
  const current = await getStaffById(id);
  if (!current) return null;

  const fields = ["email", "first_name", "last_name", "role", "password_hash", "availability_status"];
  const values = fields.map((field) => updates[field] ?? current[field]);
  values.push(id);
  database.run(`UPDATE staff SET ${fields.map((field) => `${field} = ?`).join(", ")} WHERE id = ?`, values);
  saveDatabase();
  return getStaffById(id);
}

export async function deleteStaff(id: string) {
  const database = await getDatabase();
  const existing = await getStaffById(id);
  if (!existing) return false;
  database.run("DELETE FROM staff WHERE id = ?", [id]);
  saveDatabase();
  return true;
}

function formatTour(row: Record<string, any>): Record<string, any> {
  return { ...row, email: row.email || "", is_cancelled: row.is_cancelled === 1 || row.is_cancelled === true };
}

function generateReservationNumber(database: SqlJsDatabase) {
  const sequence = queryOne<{ next_number: number }>(database, "SELECT next_number FROM reservation_number_sequence WHERE id = 1");
  let nextNumber = sequence?.next_number || 1;
  let reservationNumber = "";
  while (!reservationNumber) {
    const candidate = `RES-${String(nextNumber).padStart(3, "0")}`;
    nextNumber += 1;
    if (!queryOne(database, "SELECT id FROM tours WHERE reservation_number = ? COLLATE NOCASE", [candidate])) {
      reservationNumber = candidate;
    }
  }
  database.run("UPDATE reservation_number_sequence SET next_number = ? WHERE id = 1", [nextNumber]);
  return reservationNumber;
}

function backfillReservationNumbers(database: SqlJsDatabase) {
  const seen = new Set<string>();
  const tours = queryRows<{ id: string; reservation_number: string | null }>(
    database,
    "SELECT id, reservation_number FROM tours ORDER BY created_at ASC, id ASC",
  );

  for (const tour of tours) {
    const reservationNumber = String(tour.reservation_number || "").trim();
    const normalized = reservationNumber.toLowerCase();
    if (!reservationNumber || seen.has(normalized)) {
      const generated = generateReservationNumber(database);
      database.run("UPDATE tours SET reservation_number = ? WHERE id = ?", [generated, tour.id]);
      seen.add(generated.toLowerCase());
    } else {
      seen.add(normalized);
    }
  }

  database.run("CREATE UNIQUE INDEX IF NOT EXISTS idx_tours_reservation_number ON tours(reservation_number COLLATE NOCASE)");
}

export async function getAllTours() {
  const database = await getDatabase();
  return queryRows(database, "SELECT * FROM tours ORDER BY start_date ASC").map(formatTour);
}

export async function searchTours(dateFrom?: string, dateTo?: string, invoice?: string, name?: string) {
  const database = await getDatabase();
  const conditions: string[] = [];
  const values: string[] = [];
  if (dateFrom) {
    conditions.push("start_date >= ?");
    values.push(dateFrom);
  }
  if (dateTo) {
    conditions.push("start_date <= ?");
    values.push(dateTo);
  }
  if (invoice) {
    conditions.push("lower(invoice) LIKE lower(?)");
    values.push(`%${invoice}%`);
  }
  if (name) {
    conditions.push("lower(name) LIKE lower(?)");
    values.push(`%${name}%`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  return queryRows(database, `SELECT * FROM tours ${where} ORDER BY start_date ASC`, values).map(formatTour);
}

export async function getMealVoucherPurchasesByTourId() {
  const database = await getDatabase();
  const documents = queryRows<{ tour_id: string; document_json: string }>(database,
    "SELECT tour_id, document_json FROM invoices WHERE document_type = 'invoice' AND trim(tour_id) <> ''",
  );
  const purchasesByTourId: Record<string, ReturnType<typeof emptyMealVoucherPurchases>> = {};

  for (const { tour_id, document_json } of documents) {
    const purchases = getMealVoucherPurchases(JSON.parse(document_json).items);
    const total = purchasesByTourId[tour_id] ||= emptyMealVoucherPurchases();
    total.B += purchases.B;
    total.Y += purchases.Y;
    total.MP += purchases.MP;
  }

  return purchasesByTourId;
}

export async function getTourById(id: string) {
  const database = await getDatabase();
  const row = queryOne(database, "SELECT * FROM tours WHERE id = ?", [id]);
  return row ? formatTour(row) : null;
}

export async function createTour(data: any, persist = true): Promise<any> {
  const database = await getDatabase();
  const tour = {
    ...data,
    id: data.id || `tour-${Date.now()}`,
    group_id: String(data.group_id || "").trim(),
    reservation_number: generateReservationNumber(database),
    is_cancelled: data.is_cancelled === true,
    created_at: data.created_at || new Date().toISOString(),
  };
  tour.invoice = ensureUniqueInvoiceNumber(database, tour.invoice, tour.id);
  const columns = ["id", ...tourColumns, "created_at"];
  database.run(
    `INSERT INTO tours (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`,
    columns.map((column) => serializeValue(tour[column as keyof typeof tour])),
  );
  if (persist) saveDatabase();
  return getTourById(tour.id);
}

export async function updateTour(id: string, updates: any, persist = true) {
  const database = await getDatabase();
  const current = await getTourById(id);
  if (!current) return null;

  const fields = tourColumns.filter((column) => column !== "reservation_number" && Object.prototype.hasOwnProperty.call(updates, column) && updates[column] !== undefined);
  if (fields.length === 0) return current;

  if (fields.includes("invoice")) {
    const latestInvoice = queryOne<{ id: string }>(
      database,
      "SELECT id FROM invoices WHERE tour_id = ? AND document_type = 'invoice' ORDER BY updated_at DESC LIMIT 1",
      [id],
    );
    ensureUniqueInvoiceNumber(database, updates.invoice, id, latestInvoice?.id || "");
  }

  const values = fields.map((field) => serializeValue(fields.includes("invoice") && field === "invoice" ? String(updates[field] ?? "").trim() : updates[field]));
  values.push(id);
  database.run(`UPDATE tours SET ${fields.map((field) => `${field} = ?`).join(", ")}, updated_at = ? WHERE id = ?`, [
    ...values.slice(0, -1),
    new Date().toISOString(),
    id,
  ]);

  if (fields.includes("invoice")) {
    const invoiceNumber = String(updates.invoice ?? "").trim();
    const latestInvoice = queryOne<{ id: string; document_json: string }>(
      database,
      "SELECT id, document_json FROM invoices WHERE tour_id = ? AND document_type = 'invoice' ORDER BY updated_at DESC LIMIT 1",
      [id],
    );
    if (latestInvoice) {
      const document = JSON.parse(latestInvoice.document_json);
      document.invoiceNumber = invoiceNumber;
      database.run(
        "UPDATE invoices SET invoice_number = ?, document_json = ?, updated_at = ? WHERE id = ?",
        [invoiceNumber, JSON.stringify(document), new Date().toISOString(), latestInvoice.id],
      );
    }
  }

  if (persist) saveDatabase();
  return getTourById(id);
}

export async function deleteTour(id: string) {
  const database = await getDatabase();
  if (!(await getTourById(id))) return false;
  database.run("DELETE FROM tours WHERE id = ?", [id]);
  saveDatabase();
  return true;
}

export async function getScheduleByTourId(tourId: string) {
  const database = await getDatabase();
  const row = queryOne(database, "SELECT * FROM tour_schedules WHERE tour_id = ?", [tourId]);
  if (!row) return null;
  return {
    ...row,
    schedule_data: JSON.parse(row.schedule_data),
  };
}

export async function saveSchedule(tourId: string, scheduleData: any) {
  const database = await getDatabase();
  const now = new Date().toISOString();
  const existing = await getScheduleByTourId(tourId);
  if (existing) {
    database.run("UPDATE tour_schedules SET schedule_data = ?, updated_at = ? WHERE tour_id = ?", [JSON.stringify(scheduleData), now, tourId]);
  } else {
    database.run(
      "INSERT INTO tour_schedules (id, tour_id, schedule_data, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
      [`schedule-${Date.now()}`, tourId, JSON.stringify(scheduleData), now, now],
    );
  }
  await updateTour(tourId, { activity_schedule: JSON.stringify(scheduleData) });
  saveDatabase();
  return getScheduleByTourId(tourId);
}

export async function saveFlightGroups(tourId: string, groups: Array<Record<string, any>>) {
  const tour = await getTourById(tourId);
  if (!tour) return null;

  const getDate = (value: unknown) => String(value || "").split("|")[0].trim();
  const arrivalGroups = groups.filter((group) => getDate(group.arrival)).sort((a, b) => getDate(a.arrival).localeCompare(getDate(b.arrival)));
  const departureGroups = groups.filter((group) => getDate(group.departure)).sort((a, b) => getDate(a.departure).localeCompare(getDate(b.departure)));
  const currentAnchor = String(tour.schedule_start_date || getDate(tour.arrival));
  const firstArrivalDate = arrivalGroups[0] ? getDate(arrivalGroups[0].arrival) : currentAnchor;
  const scheduleStartDate = firstArrivalDate || currentAnchor;
  const shiftDays = currentAnchor && scheduleStartDate
    ? Math.round((Date.parse(`${currentAnchor}T00:00:00Z`) - Date.parse(`${scheduleStartDate}T00:00:00Z`)) / 86400000)
    : 0;

  let scheduleData: Record<string, unknown> | null = null;
  if (shiftDays !== 0) {
    try {
      const savedSchedule = tour.activity_schedule
        ? JSON.parse(tour.activity_schedule)
        : (await getScheduleByTourId(tourId))?.schedule_data;
      if (savedSchedule && typeof savedSchedule === "object" && !Array.isArray(savedSchedule)) {
        scheduleData = Object.fromEntries(Object.entries(savedSchedule)
          .map(([key, value]) => [Number(key) + shiftDays, value] as const)
          .filter(([dayIndex]) => dayIndex >= 0)
          .map(([dayIndex, value]) => [String(dayIndex), value]));
      }
    } catch {
      scheduleData = null;
    }
  }

  const updated = await updateTour(tourId, {
    flight_groups: JSON.stringify(groups),
    schedule_start_date: scheduleStartDate,
    start_date: firstArrivalDate || tour.start_date,
    arrival: arrivalGroups[0]?.arrival || "",
    departure: departureGroups[departureGroups.length - 1]?.departure || "",
    ...(scheduleData ? { activity_schedule: JSON.stringify(scheduleData) } : {}),
  });

  if (scheduleData) await saveSchedule(tourId, scheduleData);
  return updated;
}

export async function getAssignments() {
  const database = await getDatabase();
  return queryRows(database, "SELECT * FROM assignments ORDER BY activity_date ASC");
}

export async function getAssignmentByKey(assignmentType: string, assignmentKey: string, activityDate: string) {
  const database = await getDatabase();
  return queryOne(database,
    "SELECT * FROM assignments WHERE assignment_type = ? AND assignment_key = ? AND activity_date = ?",
    [assignmentType, assignmentKey, activityDate],
  );
}

export async function saveAssignment(
  assignmentType: "arrival" | "departure" | "activity",
  assignmentKey: string,
  activityDate: string,
  van: string,
  employees: string,
  vehicles?: string,
) {
  const database = await getDatabase();
  const existing = await getAssignmentByKey(assignmentType, assignmentKey, activityDate);
  const now = new Date().toISOString();
  if (existing) {
    database.run(
      "UPDATE assignments SET van = ?, employees = ?, vehicles = ?, updated_at = ? WHERE id = ?",
      [van, employees, vehicles ?? existing.vehicles ?? "[]", now, existing.id],
    );
  } else {
    database.run(
      `INSERT INTO assignments (id, assignment_type, assignment_key, activity_date, van, employees, vehicles, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [`assignment-${Date.now()}`, assignmentType, assignmentKey, activityDate, van, employees, vehicles ?? "[]", now, now],
    );
  }
  saveDatabase();
  return getAssignmentByKey(assignmentType, assignmentKey, activityDate);
}

export async function deleteAssignment(id: string) {
  const database = await getDatabase();
  const existing = queryOne(database, "SELECT id FROM assignments WHERE id = ?", [id]);
  if (!existing) return false;
  database.run("DELETE FROM assignments WHERE id = ?", [id]);
  saveDatabase();
  return true;
}

export async function getInvoices() {
  const database = await getDatabase();
  return queryRows<{ document_json: string; created_at: string; updated_at: string; document_type: string; quotation_number: string; quotation_name: string }>(database, "SELECT document_json, created_at, updated_at, document_type, quotation_number, quotation_name FROM invoices ORDER BY updated_at DESC")
    .map(({ document_json, created_at, updated_at, document_type, quotation_number, quotation_name }) => {
      const document = JSON.parse(document_json);
      const { independentRefunds, ...withoutLegacyRefunds } = document;
      return {
        ...withoutLegacyRefunds,
        payments: normalizeInvoicePayments(document.payments, independentRefunds),
        documentType: document_type,
        quotationNumber: quotation_number,
        quotationName: quotation_name || "",
        createdAt: created_at,
        updatedAt: updated_at,
      };
    });
}

export async function getQuotationPresets(search = "", page = 1, pageSize = 20) {
  const database = await getDatabase();
  const normalizedSearch = search.trim().toLowerCase();
  const where = normalizedSearch ? "WHERE lower(name) LIKE ? OR lower(document_json) LIKE ?" : "";
  const searchPattern = `%${normalizedSearch}%`;
  const values = normalizedSearch ? [searchPattern, searchPattern] : [];
  const total = queryOne<{ count: number }>(database, `SELECT COUNT(*) AS count FROM quotation_presets ${where}`, values)?.count || 0;
  const offset = (page - 1) * pageSize;
  const presets = queryRows<{ id: string; name: string; document_json: string; created_at: string; updated_at: string }>(
    database,
    `SELECT id, name, document_json, created_at, updated_at FROM quotation_presets ${where} ORDER BY name COLLATE NOCASE LIMIT ? OFFSET ?`,
    [...values, pageSize, offset],
  ).map(({ id, name, document_json, created_at, updated_at }) => ({ id, name, document: JSON.parse(document_json), createdAt: created_at, updatedAt: updated_at }));
  return { presets, total, page, pageSize };
}

export async function saveQuotationPreset(preset: { id: string; name: string; document: Record<string, unknown> }) {
  const database = await getDatabase();
  const name = preset.name.trim();
  const conflict = queryOne(database, "SELECT id FROM quotation_presets WHERE lower(trim(name)) = lower(?) AND id <> ? LIMIT 1", [name, preset.id]);
  if (conflict) throw new Error("A quotation preset with this name already exists.");
  const existing = queryOne<{ created_at: string }>(database, "SELECT created_at FROM quotation_presets WHERE id = ?", [preset.id]);
  const now = new Date().toISOString();
  database.run(
    `INSERT INTO quotation_presets (id, name, document_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET name = excluded.name, document_json = excluded.document_json, updated_at = excluded.updated_at`,
    [preset.id, name, JSON.stringify(preset.document), existing?.created_at || now, now],
  );
  saveDatabase();
  return { id: preset.id, name, document: preset.document, createdAt: existing?.created_at || now, updatedAt: now };
}

export async function deleteQuotationPreset(id: string) {
  const database = await getDatabase();
  const existing = queryOne<{ id: string }>(database, "SELECT id FROM quotation_presets WHERE id = ?", [id]);
  if (!existing) return false;
  database.run("DELETE FROM quotation_presets WHERE id = ?", [id]);
  saveDatabase();
  return true;
}

function invoiceSubtotal(invoice: Record<string, any>) {
  return (Array.isArray(invoice.items) ? invoice.items : []).reduce((sum: number, item: Record<string, unknown>) => {
    if (item.kind === "included-activity") return sum;
    const amount = Math.max(0, Number(item.quantity) || 0) * (Number(item.unitPrice) || 0);
    if (item.adjustmentType === "discount") return sum - Math.abs(amount);
    if (item.adjustmentType === "tip") return sum + Math.abs(amount);
    return sum + amount - (Number(item.discount) || 0);
  }, 0);
}

function invoiceTax(invoice: Record<string, any>) {
  const taxableSubtotal = (Array.isArray(invoice.items) ? invoice.items : []).reduce((sum: number, item: Record<string, unknown>) => {
    if (item.kind === "included-activity" || item.adjustmentType) return sum;
    return sum + Math.max(0, Number(item.quantity) || 0) * (Number(item.unitPrice) || 0) - (Number(item.discount) || 0);
  }, 0);
  return Math.round(Math.max(0, taxableSubtotal) * 0.05 * 100) / 100;
}

function invoiceBalanceDue(invoice: Record<string, any>) {
  const totalAfterTax = calculateInvoiceTotalAfterTax(invoiceSubtotal(invoice), invoiceTax(invoice), invoice.tips);
  return calculateInvoiceBalanceDue(totalAfterTax, invoice.paymentCredit, normalizeInvoicePayments(invoice.payments, invoice.independentRefunds));
}

function syncTourActivitiesFromInvoice(database: SqlJsDatabase, tourId: string, invoice: Record<string, unknown>, updatedAt: string) {
  const activityColumns: Record<string, string> = {
    "city tour": "city_tour",
    "ice fishing": "fishing",
    "dog sledging": "dog_sledging",
    "dog sledding": "dog_sledging",
    "snowmobile": "snowmobile_atv",
    "cameron fall hiking": "hiking",
    "ice lake tour": "aurora_village",
    "aurora viewing": "nlt",
    "aurora village": "aurora_village_activity",
    "winter gears": "gears",
  };
  const items = Array.isArray(invoice.items) ? invoice.items as Array<Record<string, unknown>> : [];
  const includedActivities = String(invoice.description || "").match(/Included activities:\s*([^\n]*)/i)?.[1]?.split(",") || [];
  const selectedColumns = [...items.map((item) => String(item.description || "")), ...includedActivities]
    .map((name) => activityColumns[name.trim().toLowerCase()])
    .filter((column): column is string => Boolean(column));
  const columns = [...new Set(selectedColumns)];
  if (columns.length === 0) return;
  database.run(
    `UPDATE tours SET ${columns.map((column) => `${column} = ?`).join(", ")}, updated_at = ? WHERE id = ?`,
    [...columns.map(() => "Yes"), updatedAt, tourId],
  );
}

function syncTourPaymentFromInvoices(database: SqlJsDatabase, tourId: string, updatedAt: string) {
  const documents = queryRows<{ document_json: string }>(database,
    "SELECT document_json FROM invoices WHERE tour_id = ? AND document_type = 'invoice'",
    [tourId],
  );
  const balanceDue = documents.reduce((total, row) => total + invoiceBalanceDue(JSON.parse(row.document_json)), 0).toFixed(2);
  const tour = queryOne<{ payment: string }>(database, "SELECT payment FROM tours WHERE id = ?", [tourId]);
  if (tour && tour.payment !== balanceDue) {
    database.run("UPDATE tours SET payment = ?, updated_at = ? WHERE id = ?", [balanceDue, updatedAt, tourId]);
  }
}

function syncTourMealVoucherFromInvoices(database: SqlJsDatabase, tourId: string, updatedAt: string) {
  const documents = queryRows<{ document_json: string }>(database,
    "SELECT document_json FROM invoices WHERE tour_id = ? AND document_type = 'invoice'",
    [tourId],
  );
  const purchases = emptyMealVoucherPurchases();
  for (const row of documents) {
    const invoicePurchases = getMealVoucherPurchases(JSON.parse(row.document_json).items);
    purchases.B += invoicePurchases.B;
    purchases.Y += invoicePurchases.Y;
    purchases.MP += invoicePurchases.MP;
  }
  const tour = queryOne<{ dnr: string }>(database, "SELECT dnr FROM tours WHERE id = ?", [tourId]);
  const dnr = mealVoucherDnr(String(tour?.dnr || ""), purchases);
  const mealVoucher = mealVoucherCardCount(purchases) > 0 ? "Yes" : "";
  database.run("UPDATE tours SET dnr = ?, meal_voucher = ?, updated_at = ? WHERE id = ?", [dnr, mealVoucher, updatedAt, tourId]);
}

function tourRegistrationFromInvoice(invoice: Record<string, unknown>) {
  const details = invoice.tourDetails && typeof invoice.tourDetails === "object"
    ? invoice.tourDetails as Record<string, any>
    : {};
  const customerName = String(invoice.customerName || "").trim();
  const nameParts = customerName.split(/\s+/);
  const customerLastName = String(invoice.customerLastName || "").trim();
  const customerFirstName = String(invoice.customerFirstName || "").trim();
  const hasSplitCustomerName = Boolean(customerLastName || customerFirstName);
  const items = Array.isArray(invoice.items) ? invoice.items as Array<Record<string, unknown>> : [];
  const arrivalDate = String(details.arrivalDate || invoice.periodStart || "");
  const departureDate = String(details.departureDate || invoice.periodEnd || "");
  const packageAccommodation = String(invoice.winterPackageAccommodation || "");
  const packageHotelSelected = packageAccommodation && packageAccommodation !== "No Accommodation";
  const hotelStays = packageHotelSelected ? [] : Array.isArray(details.hotelStays)
    ? details.hotelStays.filter((stay: any) => stay && typeof stay.date === "string" && typeof stay.hotel === "string")
    : [];
  let accommodation = packageHotelSelected ? packageAccommodation : String(details.accommodation || "");
  if (!hotelStays.length && accommodation && arrivalDate && departureDate && departureDate > arrivalDate) {
    const current = new Date(`${arrivalDate}T00:00:00Z`);
    const last = new Date(`${departureDate}T00:00:00Z`);
    while (current < last) {
      hotelStays.push({ date: current.toISOString().slice(0, 10), hotel: accommodation });
      current.setUTCDate(current.getUTCDate() + 1);
    }
  }
  accommodation ||= String(hotelStays.find((stay: any) => stay.hotel.trim())?.hotel || "");
  const members = Array.isArray(details.members)
    ? details.members.filter((member: unknown): member is string => typeof member === "string" && Boolean(member.trim())).slice(0, Math.max(0, Math.floor(Number(invoice.guestCount) || 1) - 1))
    : [];
  const text = (key: string) => String(details[key] || "").trim();
  return {
    name: customerName,
    email: String(invoice.customerEmail || "").trim(),
    pax: Math.max(1, Math.floor(Number(invoice.guestCount) || Number(items[0]?.quantity) || 1)),
    group_id: text("groupId"),
    dnr: text("dnr"),
    agent: text("agent"),
    arrival: [arrivalDate, text("arrivalTime"), text("arrivalFlight")].filter(Boolean).join(" | "),
    departure: [departureDate, text("departureTime"), text("departureFlight")].filter(Boolean).join(" | "),
    accommodation,
    hotel_stays: JSON.stringify(hotelStays),
    language: text("language"),
    gears: invoiceGearNotes(items) || text("gears"),
    snowshoe: text("snowshoe"),
    meal_voucher: mealVoucherCardCount(getMealVoucherPurchases(items)) > 0 ? "Yes" : "",
    remarks: [...new Set([text("remarks"), String(invoice.remarks || "").trim()].filter(Boolean))].join("\n\n"),
    start_date: String(invoice.periodStart || ""),
    leader: customerName,
    leader_first_name: hasSplitCustomerName ? customerFirstName : nameParts[0] || "",
    leader_last_name: hasSplitCustomerName ? customerLastName : nameParts.slice(1).join(" "),
    members: members.length ? JSON.stringify(members) : "",
    booked_activities: JSON.stringify(getBookedTourActivities(invoice)),
  };
}

function createTourFromInvoice(
  database: SqlJsDatabase,
  invoice: Record<string, unknown>,
  tourId: string,
  invoiceNumber: string,
  createdAt: string,
) {
  const tour = {
    id: tourId,
    invoice: invoiceNumber,
    ...tourRegistrationFromInvoice(invoice),
    td: "",
    nlt: "",
    city_tour: "",
    hiking: "",
    fishing: "",
    dog_sledging: "",
    snowmobile_atv: "",
    aurora_village: "",
    aurora_village_activity: "",
    payment: invoiceBalanceDue(invoice).toFixed(2),
    reservation_number: generateReservationNumber(database),
    is_cancelled: false,
    created_at: createdAt,
  };
  const columns = ["id", ...tourColumns, "created_at"];
  database.run(
    `INSERT INTO tours (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`,
    columns.map((column) => serializeValue(tour[column as keyof typeof tour])),
  );
}

function persistInvoicePaymentReceipts(database: SqlJsDatabase, invoiceId: string, invoice: Record<string, unknown>) {
  const retainedReceiptIds = new Set<string>();
  const pendingFiles: Array<{ receipt: InvoicePaymentReceipt; transactionId: string; mimeType: string; base64: string; bytes: Buffer }> = [];
  const persistReceipts = (rawReceipts: unknown, transactionId: string): InvoicePaymentReceipt[] => Array.isArray(rawReceipts) ? rawReceipts.flatMap((value) => {
    if (!value || typeof value !== "object") return [];
    const receipt = value as Record<string, unknown>;
    const receiptId = String(receipt.id || "");
    if (!receiptId) return [];
    const name = path.basename(String(receipt.name || "Receipt").split("\\").join("/")).replace(/[\r\n]/g, "").slice(0, 180) || "Receipt";
    const record: InvoicePaymentReceipt = { id: receiptId, name, type: String(receipt.type || ""), size: Math.max(0, Number(receipt.size) || 0) };
    if (typeof receipt.dataUrl === "string") {
      const comma = receipt.dataUrl.indexOf(",");
      const header = comma < 0 ? "" : receipt.dataUrl.slice(0, comma);
      const base64 = comma < 0 ? "" : receipt.dataUrl.slice(comma + 1);
      const mimeType = header.startsWith("data:") ? header.slice(5, header.indexOf(";")) : "";
      if (header !== `data:${mimeType};base64` || !["image/jpeg", "image/png", "application/pdf"].includes(mimeType) || !base64) throw new Error("Receipt must be a JPG, PNG, or PDF file.");
      const bytes = Buffer.from(base64, "base64");
      if (bytes.length > 5 * 1024 * 1024 || bytes.toString("base64") !== base64) throw new Error("Payment receipts must be valid base64 files no larger than 5 MB.");
      const validFile = mimeType === "application/pdf"
        ? bytes.subarray(0, 5).toString() === "%PDF-"
        : mimeType === "image/png"
          ? bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
          : bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255]));
      if (!validFile) throw new Error("Receipt file does not match its file type.");
      record.type = mimeType;
      record.size = bytes.length;
      pendingFiles.push({ receipt: record, transactionId, mimeType, base64, bytes });
    } else {
      const stored = queryOne<{ name: string; mime_type: string; size: number }>(database,
        "SELECT name, mime_type, size FROM invoice_payment_receipts WHERE invoice_id = ? AND payment_id = ? AND id = ?",
        [invoiceId, transactionId, receiptId],
      );
      if (!stored) throw new Error("Receipt was not found for this invoice.");
      record.name = stored.name;
      record.type = stored.mime_type;
      record.size = stored.size;
    }
    retainedReceiptIds.add(receiptId);
    return [record];
  }) : [];
  const payments: InvoicePayment[] = normalizeInvoicePayments(invoice.payments, invoice.independentRefunds).map((payment) => {
    if (!payment.id) throw new Error("Each payment or refund needs an ID.");
    if (!Number.isFinite(payment.amount) || payment.amount === 0 || !Number.isFinite(Date.parse(payment.date))) throw new Error("Each payment or refund needs a non-zero amount and valid date.");
    if (!PAYMENT_METHODS.includes(payment.method)) throw new Error("Choose a valid payment method.");
    if (payment.method === "Other" && !payment.otherMethod.trim()) throw new Error("Specify the other payment method.");
    return {
      ...payment,
      otherMethod: payment.otherMethod.trim().slice(0, 120),
      remarks: String(payment.remarks || "").trim().slice(0, 1000),
      receipts: persistReceipts(payment.receipts, payment.id),
    };
  });
  const totalSize = payments.reduce((sum, payment) => sum + payment.receipts.reduce((receiptSum, receipt) => receiptSum + receipt.size, 0), 0);
  if (totalSize > 12 * 1024 * 1024) throw new Error("Payment and refund receipts exceed the 12 MB per-invoice limit.");
  for (const { receipt, transactionId, mimeType, base64, bytes } of pendingFiles) {
    database.run(
      `INSERT INTO invoice_payment_receipts (id, invoice_id, payment_id, name, mime_type, size, data_base64)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET name = excluded.name, mime_type = excluded.mime_type, size = excluded.size, data_base64 = excluded.data_base64
       WHERE invoice_payment_receipts.invoice_id = excluded.invoice_id AND invoice_payment_receipts.payment_id = excluded.payment_id`,
      [receipt.id, invoiceId, transactionId, receipt.name, mimeType, bytes.length, base64],
    );
  }
  if (retainedReceiptIds.size) {
    const placeholders = [...retainedReceiptIds].map(() => "?").join(", ");
    database.run(`DELETE FROM invoice_payment_receipts WHERE invoice_id = ? AND id NOT IN (${placeholders})`, [invoiceId, ...retainedReceiptIds]);
  } else {
    database.run("DELETE FROM invoice_payment_receipts WHERE invoice_id = ?", [invoiceId]);
  }
  return { payments };
}

export async function getInvoicePaymentReceipt(invoiceId: string, receiptId: string) {
  const database = await getDatabase();
  return queryOne<{ name: string; mime_type: string; size: number; data_base64: string }>(database,
    "SELECT name, mime_type, size, data_base64 FROM invoice_payment_receipts WHERE invoice_id = ? AND id = ?",
    [invoiceId, receiptId],
  );
}

export async function saveInvoice(invoice: Record<string, unknown>, persist = true) {
  const database = await getDatabase();
  const now = new Date().toISOString();
  const documentType = invoice.documentType === "quotation" ? "quotation" : "invoice";
  const existing = queryOne<{ tour_id: string; created_at: string; document_type: string; document_json: string; invoice_number: string }>(database, "SELECT tour_id, created_at, document_type, document_json, invoice_number FROM invoices WHERE id = ?", [invoice.id]);
  if (existing && existing.document_type !== documentType) throw new Error("A saved document cannot change type.");
  if (existing?.document_type === "quotation" && JSON.parse(existing.document_json).convertedToInvoiceId) throw new Error("A converted quotation cannot be changed.");
  let tourId = (typeof invoice.tourId === "string" && invoice.tourId) || existing?.tour_id || "";
  const createTour = documentType === "invoice" && !tourId;
  if (createTour) tourId = `invoice-tour-${crypto.randomUUID()}`;
  const incomingTourDetails = invoice.tourDetails && typeof invoice.tourDetails === "object"
    ? invoice.tourDetails as Record<string, unknown>
    : {};
  const requestedGroupTourIds = Array.isArray(incomingTourDetails.groupTourIds)
    ? [...new Set(incomingTourDetails.groupTourIds.filter((id): id is string => typeof id === "string" && id !== tourId))]
    : [];
  const selectedGroupTours = requestedGroupTourIds.length
    ? queryRows<{ id: string; group_id: string }>(database, `SELECT id, group_id FROM tours WHERE id IN (${requestedGroupTourIds.map(() => "?").join(",")})`, requestedGroupTourIds)
    : [];
  if (selectedGroupTours.length !== requestedGroupTourIds.length) throw new Error("One or more selected Group Tour bookings no longer exist.");
  const selectedGroupIds = [...new Set(selectedGroupTours.map((tour) => normalizeGroupId(tour.group_id || "")).filter(Boolean))];
  const sameExistingGroup = selectedGroupTours.length > 0 && selectedGroupIds.length === 1 && selectedGroupTours.every((tour) => normalizeGroupId(tour.group_id || "") === selectedGroupIds[0]);
  const requestedGroupId = String(incomingTourDetails.groupId || "").trim();
  const existingGroupIds = queryRows<{ group_id: string }>(database, "SELECT group_id FROM tours").map((row) => row.group_id || "");
  const requestedGroupIdIsUsed = existingGroupIds.some((id) => normalizeGroupId(id) === normalizeGroupId(requestedGroupId));
  const newGroupId = requestedGroupId && !requestedGroupIdIsUsed ? requestedGroupId : generateGroupId(existingGroupIds);
  const groupId = selectedGroupTours.length === 0
    ? ""
    : sameExistingGroup
      ? selectedGroupTours.find((tour) => tour.group_id.trim())?.group_id.trim() || newGroupId
      : newGroupId;
  const groupTourIds = requestedGroupTourIds;
  const invoiceNumber = documentType === "invoice"
    ? ensureUniqueInvoiceNumber(database, existing?.invoice_number || generateNextInvoiceNumber(database), tourId, String(invoice.id))
    : "";
  const quotationName = documentType === "quotation"
    ? String(invoice.customerName ?? "").trim()
    : "";
  const quotationNumber = documentType === "quotation"
    ? ensureUniqueQuotationNumber(database, invoice.quotationNumber, String(invoice.id))
    : "";
  const convertedFromQuotationId = documentType === "invoice" && typeof invoice.convertedFromQuotationId === "string"
    ? invoice.convertedFromQuotationId
    : "";
  let sourceQuotation: { id: string; document_json: string } | null = null;
  if (convertedFromQuotationId) {
    sourceQuotation = queryOne(database,
      "SELECT id, document_json FROM invoices WHERE id = ? AND document_type = 'quotation'",
      [convertedFromQuotationId],
    );
    if (!sourceQuotation) throw new Error("The source quotation no longer exists.");
    const quotation = JSON.parse(sourceQuotation.document_json);
    if (quotation.status !== "accepted") throw new Error("Only accepted quotations can be converted to invoices.");
    if (quotation.convertedToInvoiceId && quotation.convertedToInvoiceId !== invoice.id) throw new Error("This quotation has already been converted.");
  }

  const savedPaymentDetails = documentType === "invoice"
    ? persistInvoicePaymentReceipts(database, String(invoice.id), invoice)
    : { payments: [] };
  const savedInvoice = {
    ...invoice,
    tourDetails: { ...incomingTourDetails, groupId, groupTourIds },
    ...savedPaymentDetails,
    gst: invoiceTax(invoice),
    tips: Math.max(0, Number(invoice.tips) || 0),
    tourId,
    documentType,
    invoiceNumber,
    quotationNumber,
    quotationName,
    createdAt: existing?.created_at || now,
    updatedAt: now,
  };

  database.run(
    `INSERT INTO invoices (id, tour_id, invoice_number, customer_name, document_json, created_at, updated_at, document_type, quotation_number, quotation_name)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       tour_id = excluded.tour_id,
       invoice_number = excluded.invoice_number,
       customer_name = excluded.customer_name,
       document_json = excluded.document_json,
       updated_at = excluded.updated_at,
       document_type = excluded.document_type,
       quotation_number = excluded.quotation_number,
       quotation_name = excluded.quotation_name`,
    [invoice.id, tourId, invoiceNumber, invoice.customerName || "", JSON.stringify(savedInvoice), existing?.created_at || now, now, documentType, quotationNumber, quotationName],
  );

  if (createTour) createTourFromInvoice(database, savedInvoice, tourId, invoiceNumber, now);
  const previousTourGroupId = documentType === "invoice" && tourId
    ? queryOne<{ group_id: string }>(database, "SELECT group_id FROM tours WHERE id = ?", [tourId])?.group_id || ""
    : "";
  if (documentType === "invoice") {
    if (tourId && queryOne(database, "SELECT id FROM tours WHERE id = ?", [tourId])) {
      database.run("UPDATE tours SET group_id = ?, updated_at = ? WHERE id = ?", [groupId, now, tourId]);
    }
    for (const selectedTourId of groupTourIds) {
      database.run("UPDATE tours SET group_id = ?, updated_at = ? WHERE id = ?", [groupId, now, selectedTourId]);
    }
  }
  if (previousTourGroupId && normalizeGroupId(previousTourGroupId) !== normalizeGroupId(groupId)) {
    const remainingGroupTours = queryRows<{ id: string; group_id: string }>(database, "SELECT id, group_id FROM tours")
      .filter((tour) => normalizeGroupId(tour.group_id || "") === normalizeGroupId(previousTourGroupId));
    if (remainingGroupTours.length === 1) database.run("UPDATE tours SET group_id = '', updated_at = ? WHERE id = ?", [now, remainingGroupTours[0].id]);
  }

  if (existing?.document_type === "invoice" && existing.tour_id && existing.tour_id !== tourId) {
    const otherInvoice = queryOne<{ invoice_number: string }>(
      database,
      "SELECT invoice_number FROM invoices WHERE tour_id = ? AND document_type = 'invoice' AND id <> ? ORDER BY updated_at DESC LIMIT 1",
      [existing.tour_id, invoice.id],
    );
    database.run("UPDATE tours SET invoice = ?, updated_at = ? WHERE id = ?", [otherInvoice?.invoice_number || "", now, existing.tour_id]);
    syncTourPaymentFromInvoices(database, existing.tour_id, now);
  }
  if (documentType === "invoice" && tourId) {
    const registration = tourRegistrationFromInvoice(savedInvoice);
    database.run(
      `UPDATE tours SET invoice = ?, name = ?, email = ?, pax = ?, group_id = ?, dnr = ?, agent = ?, arrival = ?, departure = ?,
       accommodation = ?, hotel_stays = ?, language = ?, gears = ?, snowshoe = ?, remarks = ?, start_date = ?, leader = ?,
       leader_first_name = ?, leader_last_name = ?, members = ?, booked_activities = ?, updated_at = ? WHERE id = ?`,
      [invoiceNumber, registration.name, registration.email, registration.pax, registration.group_id, registration.dnr, registration.agent,
        registration.arrival, registration.departure, registration.accommodation, registration.hotel_stays, registration.language,
        registration.gears, registration.snowshoe, registration.remarks, registration.start_date, registration.leader,
        registration.leader_first_name, registration.leader_last_name, registration.members, registration.booked_activities, now, tourId],
    );
    syncTourActivitiesFromInvoice(database, tourId, savedInvoice, now);
    syncTourMealVoucherFromInvoices(database, tourId, now);
    syncTourPaymentFromInvoices(database, tourId, now);
  }
  if (sourceQuotation) {
    const quotation = JSON.parse(sourceQuotation.document_json);
    quotation.convertedToInvoiceId = invoice.id;
    quotation.updatedAt = now;
    database.run("UPDATE invoices SET document_json = ?, updated_at = ? WHERE id = ?", [JSON.stringify(quotation), now, sourceQuotation.id]);
  }

  if (persist) saveDatabase();
  return savedInvoice;
}

export async function createWalkInInvoice(tourData: Record<string, unknown>, invoiceData: Record<string, unknown>) {
  const database = await getDatabase();
  const tourId = `walkin-${crypto.randomUUID()}`;
  const invoiceId = crypto.randomUUID();
  const customerName = String(invoiceData.customerName || "").trim();
  const tourDataWithIdentity = {
    ...tourData,
    id: tourId,
    invoice: "",
    name: customerName,
    leader: customerName,
    leader_first_name: String(invoiceData.customerFirstName || "").trim(),
    leader_last_name: String(invoiceData.customerLastName || "").trim(),
    email: String(invoiceData.customerEmail || "").trim(),
    pax: Math.max(1, Math.floor(Number(invoiceData.guestCount) || 1)),
  };
  database.run("BEGIN TRANSACTION");
  let savedInvoice: Awaited<ReturnType<typeof saveInvoice>>;
  try {
    await createTour(tourDataWithIdentity, false);
    savedInvoice = await saveInvoice({
      ...invoiceData,
      id: invoiceId,
      documentType: "invoice",
      invoiceNumber: "",
      tourId,
      customerName,
      customerEmail: tourDataWithIdentity.email,
      guestCount: tourDataWithIdentity.pax,
    }, false);
    database.run("COMMIT");
  } catch (error) {
    database.run("ROLLBACK");
    throw error;
  }
  saveDatabase();
  return { tour: await getTourById(tourId), invoice: savedInvoice };
}

export async function updateWalkInInvoice(invoiceId: string, tourData: Record<string, unknown>, invoiceData: Record<string, unknown>) {
  const database = await getDatabase();
  const existing = queryOne<{ tour_id: string; invoice_number: string; document_json: string }>(
    database,
    "SELECT tour_id, invoice_number, document_json FROM invoices WHERE id = ? AND document_type = 'invoice'",
    [invoiceId],
  );
  if (!existing?.tour_id) throw new Error("Walk-in invoice not found");
  const tourId = existing.tour_id;
  if (!(await getTourById(tourId))) throw new Error("Walk-in tour not found");
  const existingDocument = JSON.parse(existing.document_json);
  if (!existingDocument.walkInCreatedBy) throw new Error("Invoice was not created from a walk-in booking");

  database.run("BEGIN TRANSACTION");
  let savedInvoice: Awaited<ReturnType<typeof saveInvoice>>;
  try {
    await updateTour(tourId, tourData, false);
    savedInvoice = await saveInvoice({
      ...invoiceData,
      id: invoiceId,
      documentType: "invoice",
      invoiceNumber: existing.invoice_number,
      tourId,
      walkInCreatedBy: existingDocument.walkInCreatedBy,
    }, false);
    database.run("COMMIT");
  } catch (error) {
    database.run("ROLLBACK");
    throw error;
  }
  saveDatabase();
  return { tour: await getTourById(tourId), invoice: savedInvoice };
}

export async function updateQuotationStatus(id: string, status: "sent" | "accepted") {
  const database = await getDatabase();
  const existing = queryOne<{ document_json: string }>(database, "SELECT document_json FROM invoices WHERE id = ? AND document_type = 'quotation'", [id]);
  if (!existing) return null;
  const quotation = JSON.parse(existing.document_json);
  if (quotation.convertedToInvoiceId) throw new Error("This quotation has already been converted.");
  if (quotation.status === "accepted") return quotation;
  quotation.status = status;
  quotation.updatedAt = new Date().toISOString();
  database.run("UPDATE invoices SET document_json = ?, updated_at = ? WHERE id = ?", [JSON.stringify(quotation), quotation.updatedAt, id]);
  saveDatabase();
  return quotation;
}

export async function deleteInvoice(id: string) {
  const database = await getDatabase();
  const existing = queryOne<{ tour_id: string; document_type: string; document_json: string }>(database, "SELECT tour_id, document_type, document_json FROM invoices WHERE id = ?", [id]);
  if (!existing) return null;
  const document = JSON.parse(existing.document_json);
  const now = new Date().toISOString();
  const deletedQuotationIds = new Set<string>();
  const detachedInvoiceIds: string[] = [];

  database.run("BEGIN TRANSACTION");
  try {
    if (existing.document_type === "quotation" && typeof document.convertedToInvoiceId === "string") {
      const invoiceRow = queryOne<{ id: string; document_json: string }>(database, "SELECT id, document_json FROM invoices WHERE id = ? AND document_type = 'invoice'", [document.convertedToInvoiceId]);
      if (invoiceRow) {
        const invoiceDocument = JSON.parse(invoiceRow.document_json);
        if (invoiceDocument.convertedFromQuotationId === id) {
          delete invoiceDocument.convertedFromQuotationId;
          invoiceDocument.updatedAt = now;
          database.run("UPDATE invoices SET document_json = ?, updated_at = ? WHERE id = ?", [JSON.stringify(invoiceDocument), now, invoiceRow.id]);
        }
      }
    }

    if (existing.document_type === "invoice") {
      const linkedQuotations = existing.tour_id
        ? queryRows<{ id: string; document_json: string }>(database, "SELECT id, document_json FROM invoices WHERE tour_id = ? AND document_type = 'quotation'", [existing.tour_id])
        : [];
      if (typeof document.convertedFromQuotationId === "string" && !linkedQuotations.some((quotation) => quotation.id === document.convertedFromQuotationId)) {
        const sourceQuotation = queryOne<{ id: string; document_json: string }>(database, "SELECT id, document_json FROM invoices WHERE id = ? AND document_type = 'quotation'", [document.convertedFromQuotationId]);
        if (sourceQuotation) linkedQuotations.push(sourceQuotation);
      }
      for (const quotationRow of linkedQuotations) {
        const quotation = JSON.parse(quotationRow.document_json);
        if (typeof quotation.convertedToInvoiceId === "string" && quotation.convertedToInvoiceId !== id) {
          const convertedInvoice = queryOne<{ id: string; document_json: string }>(database, "SELECT id, document_json FROM invoices WHERE id = ? AND document_type = 'invoice'", [quotation.convertedToInvoiceId]);
          if (convertedInvoice) {
            const invoiceDocument = JSON.parse(convertedInvoice.document_json);
            if (invoiceDocument.convertedFromQuotationId === quotationRow.id) {
              delete invoiceDocument.convertedFromQuotationId;
              invoiceDocument.updatedAt = now;
              database.run("UPDATE invoices SET document_json = ?, updated_at = ? WHERE id = ?", [JSON.stringify(invoiceDocument), now, convertedInvoice.id]);
            }
          }
        }
        database.run("DELETE FROM invoices WHERE id = ?", [quotationRow.id]);
        database.run("DELETE FROM invoice_payment_receipts WHERE invoice_id = ?", [quotationRow.id]);
        deletedQuotationIds.add(quotationRow.id);
      }

      if (existing.tour_id) {
        const remainingInvoices = queryRows<{ id: string; document_json: string }>(database, "SELECT id, document_json FROM invoices WHERE tour_id = ? AND document_type = 'invoice'", [existing.tour_id]);
        for (const invoiceRow of remainingInvoices) {
          const invoiceDocument = JSON.parse(invoiceRow.document_json);
          invoiceDocument.tourId = "";
          invoiceDocument.updatedAt = now;
          database.run("UPDATE invoices SET tour_id = '', document_json = ?, updated_at = ? WHERE id = ?", [JSON.stringify(invoiceDocument), now, invoiceRow.id]);
          detachedInvoiceIds.push(invoiceRow.id);
        }
      }
    }

    database.run("DELETE FROM invoices WHERE id = ?", [id]);
    database.run("DELETE FROM invoice_payment_receipts WHERE invoice_id = ?", [id]);
    if (existing.document_type === "invoice" && existing.tour_id) {
      database.run("DELETE FROM tours WHERE id = ?", [existing.tour_id]);
    }
    database.run("COMMIT");
  } catch (error) {
    database.run("ROLLBACK");
    throw error;
  }

  saveDatabase();
  return {
    deletedTourId: existing.document_type === "invoice" ? existing.tour_id : "",
    deletedQuotationIds: Array.from(deletedQuotationIds),
    detachedInvoiceIds,
  };
}
