import "server-only";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { check } from "../contracts";
export function sign(value: string) {
  const secret = process.env.SESSION_SIGNING_SECRET;
  check(
    secret && secret.length >= 32,
    "Set a session signing secret to use the relay.",
    503,
  );
  return createHmac("sha256", secret).update(value).digest("hex");
}
export function identify(req: NextRequest, initialize: boolean) {
  const raw = req.cookies.get("relay")?.value ?? "";
  const [id, mac] = raw.split(".");
  if (
    /^[a-f0-9-]{36}$/.test(id) &&
    /^[a-f0-9]{64}$/.test(mac) &&
    timingSafeEqual(Buffer.from(sign(id)), Buffer.from(mac))
  )
    return id;
  check(
    initialize,
    "Session unavailable. Refresh and allow site cookies.",
    401,
  );
  return randomUUID();
}
export function sameOrigin(req: NextRequest) {
  const origin = req.headers.get("origin");
  check(
    origin &&
      URL.canParse(origin) &&
      new URL(origin).host === req.headers.get("host") &&
      new URL(origin).protocol === req.nextUrl.protocol &&
      req.headers.get("content-type")?.split(";")[0] === "application/json",
    "Use this relay’s own console.",
    403,
  );
}
export function liveIssue() {
  const e = process.env;
  if (e.LIVE_MODE_ENABLED !== "true")
    return "Live mode is off. Set LIVE_MODE_ENABLED=true after configuring credentials and budgets.";
  const missing = ["MONID_API_KEY", "OPENUI_API_KEY", "OPENUI_MODEL"].filter(
    (k) => !e[k]?.trim(),
  );
  if (missing.length)
    return "Configure live credentials and model: " + missing.join(", ") + ".";
  for (const key of [
    "MONID_MAX_ESTIMATED_COST_USD",
    "MONID_DAILY_BUDGET_USD",
    "LIVE_DAILY_MISSION_CAP",
  ]) {
    const n = Number(e[key]);
    if (
      e[key] !== undefined &&
      (!Number.isFinite(n) ||
        n < 0 ||
        (key === "LIVE_DAILY_MISSION_CAP" &&
          (!Number.isSafeInteger(n) || n === 0)))
    )
      return "Check " + key + " before starting a live mission.";
  }
}
export function enabled() {
  return !liveIssue();
}
