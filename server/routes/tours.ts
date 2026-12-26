import { RequestHandler } from "express";
import {
  createTour as createTourInSqlite,
  deleteTour as deleteTourInSqlite,
  getTourById as getTourByIdInSqlite,
  getMealVoucherPurchasesByTourId,
  saveSchedule as saveScheduleInSqlite,
  saveFlightGroups as saveFlightGroupsInSqlite,
  searchTours,
  updateTour as updateTourInSqlite,
} from "../db";
import { sendNotificationEmail, EmailNotification } from "../email";
import { getSessionFromRequest } from "./auth";
import { normalizeGroupId } from "../../shared/api";

async function getToursFromDb(dateFrom?: string, dateTo?: string, invoice?: string, name?: string) {
  return searchTours(dateFrom, dateTo, invoice, name);
}

async function getToursInActivityGroup(tour: any) {
  const groupId = normalizeGroupId(String(tour.group_id || ""));
  if (!groupId) return [tour];
  const tours = await getToursFromDb();
  return tours.filter((candidate: any) => normalizeGroupId(String(candidate.group_id || "")) === groupId);
}

export const getTours: RequestHandler = async (req, res) => {
  try {
    console.log("[getTours] Request received with query:", req.query);
    const dateFrom = (req.query.dateFrom as string) || "";
    const dateTo = (req.query.dateTo as string) || "";
    const invoice = (req.query.invoice as string) || "";
    const name = (req.query.name as string) || "";

    const tours = await getToursFromDb(
      dateFrom || undefined,
      dateTo || undefined,
      invoice || undefined,
      name || undefined
    );

    const mealVoucherPurchasesByTourId = await getMealVoucherPurchasesByTourId();
    const toursWithMealVoucherPurchases = tours.map((tour) => ({
      ...tour,
      meal_voucher_purchases: mealVoucherPurchasesByTourId[tour.id],
    }));

    console.log(`[getTours] Returning ${toursWithMealVoucherPurchases.length} tours`);
    res.json(toursWithMealVoucherPurchases);
  } catch (error) {
    console.error("Error fetching tours:", error);
    res.status(500).json({ error: "Failed to fetch tours" });
  }
};

export const createTour: RequestHandler = async (req, res) => {
  try {
    const currentUser = getSessionFromRequest(req);
    const { customRecipients, invoice, ...tour } = req.body;
    if (invoice !== undefined && (typeof invoice !== "string" || invoice.trim())) {
      res.status(400).json({ error: "Assign invoices from the Invoices page." });
      return;
    }

    const newTour = await createTourInSqlite({
      ...tour,
      start_date: tour.start_date,
    });

    // Send notification email if user is authenticated
    let emailResult = null;
    if (currentUser) {
      const changes: any = {};
      Object.entries(tour).forEach(([key, value]) => {
        if (key !== "customRecipients") {
          changes[key] = { new: value };
        }
      });

      const notification: EmailNotification = {
        action: "create",
        type: "tour",
        changes,
        changedBy: {
          id: currentUser.userId,
          name: currentUser.name,
          email: currentUser.email,
        },
        recordId: newTour.id,
        recordName: tour.name || newTour.invoice,
        timestamp: new Date().toISOString(),
      };
      emailResult = await sendNotificationEmail(notification, customRecipients);
    }

    res.status(201).json({ ...newTour, emailSent: emailResult });
  } catch (error) {
    console.error("Error creating tour:", error);
    const duplicateInvoice = error instanceof Error && error.message === "Invoice number already exists. Enter a unique invoice number.";
    const conflict = duplicateInvoice;
    res.status(conflict ? 409 : 500).json({ error: conflict ? error.message : "Failed to create tour" });
  }
};

