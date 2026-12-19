export const ranks = [
  "Recruit",
  "Signal Analyst",
  "Field Investigator",
  "Intelligence Specialist",
  "Ghost Operative",
  "Network Architect",
];
export function rank(xp: number) {
  return ranks[Math.min(5, Math.floor(xp / 300))];
}
export const acts = [
  "The Lost Transmission",
  "Ghost Network",
  "Signal Collapse",
];
export const districts = [
  "Central Intelligence District",
  "Industrial Sector",
  "Neon Market District",
  "Abandoned Transit Zone",
  "Archive Sector",
  "Ghost Network Territory",
];
export const contacts = [
  "Director Sol",
  "Ivo · Line engineer",
  "Kit · Night courier",
  "Ren · Stationmaster",
  "Archivist Umi",
  "The Choir",
];
export const drills = [
  "First shift · Tutorial",
  "Signal tuning",
  "Fragment recovery",
  "Evidence links",
  "Timeline",
  "Symbol decoder",
  "Pattern terminal",
  "Network route",
  "Final deduction",
  "Field decision",
];
export type Chapter = {
  title: string;
  district: number;
  intro: string;
  finding?: string;
  decision?: string;
  ending?: string;
};
export type Profile = {
  name: string;
  email: string;
  verified: boolean;
  xp: number;
  badges: string[];
  best: number;
  cycle: number;
  chapters: Chapter[];
  next: number;
  eligible: number;
  history: {
    id: string;
    title: string;
    mode: string;
    score: number | null;
    status: string;
  }[];
};
export type Health = {
  live: boolean;
  liveIssue?: string;
  retryAfterMs?: number;
  authentication?: string;
  active?: string;
  mode?: string;
  accounts: boolean;
  mail: boolean;
  google: boolean;
  password: boolean;
  player?: Profile;
};

export const coordinates = [
  [47, 44],
  [20, 63],
  [72, 24],
  [44, 81],
  [24, 19],
  [81, 69],
];
