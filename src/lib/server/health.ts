import "server-only";
import { liveIssue } from "./auth";
import { capabilities } from "./identity";
import { transaction } from "./db";
import { Fault } from "../contracts";

import { monid as requestMonid } from "./monid";
type State =
  | "unconfigured"
  | "configured"
  | "authenticated"
  | "operational"
  | "unauthorized"
  | "forbidden"
  | "unavailable"
  | "insufficient_credit"
  | "unknown_model"
  | "rate_limited"
  | "invalid_output";
function failure(status: number): State {
  switch (status) {
    case 401:
      return "unauthorized";
    case 403:
      return "forbidden";
    case 402:
      return "insufficient_credit";
    case 429:
      return "rate_limited";
    case 422:
      return "invalid_output";
    default:
      return "unavailable";
  }
}
let lastSearch = 0;
export function noteSearch() {
  lastSearch = Date.now();
}
let observed: { state: State; until: number } | undefined;
export function noteGeneration(status: number) {
  observed = {
    state: status === 200 ? "operational" : failure(status),
    until: Date.now() + (status === 200 ? 300000 : 15000),
  };
}
async function wallet(): Promise<State> {
  if (!process.env.MONID_API_KEY) return "unconfigured";
  if (process.env.LIVE_MODE_ENABLED !== "true") return "configured";
  try {
    const { data } = await requestMonid("wallet/balance", undefined, 5500);
    const value = (data.balance as { value?: unknown } | undefined)?.value;
    if (typeof value !== "number" || !Number.isFinite(value)) {
      console.warn({
        provider: "monid",
        phase: "wallet",
        reason: "invalid_balance",
      });
      return "unavailable";
    }
    return value <= 0 ? "insufficient_credit" : "authenticated";
  } catch (e) {
    return failure(
      e instanceof Fault ? Number(e.code.replace("monid_", "")) : 0,
    );
  }
}
async function gateway(path: "models" | "conversations"): Promise<State> {
  const key = process.env.OPENUI_API_KEY;
  if (!key || !process.env.OPENUI_MODEL) return "unconfigured";
  if (process.env.LIVE_MODE_ENABLED !== "true") return "configured";
  const start = Date.now();
  try {
    // Use an isolated, random user scope and discard the list. No inference or writes.
    const suffix =
      path === "models"
        ? path
        : "conversations?user_id=" + crypto.randomUUID() + "&limit=1";
    const r = await fetch("https://api.thesys.dev/v1/" + suffix, {
      headers: { Authorization: "Bearer " + key },
      signal: AbortSignal.timeout(5500),
      redirect: "error",
      cache: "no-store",
    });
    if (!r.ok) {
      console.warn({
        provider: "openui",
        phase: path,
        status: r.status,
        ms: Date.now() - start,
      });
      await r.body?.cancel();
      return failure(r.status);
    }
    if (path === "conversations") {
      await r.body?.cancel();
      return "authenticated";
    }
    const body = await r.json();
    if (!Array.isArray(body.data)) return "unavailable";
    return body.data.some(
      (m: { id: string }) => m.id === process.env.OPENUI_MODEL,
    )
      ? "configured"
      : "unknown_model";
  } catch (e) {
    console.warn({
      provider: "openui",
      phase: path,
      ms: Date.now() - start,
      reason:
        e instanceof Error && e.name === "TimeoutError"
          ? "timeout"
          : "network_or_response",
    });
    return "unavailable";
  }
}
// Coalesce simultaneous requests. Retry transient read failures once, never inference or runs.
function cached(read: () => Promise<State>) {
  let pending: Promise<State> | undefined,
    until = 0;
  return () => {
    if (!pending || Date.now() >= until) {
      until = Infinity;
      pending = read()
        .then((state) => (state === "unavailable" ? read() : state))
        .then((state) => {
          until =
            Date.now() +
            (state === "unavailable"
              ? 5000
              : state === "rate_limited"
                ? 30000
                : 60000);
          return state;
        })
        .catch(() => {
          until = 0;
          return "unavailable" as const;
        });
    }
    return pending;
  };
}
const balance = cached(wallet),
  models = cached(() => gateway("models")),
  access = cached(() => gateway("conversations"));
function problem(name: string, state: State) {
  switch (state) {
    case "unauthorized":
      return name + " rejected its API key.";
    case "forbidden":
      return name + " denied workspace access. Check key permissions.";
    case "rate_limited":
      return name + " is rate limited. Retry shortly.";
    case "unknown_model":
      return "OpenUI does not list the configured model.";
    case "insufficient_credit":
      return name + " has insufficient credit.";
    case "invalid_output":
      return name + " returned an invalid result. Retry shortly.";
    default:
      return name + " could not be reached or verified. Retry or use practice.";
  }
}
export async function services() {
  const [funds, catalog, auth] = await Promise.all([
    balance(),
    models(),
    access(),
  ]);
  const monid =
    funds === "authenticated" && Date.now() - lastSearch < 300000
      ? "operational"
      : funds;
  const recent =
    observed && observed.until > Date.now() ? observed.state : undefined;
  const openui =
    catalog !== "configured"
      ? catalog
      : auth !== "authenticated"
        ? auth
        : (recent ?? auth);
  const freeOnly =
    funds === "insufficient_credit" &&
    process.env.MONID_MAX_ESTIMATED_COST_USD === "0";
  const issue =
    liveIssue() ??
    (monid !== "authenticated" && monid !== "operational" && !freeOnly
      ? problem("Monid", monid)
      : openui !== "authenticated" && openui !== "operational"
        ? problem("OpenUI", openui)
        : undefined);
  const transient = [monid, openui].some((state) =>
    ["unavailable", "rate_limited", "invalid_output"].includes(state),
  );
  return {
    monid,
    openui,
    live: !issue,
    liveIssue: issue,
    retryAfterMs: issue && transient ? 31000 : undefined,
  };
}
export async function requireLive() {
  const status = await services();
  if (status.liveIssue) {
    console.warn({
      phase: "live_preflight",
      monid: status.monid,
      openui: status.openui,
    });
    throw new Fault(503, status.liveIssue, "setup", !!status.retryAfterMs);
  }
}
export async function authReady() {
  if (!capabilities().accounts) return false;
  try {
    await transaction((q) =>
      q(
        "SELECT 1 FROM sr_users,sr_accounts,sr_auth_sessions,sr_verifications,sr_auth_limits WHERE false",
      ),
    );
    return true;
  } catch {
    return false;
  }
}
