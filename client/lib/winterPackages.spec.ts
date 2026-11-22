import { describe, expect, it } from "vitest";
import { getWinterPackagePrice } from "./winterPackages";

describe("winter package pricing", () => {
  it("looks up rates by package, duration, occupancy, and accommodation", () => {
    expect(getWinterPackagePrice("C", "3D2N", "DB", "Discovery Inn")).toBe(560);
    expect(getWinterPackagePrice("F", "4D3N", "QD", "Explorer Hotel")).toBe(835);
  });

  it("returns zero for an unavailable package configuration", () => {
    expect(getWinterPackagePrice("A", "3D2N", "DB", "Discovery Inn")).toBe(0);
  });
});
