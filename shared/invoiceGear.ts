type InvoiceGearItem = {
  activityKey?: unknown;
  description?: unknown;
  quantity?: unknown;
  gearSize?: unknown;
};

export const isSizedGearActivity = (activityKey: string) =>
  /^(Winter Gear|Parka|Snow Pants|Mittens|Winter Boots)/i.test(activityKey);

export const hasRequiredInvoiceGearSizes = (items: InvoiceGearItem[]) => items.every((item) => {
  const activityKey = String(item.activityKey || item.description || "");
  if (!isSizedGearActivity(activityKey) || Number(item.quantity) <= 0) return true;
  if (typeof item.gearSize !== "string") return false;
  const sizes = item.gearSize.split(",").map((size) => size.trim()).filter(Boolean);
  return Number.isInteger(Number(item.quantity)) && sizes.length === Number(item.quantity);
});

export const invoiceGearNotes = (items: InvoiceGearItem[]) => items
  .filter((item) => isSizedGearActivity(String(item.activityKey || item.description || "")) && typeof item.gearSize === "string" && item.gearSize.trim())
  .map((item) => `${String(item.activityKey || item.description)}: ${String(item.gearSize).trim()}`)
  .join("; ");
