export type BookedTourActivities = {
  packageId: string;
  included: string[];
  added: string[];
};

const SCHEDULE_ACTIVITY_ALIASES: Record<string, string> = {
  auroraviewingtourcampchase: "auroraviewing",
  yellowknifecitytour: "citytour",
  cameronfallshikingtour: "cameronfallhiking",
  neticefishingwithlunch: "icefishing",
  rodicefishing: "icefishing",
  dogsledding: "dogsledging",
  udrivedogsledding: "dogsledging",
  snowmobileshared1for2: "snowmobile",
  snowmobilesingle1for1: "snowmobile",
};

export function matchesScheduleActivity(bookedName: string, scheduleName: string) {
  const booked = normalizeActivityName(bookedName);
  const scheduled = normalizeActivityName(scheduleName);
  return (SCHEDULE_ACTIVITY_ALIASES[booked] || booked) === (SCHEDULE_ACTIVITY_ALIASES[scheduled] || scheduled);
}

function normalizeActivityName(name: string) {
  return name.trim().toLocaleLowerCase().replace(/^traditional\s+/, "").replace(/[^a-z0-9]/g, "");
}

type InvoiceActivityDocument = {
  description?: unknown;
  items?: unknown;
  winterPackageId?: unknown;
};

export function getBookedTourActivities(invoice: InvoiceActivityDocument): BookedTourActivities {
  const packageId = typeof invoice.winterPackageId === "string" ? invoice.winterPackageId : "";
  const description = typeof invoice.description === "string" ? invoice.description : "";
  const includedLine = description.match(/Included activities:\s*([^\r\n]*)/i)?.[1] || "";
  const included = uniqueNames(includedLine.split(","));
  const includedNames = new Set(included.map(normalizeName));
  const items = Array.isArray(invoice.items) ? invoice.items : [];
  const added = uniqueNames(items.flatMap((value) => {
    if (!value || typeof value !== "object") return [];
    const item = value as Record<string, unknown>;
    if (item.kind === "package" || item.kind === "included-activity" || item.adjustmentType) return [];
    return typeof item.description === "string" ? [item.description] : [];
  })).filter((name) => !includedNames.has(normalizeName(name)));
  return { packageId, included, added };
}

function uniqueNames(names: string[]) {
  const seen = new Set<string>();
  return names.map((name) => name.trim()).filter((name) => {
    const normalized = normalizeName(name);
    if (!normalized || seen.has(normalized)) return false;
    seen.add(normalized);
    return true;
  });
}

function normalizeName(name: string) {
  return name.trim().toLocaleLowerCase();
}
