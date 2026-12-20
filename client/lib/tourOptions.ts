export const PREDEFINED_LANGUAGES = ["English", "Chinese", "Cantonese", "Japanese"];

export const PREDEFINED_AGENTS: Array<{ code: string; name: string }> = [
  { code: "AY", name: "AyoGoFun" },
  { code: "CH", name: "Grand Holidays" },
  { code: "CT", name: "China Travel Service" },
  { code: "DP", name: "Owen Dragon Palace" },
  { code: "FE", name: "First Express Travel" },
  { code: "GO", name: "Just Go Holidays" },
  { code: "GYG", name: "GetYourGuide" },
  { code: "IG", name: "JIGUANG TOUR" },
  { code: "JT", name: "Jade Tours" },
  { code: "JY", name: "JOYINTOUR" },
  { code: "KK", name: "KKDAY" },
  { code: "KL", name: "Klook" },
  { code: "LT", name: "Letao Travel" },
  { code: "MT", name: "M's Travel" },
  { code: "AH", name: "Aurora Holiday" },
  { code: "OT", name: "Owen Dragon Palace" },
  { code: "T4F", name: "Tours 4 Fun" },
  { code: "TP", name: "Tai Pan Tours" },
  { code: "ZA", name: "Trip Advisor" },
];

const LEGACY_AGENT_CODES: Record<string, string> = {
  "Dragon Palace": "DP",
  "JiGuang Tour": "IG",
  JG: "IG",
  "Owen Travel": "OT",
  Trip: "ZA",
  Tripadvisor: "ZA",
  "Trip Advisor": "ZA",
};

export function getAgentDisplayName(value: string, includeFullName: boolean): string {
  const agentValue = value.trim();
  if (!agentValue) return "-";

  const legacyCode = LEGACY_AGENT_CODES[agentValue];
  const agent = PREDEFINED_AGENTS.find(({ code, name }) =>
    code === (legacyCode || agentValue) || name.toLowerCase() === agentValue.toLowerCase(),
  );

  if (!agent) return includeFullName || !agentValue.includes(" ") ? agentValue : "-";
  return includeFullName ? `${agent.code} - ${agent.name}` : agent.code;
}

export const PREDEFINED_ACCOMMODATIONS: string[] = [
  "Explorer Hotel",
  "Chateau Nova Yellowknife",
  "Nova Inn Yellowknife",
  "Quality Inn & Suites Yellowknife",
  "Capital Suites Yellowknife",
  "Super 8 by Wyndham Yellowknife",
  "Discovery Inn",
];
