import "server-only";
import { liveIssue } from "./auth";
import { capabilities } from "./identity";
import { transaction } from "./db";
import { Fault } from "../contracts";

type State =
  | "unconfigured"
  | "configured"
  | "authenticated"
  | "operational"
  | "unauthorized"
  | "unavailable"
  | "insufficient_credit"
  | "unknown_model";
let lastSearch = 0;
export function noteSearch() {
  lastSearch = Date.now();
}
let observed: { state: State; until: number } | undefined;
export function noteGeneration(status: number) {
  observed = {
    state:
      status === 200
        ? "operational"
        : status === 402
          ? "insufficient_credit"
          : [401, 403].includes(status)
            ? "unauthorized"
            : "unavailable",
    until: Date.now() + (status === 200 ? 300000 : 30000),
  };
}
async function probe(monid: boolean): Promise<State> {
  const e = process.env;
  const key = monid ? e.MONID_API_KEY : e.OPENUI_API_KEY;
  if (!key || (!monid && !e.OPENUI_MODEL)) return "unconfigured";
  if (e.LIVE_MODE_ENABLED !== "true") return "configured";
  try {
    const res = await fetch(
      monid
        ? "https://api.monid.ai/v1/wallet/balance"
        : "https://api.thesys.dev/v1/models",
      {
        headers: { Authorization: "Bearer " + key },
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(4500),
      },
    );
    if ([401, 403].includes(res.status)) return "unauthorized";
    if (res.status === 402) return "insufficient_credit";
    if (!res.ok) return "unavailable";
    const body = await res.json();
    if (monid)
      return typeof body.balance?.value !== "number"
        ? "unavailable"
        : body.balance.value <= 0
          ? "insufficient_credit"
          : "authenticated";
    return body.data?.some(
      (model: { id: string }) => model.id === e.OPENUI_MODEL,
    )
      ? "configured"
      : "unknown_model";
  } catch {
    return "unavailable";
  }
}
let cache: { until: number; result: Promise<State[]> } | undefined;
export async function services() {
  if (!cache || cache.until < Date.now())
    cache = {
      until: Date.now() + 60000,
      result: Promise.all([probe(true), probe(false)]),
    };
  const [wallet, catalog] = await cache.result;
  const monid =
    wallet === "authenticated" && Date.now() - lastSearch < 300000
      ? "operational"
      : wallet;
  const openui =
    observed && observed.until > Date.now() ? observed.state : catalog;
  const issue =
    liveIssue() ??
    (monid !== "authenticated" &&
    monid !== "operational" &&
    !(
      monid === "insufficient_credit" &&
      process.env.MONID_MAX_ESTIMATED_COST_USD === "0"
    )
      ? "Monid: " +
        monid.replaceAll("_", " ") +
        ". Check workspace access or use practice."
      : !["configured", "operational"].includes(openui)
        ? "OpenUI: " +
          openui.replaceAll("_", " ") +
          ". Check model access or use practice."
        : undefined);
  return { monid, openui, live: !issue, liveIssue: issue };
}
export async function requireLive() {
  const { liveIssue: issue } = await services();
  if (issue) throw new Fault(503, issue, "setup");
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
