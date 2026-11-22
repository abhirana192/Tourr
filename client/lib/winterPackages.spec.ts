import { describe, expect, it } from "vitest";
import { getTourPackagePrice } from "./winterPackages";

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
});
