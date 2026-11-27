export type MealVoucherCode = "B" | "Y" | "MP";
export type MealVoucherPurchases = Record<MealVoucherCode, number>;

export type MealVoucherItem = {
  kind?: unknown;
  activityKey?: unknown;
  description?: unknown;
  quantity?: unknown;
  unitPrice?: unknown;
  discount?: unknown;
};

export type MealVoucherCard = {
  meal: "Breakfast" | "Dinner";
  code: MealVoucherCode;
};

export type MealVoucherIssue = MealVoucherCard & {
  validDate: string;
  validRangeStart: string;
  validRangeEnd: string;
  rangeOnly: boolean;
};

export const emptyMealVoucherPurchases = (): MealVoucherPurchases => ({ B: 0, Y: 0, MP: 0 });

const mealVoucherCodeFromItem = (item: MealVoucherItem): MealVoucherCode | null => {
  for (const value of [item.activityKey, item.description]) {
    const match = /^(MP|B|Y)\b/i.exec(String(value || "").trim());
    if (match) return match[1].toUpperCase() as MealVoucherCode;
  }
  return null;
};

const isPaidMealVoucherItem = (item: MealVoucherItem) => {
  const quantity = Math.floor(Math.max(0, Number(item.quantity) || 0));
  const unitPrice = Math.max(0, Number(item.unitPrice) || 0);
  const discount = Math.max(0, Number(item.discount) || 0);
  return item.kind !== "included-activity"
    && quantity > 0
    && quantity * unitPrice - discount > 0
    && mealVoucherCodeFromItem(item) !== null;
};

export const getMealVoucherPurchases = (items: unknown): MealVoucherPurchases => {
  const purchases = emptyMealVoucherPurchases();
  if (!Array.isArray(items)) return purchases;

  for (const value of items) {
    if (!value || typeof value !== "object") continue;
    const item = value as MealVoucherItem;
    const code = mealVoucherCodeFromItem(item);
    if (!code || !isPaidMealVoucherItem(item)) continue;
    purchases[code] += Math.floor(Math.max(0, Number(item.quantity) || 0));
  }

  return purchases;
};

export const getMealVoucherCounts = (purchases: MealVoucherPurchases) => ({
  breakfast: purchases.B + purchases.MP * 2,
  dinner: purchases.Y + purchases.MP * 2,
});

export const getMealVoucherCards = (purchases: MealVoucherPurchases): MealVoucherCard[] => {
  const cards: MealVoucherCard[] = [];
  for (let index = 0; index < purchases.B; index += 1) cards.push({ meal: "Breakfast", code: "B" });
  for (let index = 0; index < purchases.Y; index += 1) cards.push({ meal: "Dinner", code: "Y" });
  for (let index = 0; index < purchases.MP; index += 1) {
    cards.push(
      { meal: "Breakfast", code: "MP" },
      { meal: "Breakfast", code: "MP" },
      { meal: "Dinner", code: "MP" },
      { meal: "Dinner", code: "MP" },
    );
  }
  return cards;
};

export const mealVoucherCardCount = (purchases: MealVoucherPurchases) => {
  const counts = getMealVoucherCounts(purchases);
  return counts.breakfast + counts.dinner;
};

export const getMealVoucherIssues = (
  purchases: MealVoucherPurchases,
  eligibleDates: string[],
  tourDateRange: { start: string; end: string },
): MealVoucherIssue[] => {
  const fallbackDate = [tourDateRange.start, tourDateRange.end].filter(Boolean).join(" – ") || "—";
  return getMealVoucherCards(purchases).map((card, index) => {
    const date = eligibleDates[index];
    return {
      ...card,
      validDate: date || fallbackDate,
      validRangeStart: date || tourDateRange.start,
      validRangeEnd: date || tourDateRange.end,
      rangeOnly: !date,
    };
  });
};

const isMealVoucherSummary = (value: string) => /^(?:MV:\s*)?(?:(?:MP|B|Y)\d+\s*)+$/i.test(value.trim());

export const mealVoucherDnr = (dnr: string, purchases: MealVoucherPurchases) => {
  const baseDnr = dnr.split(/[|;]/).map((part) => part.trim()).filter((part) => !isMealVoucherSummary(part)).join(" | ");
  const summary = (["B", "Y", "MP"] as const)
    .filter((code) => purchases[code] > 0)
    .map((code) => `${code}${purchases[code]}`)
    .join(" ");
  return [baseDnr, summary].filter(Boolean).join(" | ");
};

export const mealVoucherPurchasesFromDnr = (dnr: string): MealVoucherPurchases => {
  const purchases = emptyMealVoucherPurchases();
  const summary = dnr.split(/[|;]/).map((part) => part.trim()).find(isMealVoucherSummary);
  if (!summary) return purchases;
  for (const match of summary.replace(/^MV:\s*/i, "").matchAll(/\b(MP|B|Y)(\d+)\b/gi)) {
    const code = match[1].toUpperCase() as MealVoucherCode;
    purchases[code] += Number(match[2]);
  }
  return purchases;
};
