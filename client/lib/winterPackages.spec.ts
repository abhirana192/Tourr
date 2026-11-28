import { describe, expect, it } from "vitest";
import { getTourPackageDisplayName, getTourPackagePrice, TOUR_PACKAGES } from "./winterPackages";

describe("tour package pricing", () => {
  it("looks up rates by package, duration, occupancy, and accommodation", () => {
    expect(getTourPackagePrice("C", "3D2N", "DB", "Discovery Inn")).toBe(560);
    expect(getTourPackagePrice("F", "4D3N", "QD", "Explorer Hotel")).toBe(835);
    expect(getTourPackagePrice("A", "3D2N", "DB", "Discovery Inn")).toBe(440);
    expect(getTourPackagePrice("B", "5D4N", "QD", "Nova Inn")).toBe(835);
  });

  it("returns zero for an unavailable package configuration", () => {
    expect(getTourPackagePrice("A", "2D1N", "DB", "Discovery Inn")).toBe(0);
  });

  it("shows only the selected alternative in package names", () => {
    const packageC = TOUR_PACKAGES.find((tourPackage) => tourPackage.id === "C")!;
    const packageD = TOUR_PACKAGES.find((tourPackage) => tourPackage.id === "D")!;
    expect(getTourPackageDisplayName(packageC, "Ice fishing")).toBe("Aurora viewing + Ice fishing");
    expect(getTourPackageDisplayName(packageC, "Dog sledding")).toBe("Aurora viewing + Dog sledding");
    expect(getTourPackageDisplayName(packageD, "Ice fishing")).toBe("Aurora viewing + city tour + Ice fishing");
  });
});
