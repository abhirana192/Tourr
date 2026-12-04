export type InvoicePriceEntry = {
  description: string;
  duration: string;
  beforeGst: number;
  withTips?: number;
};

export const INVOICE_PRICE_CATALOG: InvoicePriceEntry[] = [
  { description: "Aurora Viewing Tour – Camp & Chase", duration: "4 hrs", beforeGst: 125, withTips: 136.25 },
  { description: "Yellowknife City Tour", duration: "2 hrs", beforeGst: 80 },
  { description: "Cameron Falls Hiking Tour", duration: "4 hrs", beforeGst: 125 },
  { description: "ATV Explorer Tour", duration: "2 hrs", beforeGst: 150 },
  { description: "Traditional Net Ice Fishing with Lunch", duration: "2 hrs", beforeGst: 120 },
  { description: "Rod Ice Fishing", duration: "2 hrs", beforeGst: 150 },
  { description: "Traditional Dog Sledding", duration: "2 hrs", beforeGst: 120 },
  { description: "U-Drive Dog Sledding", duration: "2 hrs", beforeGst: 150 },
  { description: "Snowmobile – Shared (1 for 2)", duration: "1.5 hrs", beforeGst: 150 },
  { description: "Snowmobile – Single (1 for 1)", duration: "1.5 hrs", beforeGst: 150 },
  { description: "Snowshoeing & Snowmobile Sledding", duration: "1.5 hrs", beforeGst: 125 },
  { description: "Winter Gear – Full Set", duration: "3 Days / 2 Nights", beforeGst: 80 },
  { description: "Winter Gear – Full Set", duration: "4 Days / 3 Nights", beforeGst: 120 },
  { description: "Winter Gear – Full Set", duration: "8 Days / 4 Nights", beforeGst: 150 },
  { description: "Winter Gear – Additional Set", duration: "Per night", beforeGst: 40 },
  { description: "Parka", duration: "Per day", beforeGst: 30 },
  { description: "Snow Pants", duration: "Per day", beforeGst: 15 },
  { description: "Mittens", duration: "Per day", beforeGst: 10 },
  { description: "Winter Boots", duration: "Per day", beforeGst: 15 },
  { description: "Tripod", duration: "Per day", beforeGst: 15 },
];

export const getInvoiceActivityValue = (entry: InvoicePriceEntry) =>
  entry.description === "Winter Gear – Full Set" ? `${entry.description} (${entry.duration})` : entry.description;

export const getInvoiceSuggestedPrice = (description: string, duration?: string) =>
  INVOICE_PRICE_CATALOG.find((entry) =>
    getInvoiceActivityValue(entry) === description ||
    (entry.description === description && (!duration || entry.duration === duration)),
  )?.beforeGst;

export const formatInvoicePriceOption = (entry: InvoicePriceEntry) =>
  `${entry.description} · ${entry.duration} · $${entry.beforeGst.toFixed(2)} before GST · $${(entry.beforeGst * 1.05).toFixed(2)} incl. GST${entry.withTips ? ` · $${entry.withTips.toFixed(2)} with tips` : ""}`;