export const updateTour: RequestHandler = async (req, res) => {
  try {
    const currentUser = getSessionFromRequest(req);
    const { id } = req.params;
    const { customRecipients, invoice, ...updates } = req.body;

    const oldTour = await getTourByIdInSqlite(id);

    if (!oldTour) {
      res.status(404).json({ error: "Tour not found" });
      return;
    }
    if (invoice !== undefined && (typeof invoice !== "string" || invoice.trim() !== String(oldTour.invoice || "").trim())) {
      res.status(400).json({ error: "Assign or change invoices from the Invoices page." });
      return;
    }

    const updated = await updateTourInSqlite(id, updates);

    if (!updated) {
      res.status(404).json({ error: "Tour not found" });
      return;
    }

    // Send notification email if user is authenticated
    let emailResult = null;
    if (currentUser) {
      const changes: any = {};
      Object.entries(updates).forEach(([key, value]) => {
        const oldValue = (oldTour as any)[key];
        if (oldValue !== value) {
          changes[key] = { old: oldValue, new: value };
        }
      });

      if (Object.keys(changes).length > 0) {
        const notification: EmailNotification = {
          action: "update",
          type: "tour",
          changes,
          changedBy: {
            id: currentUser.userId,
            name: currentUser.name,
            email: currentUser.email,
          },
          recordId: oldTour.id,
          recordName: oldTour.name || oldTour.invoice,
          timestamp: new Date().toISOString(),
        };
        emailResult = await sendNotificationEmail(notification, customRecipients);
      }
    }

    res.json({ ...updated, emailSent: emailResult });
  } catch (error) {
    console.error("Error updating tour:", error);
    const duplicateInvoice = error instanceof Error && error.message === "Invoice number already exists. Enter a unique invoice number.";
    const conflict = duplicateInvoice;
    res.status(conflict ? 409 : 500).json({ error: conflict ? error.message : "Failed to update tour" });
  }
};

export const deleteTour: RequestHandler = async (req, res) => {
  try {
    const currentUser = getSessionFromRequest(req);
    const { id } = req.params;

    const tour = await getTourByIdInSqlite(id);

    if (!tour) {
      res.status(404).json({ error: "Tour not found" });
      return;
    }

    if (tour.is_cancelled !== true) {
      res.status(409).json({ error: "Cancel the tour before permanently deleting it" });
      return;
    }

    const success = await deleteTourInSqlite(id);

    if (!success) {
      res.status(404).json({ error: "Tour not found" });
      return;
    }

    // Send notification email if user is authenticated
    let emailResult = null;
    if (currentUser) {
      const changes: any = {};
      Object.entries(tour).forEach(([key, value]) => {
        if (key !== "id" && key !== "activity_schedule") {
          changes[key] = { old: value };
        }
      });

      const notification: EmailNotification = {
        action: "delete",
        type: "tour",
        changes,
        changedBy: {
          id: currentUser.userId,
          name: currentUser.name,
          email: currentUser.email,
        },
        recordId: tour.id,
        recordName: tour.name || tour.invoice,
        timestamp: new Date().toISOString(),
      };
      emailResult = await sendNotificationEmail(notification);
    }

    res.json({ success: true, emailSent: emailResult });
  } catch (error) {
    console.error("Error deleting tour:", error);
    res.status(500).json({ error: "Failed to delete tour" });
  }
};

