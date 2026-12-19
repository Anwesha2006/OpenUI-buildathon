// Run a production preview with a dedicated local PostgreSQL database.
import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdirSync, existsSync, writeFileSync, readFileSync } from "node:fs";
const env = process.env;
const paid = false;
mkdirSync(".local", { recursive: true });
const key = ".local/preview-secret";
if (!existsSync(key))
  writeFileSync(key, randomBytes(32).toString("hex"), {
    flag: "wx",
    mode: 0o600,
  });
const port = Number(env.PREVIEW_PORT || 3217);
Object.assign(env, {
  DATABASE_URL: "",
  LOCAL_POSTGRES: "true",
  RELAY_TEST_DB: ".local/agency-qa",
  BETTER_AUTH_URL: "http://127.0.0.1:" + port,
  BETTER_AUTH_SECRET: readFileSync(key, "utf8"),
  GOOGLE_CLIENT_ID: "",
  GOOGLE_CLIENT_SECRET: "",
  RESEND_API_KEY: "",
  EMAIL_FROM: "",
  LIVE_MODE_ENABLED: String(paid),
  MONID_MAX_ESTIMATED_COST_USD: "0.10",
  MONID_DAILY_BUDGET_USD: "0.10",
  SESSION_SIGNING_SECRET:
    env.SESSION_SIGNING_SECRET || readFileSync(key, "utf8") + "-local-guest",
  NEXT_TELEMETRY_DISABLED: "1",
});
if (
  spawnSync(process.execPath, ["scripts/migrate.mjs"], {
    env,
    stdio: "inherit",
  }).status !== 0
)
  process.exit(1);
process.argv = [
  process.execPath,
  "next",
  "start",
  "--hostname",
  "127.0.0.1",
  "--port",
  String(port),
];
await import("next/dist/bin/next");
