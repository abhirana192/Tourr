import type { RequestHandler } from "express";
import { getMealVoucherIssuances, saveMealVoucherIssuance } from "../db";

const isDate = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);

export const getMealVouchers: RequestHandler = async (req, res) => {
  const periodStart = req.query.periodStart;
  const periodEnd = req.query.periodEnd;
  if (!isDate(periodStart) || !isDate(periodEnd) || periodStart > periodEnd) {
    res.status(400).json({ error: "A valid period is required" });
    return;
  }

  try {
    res.json(await getMealVoucherIssuances(periodStart, periodEnd));
  } catch (error) {
    console.error("Error fetching meal voucher records:", error);
    res.status(500).json({ error: "Failed to fetch meal voucher records" });
  }
};

export const updateMealVoucher: RequestHandler = async (req, res) => {
  const { tourId, flightGroupId, periodStart, periodEnd, meal, issued } = req.body;
  if (
    typeof tourId !== "string" || !tourId ||
    typeof flightGroupId !== "string" || !flightGroupId ||
    !isDate(periodStart) || !isDate(periodEnd) || periodStart > periodEnd ||
    (meal !== "breakfast" && meal !== "supper") ||
    typeof issued !== "boolean"
  ) {
    res.status(400).json({ error: "Invalid meal voucher record" });
    return;
  }

  try {
    const record = await saveMealVoucherIssuance({ tourId, flightGroupId, periodStart, periodEnd, meal, issued });
    if (!record) {
      res.status(404).json({ error: "Tour not found" });
      return;
    }
    res.json(record);
  } catch (error) {
    console.error("Error saving meal voucher record:", error);
    res.status(500).json({ error: "Failed to save meal voucher record" });
  }
};
