import { describe, expect, it } from "vitest";
import { getAgentDisplayName } from "./tourOptions";

describe("getAgentDisplayName", () => {
  it("shows the abbreviation and English name to admins", () => {
    expect(getAgentDisplayName("AY", true)).toBe("AY - AyoGoFun");
  });

  it("shows only the abbreviation to staff", () => {
    expect(getAgentDisplayName("AY", false)).toBe("AY");
  });

  it("converts legacy agent names to their current abbreviations", () => {
    expect(getAgentDisplayName("JiGuang Tour", false)).toBe("IG");
    expect(getAgentDisplayName("Tripadvisor", true)).toBe("ZA - Trip Advisor");
  });

  it("does not expose unknown full names to staff", () => {
    expect(getAgentDisplayName("Unknown Travel Group", false)).toBe("-");
  });
});
