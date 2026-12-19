import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
const names = [
  "BETTER_AUTH_SECRET",
  "GOOGLE_CLIENT_SECRET",
  "RESEND_API_KEY",
  "MONID_API_KEY",
  "OPENUI_API_KEY",
  "DATABASE_URL",
  "SESSION_SIGNING_SECRET",
];
const patterns = [
  ...names,
  ...names.map((n) => process.env[n]).filter((v) => v && v.length >= 10),
  "Rapa Nui",
  "TIDE maintenance badge",
  "endingMap",
  "requiredEvidenceIds",
  "answerOptionId",
  "https://api.monid.ai",
];
let files = 0;
for (const path of readdirSync(".next/static", { recursive: true })) {
  if (!/\.(js|map|html)$/.test(path)) continue;
  files++;
  const data = readFileSync(join(".next/static", path), "utf8");
  if (patterns.some((k) => data.includes(k)))
    throw Error("Sensitive content detected in client file " + path);
}
if (!files) throw Error("Build the project first");
console.log("Checked", files, "client assets. No private markers found.");