function analyzeScheduleChanges(oldScheduleJson: string | null, newSchedule: any): { [key: string]: { old: string; new: string } } {
  const changes: { [key: string]: { old: string; new: string } } = {};

  try {
    const oldSchedule = oldScheduleJson ? JSON.parse(oldScheduleJson) : {};

    for (const dayIndex in newSchedule) {
      const dayNum = parseInt(dayIndex);
      const oldDay = oldSchedule[dayNum] || { plannedActivities: [], arrivalActivities: [], hotelActivities: [], note: "" };
      const newDay = newSchedule[dayNum];

      if (!newDay) continue;

      // Check for activity changes
      const dayLabel = dayNum === 0 ? "Arrival Day" : dayNum === 1 ? "1st Day" : dayNum === 2 ? "2nd Day" : dayNum === 3 ? "3rd Day" : `Day ${dayNum}`;

      // Compare planned activities
      const oldPlanned = (oldDay.plannedActivities || []).map((a: any) => a.name).join(", ") || "None";
      const newPlanned = (newDay.plannedActivities || []).map((a: any) => a.name).join(", ") || "None";
      if (oldPlanned !== newPlanned) {
        changes[`${dayLabel} - Planned Activities`] = { old: oldPlanned, new: newPlanned };
      }

      // Compare arrival activities
      const oldArrival = (oldDay.arrivalActivities || []).map((a: any) => a.name).join(", ") || "None";
      const newArrival = (newDay.arrivalActivities || []).map((a: any) => a.name).join(", ") || "None";
      if (oldArrival !== newArrival) {
        changes[`${dayLabel} - Arrival Activities`] = { old: oldArrival, new: newArrival };
      }

      // Compare hotel activities
      const oldHotel = (oldDay.hotelActivities || []).map((a: any) => a.name).join(", ") || "None";
      const newHotel = (newDay.hotelActivities || []).map((a: any) => a.name).join(", ") || "None";
      if (oldHotel !== newHotel) {
        changes[`${dayLabel} - Hotel Activities`] = { old: oldHotel, new: newHotel };
      }

      // Compare notes
      const oldNote = oldDay.note || "";
      const newNote = newDay.note || "";
      if (oldNote !== newNote) {
        changes[`${dayLabel} - Note`] = { old: oldNote || "(empty)", new: newNote || "(empty)" };
      }
    }

    // If no changes detected, return a generic change
    if (Object.keys(changes).length === 0) {
      changes["schedule"] = { old: "Previous schedule", new: "Schedule updated" };
    }

    return changes;
  } catch {
    return {
      schedule: { old: "Previous schedule", new: "Schedule updated" },
    };
  }
}

function extractActivitiesFromSchedule(schedule: any): Set<string> {
  const activityNameToKey: { [key: string]: string } = {
    "City Tour": "city_tour",
    "Ice Fishing": "fishing",
    "Dog Sledging": "dog_sledging",
    "Snowmobile": "snowmobile_atv",
    "Cameron Fall Hiking": "hiking",
    "Ice Lake Tour": "aurora_village",
    "Aurora Viewing": "nlt",
  };

  const presentActivities = new Set<string>();

  try {
    for (const dayIndex in schedule) {
      const dayData = schedule[dayIndex];

      if (!dayData) continue;

      // Check all activity types (planned, arrival, hotel)
      const allActivities = [
        ...(dayData.plannedActivities || []),
        ...(dayData.arrivalActivities || []),
        ...(dayData.hotelActivities || []),
      ];

      for (const activity of allActivities) {
        const activityName = activity.name;
        const activityKey = activityNameToKey[activityName];
        if (activityKey) {
          presentActivities.add(activityKey);
        }
      }
    }
  } catch (error) {
    console.error("Error extracting activities from schedule:", error);
  }

  return presentActivities;
}

