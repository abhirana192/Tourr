import { describe, expect, it } from "vitest";
import { getTourPackageDisplayName, getTourPackagePrice, getTourPackageRoomPrice, isTourPackageRoomAllocationValid, TOUR_PACKAGES } from "./winterPackages";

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

  it("prices each room using its assigned guest count", () => {
    const quadAndDouble = 4 * getTourPackageRoomPrice("E", "4D3N", 4, "Discovery Inn") +
      2 * getTourPackageRoomPrice("E", "4D3N", 2, "Discovery Inn");
    const quadAndTwoSingles = 4 * getTourPackageRoomPrice("E", "4D3N", 4, "Discovery Inn") +
      2 * getTourPackageRoomPrice("E", "4D3N", 1, "Discovery Inn");

    expect(getTourPackageRoomPrice("E", "4D3N", 4, "Discovery Inn")).toBe(846);
    expect(getTourPackageRoomPrice("E", "4D3N", 2, "Discovery Inn")).toBe(980);
    expect(getTourPackageRoomPrice("E", "4D3N", 1, "Discovery Inn")).toBe(1300);
    expect(quadAndDouble).toBe(5344);
    expect(quadAndTwoSingles).toBe(5984);
  });

  it("rejects invalid room sizes and missing package rates", () => {
    expect(getTourPackageRoomPrice("E", "4D3N", 5, "Discovery Inn")).toBe(0);
    expect(getTourPackageRoomPrice("E", "2D1N", 2, "Discovery Inn")).toBe(0);
    expect(getTourPackageRoomPrice("E", "4D3N", 2, "Unknown Hotel")).toBe(0);
  });

  it("requires room guest counts to exactly match pax", () => {
    expect(isTourPackageRoomAllocationValid([{ id: "quad", guestCount: 4 }, { id: "double", guestCount: 2 }], 6)).toBe(true);
    expect(isTourPackageRoomAllocationValid([{ id: "quad", guestCount: 4 }, { id: "single", guestCount: 1 }], 5)).toBe(true);
    expect(isTourPackageRoomAllocationValid([{ id: "quad", guestCount: 4 }, { id: "single", guestCount: 1 }], 6)).toBe(false);
    expect(isTourPackageRoomAllocationValid([{ id: "too-large", guestCount: 5 }], 5)).toBe(false);
    expect(isTourPackageRoomAllocationValid([], 1)).toBe(false);
  });

  it("shows only the selected alternative in package names", () => {
    const packageC = TOUR_PACKAGES.find((tourPackage) => tourPackage.id === "C")!;
    const packageD = TOUR_PACKAGES.find((tourPackage) => tourPackage.id === "D")!;
    expect(getTourPackageDisplayName(packageC, "Ice fishing")).toBe("Aurora viewing + Traditional Ice Fishing");
    expect(getTourPackageDisplayName(packageC, "Dog sledding")).toBe("Aurora viewing + Traditional Dog Sledding");
    expect(getTourPackageDisplayName(packageD, "Ice fishing")).toBe("Aurora viewing + city tour + Traditional Ice Fishing");
  });
});
