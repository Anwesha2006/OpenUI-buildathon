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
export function enabled() {
  return !!(
    process.env.LIVE_MODE_ENABLED === "true" &&
    process.env.MONID_API_KEY &&
    process.env.OPENUI_API_KEY &&
    process.env.OPENUI_MODEL
  );
}