export const saveTourFlightGroups: RequestHandler = async (req, res) => {
  try {
    const currentUser = getSessionFromRequest(req);
    const { id } = req.params;
    const { groups, customRecipients } = req.body;

    if (!Array.isArray(groups) || groups.length === 0) {
      res.status(400).json({ error: "At least one flight group is required." });
      return;
    }

    const tour = await getTourByIdInSqlite(id);
    if (!tour) {
      res.status(404).json({ error: "Tour not found" });
      return;
    }

    const invalidGroup = groups.some((group: any) => {
      const arrivalDate = String(group?.arrival || "").split("|")[0].trim();
      const departureDate = String(group?.departure || "").split("|")[0].trim();
      return !String(group?.leader || "").trim() || !Number.isInteger(Number(group?.pax)) || Number(group?.pax) <= 0 ||
        !/^\d{4}-\d{2}-\d{2}$/.test(arrivalDate) || !/^\d{4}-\d{2}-\d{2}$/.test(departureDate) || arrivalDate > departureDate;
    });
    if (invalidGroup) {
      res.status(400).json({ error: "Every flight group needs a leader, passenger count, arrival date, and departure date." });
      return;
    }

    const passengerTotal = groups.reduce((total: number, group: any) => total + Number(group.pax), 0);
    if (passengerTotal !== Number(tour.pax)) {
      res.status(400).json({ error: "Flight group passenger counts must equal the tour total." });
      return;
    }

    const ids = groups.map((group: any) => group?.id);
    if (ids.some((id: unknown) => typeof id !== "string" || !id) || new Set(ids).size !== ids.length) {
      res.status(400).json({ error: "Each flight group needs a unique ID." });
      return;
    }

    const savedTour = await saveFlightGroupsInSqlite(id, groups);
    if (!savedTour) {
      res.status(404).json({ error: "Tour not found" });
      return;
    }

    let emailResult = null;
    if (currentUser) {
      const notification: EmailNotification = {
        action: "update",
        type: "arrival",
        changes: {
          "Flight Groups": {
            old: tour.flight_groups || "Single group",
            new: groups.map((group: any) => `${group.leader || "Unassigned leader"} (${group.pax} pax)`).join(", "),
          },
        },
        changedBy: { id: currentUser.userId, name: currentUser.name, email: currentUser.email },
        recordId: tour.id,
        recordName: `${tour.name} (Flight Groups)`,
        timestamp: new Date().toISOString(),
      };
      emailResult = await sendNotificationEmail(notification, customRecipients);
    }

    res.json({ ...savedTour, emailSent: emailResult });
  } catch (error) {
    console.error("Error saving flight groups:", error);
    res.status(500).json({ error: "Failed to save flight groups" });
  }
};

export const saveTourSchedule: RequestHandler = async (req, res) => {
  try {
    const currentUser = getSessionFromRequest(req);
    const { id } = req.params;
    const { schedule, hotel_stays, arrival, departure, customRecipients } = req.body;

    if (!id || !schedule) {
      res.status(400).json({ error: "Missing tour ID or schedule data" });
      return;
    }

    const tour = await getTourByIdInSqlite(id);

    if (!tour) {
      res.status(404).json({ error: "Tour not found" });
      return;
    }

    const scheduleJson = JSON.stringify(schedule);
    const linkedTours = await getToursInActivityGroup(tour);
    const oldSchedule = tour.activity_schedule || linkedTours.find((linkedTour: any) => linkedTour.activity_schedule)?.activity_schedule;
    const hotelStays = Array.isArray(hotel_stays)
      ? hotel_stays.filter((stay: any) => typeof stay?.date === "string" && typeof stay?.hotel === "string")
      : undefined;
    const hotelStaysJson = hotelStays ? JSON.stringify(hotelStays) : undefined;
    const hotelStaysChanged = hotelStaysJson !== undefined && hotelStaysJson !== (tour.hotel_stays || "[]");
    const arrivalChanged = typeof arrival === "string" && arrival !== tour.arrival;
    const departureChanged = typeof departure === "string" && departure !== tour.departure;

    // Extract activities from schedule and determine which flags to set
    const presentActivities = extractActivitiesFromSchedule(schedule);

    // Map of all activity flags
    const activityFlags = {
      city_tour: presentActivities.has("city_tour") ? "Yes" : "No",
      fishing: presentActivities.has("fishing") ? "Yes" : "No",
      dog_sledging: presentActivities.has("dog_sledging") ? "Yes" : "No",
      snowmobile_atv: presentActivities.has("snowmobile_atv") ? "Yes" : "No",
      hiking: presentActivities.has("hiking") ? "Yes" : "No",
      aurora_village: presentActivities.has("aurora_village") ? "Yes" : "No",
      nlt: presentActivities.has("nlt") ? "Yes" : "No",
    };

    for (const linkedTour of linkedTours) {
      await updateTourInSqlite(linkedTour.id, {
        ...activityFlags,
        ...(linkedTour.id === id && hotelStaysJson !== undefined ? { hotel_stays: hotelStaysJson } : {}),
        ...(linkedTour.id === id && typeof arrival === "string" ? { arrival } : {}),
        ...(linkedTour.id === id && typeof departure === "string" ? { departure } : {}),
      });
      await saveScheduleInSqlite(linkedTour.id, schedule);
    }
    const updated = await getTourByIdInSqlite(id);

    if (!updated) {
      res.status(404).json({ error: "Failed to save schedule" });
      return;
    }

    // Send notification email if user is authenticated
    let emailResult = null;
    if (currentUser && (oldSchedule !== scheduleJson || hotelStaysChanged || arrivalChanged || departureChanged)) {
      const changes = analyzeScheduleChanges(oldSchedule, schedule);
      if (hotelStaysChanged && hotelStays) {
        const describeHotelStays = (stays: Array<{ date: string; hotel: string }>) =>
          stays.map((stay) => `${stay.date}: ${stay.hotel || "Not set"}`).join(", ") || "Not set";
        let oldHotelStays: Array<{ date: string; hotel: string }> = [];
        try {
          const parsed = JSON.parse(tour.hotel_stays || "[]");
          oldHotelStays = Array.isArray(parsed) ? parsed.filter((stay: any) => typeof stay?.date === "string" && typeof stay?.hotel === "string") : [];
        } catch {
          oldHotelStays = [];
        }
        changes["Hotel Stays"] = {
          old: describeHotelStays(oldHotelStays),
          new: describeHotelStays(hotelStays),
        };
      }
      if (arrivalChanged) changes["Arrival Details"] = { old: tour.arrival || "Not set", new: arrival };
      if (departureChanged) changes["Departure Details"] = { old: tour.departure || "Not set", new: departure };

      const notification: EmailNotification = {
        action: "update",
        type: "arrival",
        changes,
        changedBy: {
          id: currentUser.userId,
          name: currentUser.name,
          email: currentUser.email,
        },
        recordId: tour.id,
        recordName: `${tour.name} (Schedule Update)`,
        timestamp: new Date().toISOString(),
      };
      emailResult = await sendNotificationEmail(notification, customRecipients);
    }

    res.json({ success: true, data: updated, emailSent: emailResult });
  } catch (error) {
    console.error("Error saving tour schedule:", error);
    res.status(500).json({ error: "Failed to save schedule" });
  }
};

