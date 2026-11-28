import { describe, expect, it } from "vitest";
import { normalizeGroupId } from "./api";

describe("normalizeGroupId", () => {
  it("ignores punctuation, symbols, and letter case", () => {
    expect(normalizeGroupId("ab,123.")).toBe(normalizeGroupId("AB123"));
    expect(normalizeGroupId("ab-123")).toBe(normalizeGroupId("ab#123"));
  });

  it("normalizes compatibility characters", () => {
    expect(normalizeGroupId("ＡＢ１２３")).toBe(normalizeGroupId("ab123"));
  });

  it("returns an empty value when there are no letters or numbers", () => {
    expect(normalizeGroupId(".,-! ")).toBe("");
  });
});
