import { describe, expect, it } from "vitest";
import { generateGroupId, normalizeGroupId } from "./api";

describe("generateGroupId", () => {
  it("creates a short ID with the group prefix", () => {
    expect(generateGroupId()).toBe("GRP-001");
  });

  it("avoids existing IDs", () => {
    const existingIds = ["GRP-001", "GRP-002"];
    const groupId = generateGroupId(existingIds);

    expect(groupId).toBe("GRP-003");
    expect(existingIds.map(normalizeGroupId)).not.toContain(normalizeGroupId(groupId));
  });
});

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