export const getTourSchedule: RequestHandler = async (req, res) => {
  try {
    const { id } = req.params;

    if (!id) {
      res.status(400).json({ error: "Missing tour ID" });
      return;
    }

    const tour = await getTourByIdInSqlite(id);

    if (!tour) {
      res.status(404).json({ error: "Tour not found" });
      return;
    }

    const linkedTours = await getToursInActivityGroup(tour);
    const scheduleJson = linkedTours.find((linkedTour: any) => linkedTour.id !== id && linkedTour.activity_schedule)?.activity_schedule || tour.activity_schedule;
    if (!scheduleJson) {
      res.status(404).json({ error: "No schedule found" });
      return;
    }

    try {
      const schedule = JSON.parse(scheduleJson);
      res.json({ schedule });
    } catch {
      res.status(400).json({ error: "Invalid schedule data" });
    }
  } catch (error) {
    console.error("Error fetching tour schedule:", error);
    res.status(500).json({ error: "Failed to fetch schedule" });
  }
};

export const translateText: RequestHandler = async (req, res) => {
  try {
    const { text, targetLanguage } = req.body;

    if (!text || !targetLanguage) {
      res.status(400).json({ error: "Missing text or targetLanguage" });
      return;
    }

    // Map language codes to MyMemory API codes
    const languageMap: { [key: string]: string } = {
      zh: "zh-CN",
      ja: "ja",
      en: "en",
    };

    const targetLang = languageMap[targetLanguage] || targetLanguage;

    // Use MyMemory API (free, no authentication required)
    const encodedText = encodeURIComponent(text);
    const url = `https://api.mymemory.translated.net/get?q=${encodedText}&langpair=en|${targetLang}`;

    const response = await fetch(url);
    const data = await response.json();

    if (data.responseStatus === 200 && data.responseData.translatedText) {
      res.json({ translated: data.responseData.translatedText });
    } else {
      // If translation fails, return original text
      res.json({ translated: text });
    }
  } catch (error) {
    console.error("Error translating text:", error);
    res.json({ translated: req.body.text }); // Fallback to original text on error
  }
};
