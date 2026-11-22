export const WINTER_PACKAGE_ACCOMMODATIONS = [
  "No Accommodation",
  "Discovery Inn",
  "Nova Inn",
  "Quality Inn",
  "Chateau Nova",
  "Explorer Hotel",
] as const;

export const WINTER_PACKAGE_OCCUPANCIES = [
  { id: "SG", label: "Single room" },
  { id: "DB", label: "Double room" },
  { id: "TR", label: "Triple room" },
  { id: "QD", label: "Quad room" },
] as const;

export type WinterPackageId = "C" | "D" | "E" | "F";
type OccupancyId = (typeof WINTER_PACKAGE_OCCUPANCIES)[number]["id"];
type PackageDuration = {
  id: string;
  label: string;
  prices: Record<OccupancyId, number[]>;
};

export type WinterPackage = {
  id: WinterPackageId;
  name: string;
  activities: string[];
  activityAlternatives?: [string, string];
  durations: PackageDuration[];
};

export const WINTER_PACKAGES: WinterPackage[] = [
  {
    id: "C",
    name: "Aurora viewing + dog sledding or ice fishing",
    activities: ["Aurora viewing"],
    activityAlternatives: ["Dog sledding", "Ice fishing"],
    durations: [
      { id: "3D2N", label: "3 days / 2 nights", prices: { SG: [345, 775, 865, 925, 985, 1055], DB: [345, 560, 605, 635, 665, 700], TR: [345, 505, 538, 555, 575, 605], QD: [345, 473, 503, 510, 525, 553] } },
      { id: "4D3N", label: "4 days / 3 nights", prices: { SG: [460, 1105, 1240, 1330, 1420, 1525], DB: [460, 783, 850, 895, 940, 993], TR: [460, 695, 750, 770, 800, 850], QD: [460, 653, 693, 708, 730, 773] } },
      { id: "5D4N", label: "5 days / 4 nights", prices: { SG: [575, 1435, 1615, 1735, 1855, 1995], DB: [575, 1005, 1095, 1155, 1215, 1285], TR: [575, 888, 965, 988, 1028, 1098], QD: [575, 830, 885, 905, 935, 990] } },
    ],
  },
  {
    id: "D",
    name: "Aurora viewing + city tour + ice fishing or dog sledding",
    activities: ["Aurora viewing", "City tour"],
    activityAlternatives: ["Ice fishing", "Dog sledding"],
    durations: [
      { id: "4D3N", label: "4 days / 3 nights", prices: { SG: [535, 1180, 1315, 1405, 1495, 1600], DB: [535, 860, 928, 970, 1015, 1070], TR: [535, 770, 825, 845, 875, 925], QD: [535, 726, 769, 783, 805, 846] } },
      { id: "5D4N", label: "5 days / 4 nights", prices: { SG: [645, 1505, 1685, 1805, 1925, 2065], DB: [645, 1075, 1165, 1225, 1285, 1355], TR: [645, 958, 1035, 1058, 1100, 1168], QD: [645, 900, 955, 975, 1005, 1060] } },
    ],
  },
  {
    id: "E",
    name: "Aurora viewing + city tour + ice fishing + dog sledding",
    activities: ["Aurora viewing", "City tour", "Ice fishing", "Dog sledding"],
    durations: [
      { id: "4D3N", label: "4 days / 3 nights", prices: { SG: [655, 1300, 1435, 1525, 1615, 1720], DB: [655, 980, 1045, 1090, 1135, 1188], TR: [655, 890, 945, 965, 995, 1045], QD: [655, 846, 888, 903, 925, 965] } },
      { id: "5D4N", label: "5 days / 4 nights", prices: { SG: [765, 1625, 1805, 1925, 2045, 2185], DB: [765, 1195, 1285, 1345, 1405, 1475], TR: [765, 1078, 1155, 1178, 1225, 1288], QD: [765, 1020, 1075, 1095, 1125, 1180] } },
    ],
  },
  {
    id: "F",
    name: "Aurora viewing + city tour + winter gears",
    activities: ["Aurora viewing", "City tour", "Winter gears"],
    durations: [
      { id: "3D2N", label: "3 days / 2 nights", prices: { SG: [398, 828, 918, 978, 1038, 1108], DB: [398, 613, 663, 688, 718, 753], TR: [398, 555, 598, 608, 652, 658], QD: [398, 528, 566, 573, 608, 608] } },
      { id: "4D3N", label: "4 days / 3 nights", prices: { SG: [520, 1165, 1300, 1390, 1480, 1585], DB: [520, 843, 910, 955, 1000, 1053], TR: [520, 755, 810, 830, 860, 910], QD: [520, 713, 780, 790, 790, 835] } },
      { id: "5D4N", label: "5 days / 4 nights", prices: { SG: [660, 1520, 1700, 1820, 1940, 2040], DB: [660, 1090, 1180, 1240, 1300, 1370], TR: [660, 973, 1048, 1075, 1115, 1180], QD: [660, 915, 995, 1008, 1020, 1075] } },
    ],
  },
];

export function getWinterPackagePrice(
  packageId: string,
  durationId: string,
  occupancyId: string,
  accommodation: string,
): number {
  const packageDetails = WINTER_PACKAGES.find((entry) => entry.id === packageId);
  const duration = packageDetails?.durations.find((entry) => entry.id === durationId);
  const occupancyIndex = WINTER_PACKAGE_OCCUPANCIES.findIndex((entry) => entry.id === occupancyId);
  const accommodationIndex = WINTER_PACKAGE_ACCOMMODATIONS.findIndex((entry) => entry === accommodation);
  if (!duration || occupancyIndex < 0 || accommodationIndex < 0) return 0;
  return duration.prices[occupancyId as OccupancyId][accommodationIndex];
}
