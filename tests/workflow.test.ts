import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, afterAll, afterEach, it, expect, vi } from "vitest";
import {
  describeDatabaseError,
  transaction,
  locked,
  reserve,
  insert,
  once,
  type Query,
} from "../src/lib/server/db";
import { apply, newGame, view } from "../src/lib/server/game";
import { consoleStream, progress } from "../src/lib/server/workflow";
import { fixture } from "../src/lib/server/fixtures";
import { savedLayout } from "../src/lib/server/composition";
const db = new PGlite();
const owner = crypto.randomUUID();
const request = (expectedRevision = 0) => ({
  expectedRevision,
  requestId: crypto.randomUUID(),
});
beforeAll(async () => {
  await db.exec(readFileSync("migrations/001_relay.sql", "utf8"));
  await db.exec(readFileSync("migrations/003_agency.sql", "utf8"));
  vi.stubGlobal(
    "relayDB",
    Promise.resolve({
      transaction: (fn: (q: Query) => Promise<unknown>) =>
        db.transaction((tx) =>
          fn(async (sql, args) => (await tx.query(sql, args)).rows as never),
        ),
    }),
  );
});
afterEach(() => vi.unstubAllEnvs());
afterAll(async () => {
  await db.close();
  vi.unstubAllGlobals();
});
function live() {
  for (const k of [
    "MONID_API_KEY",
    "OPENUI_API_KEY",
    "OPENUI_MODEL",
    "LIVE_MODE_ENABLED",
  ])
    vi.stubEnv(k, "true");
}
const setup = {
  theme: "Lost Places",
  mode: "live",
  difficulty: "standard",
  requestId: crypto.randomUUID(),
} as const;
it("rolls back over-budget transactions, isolates owners, serializes retries and rejects stale actions", async () => {
  await transaction((q) => reserve(q, "usd:test", 4, 5));
  await expect(
    transaction((q) => reserve(q, "usd:test", 2, 5)),
  ).rejects.toThrow();
  await transaction((q) => reserve(q, "usd:test", 1, 5));
  const s = newGame({ ...setup, mode: "practice" }, fixture(setup.theme));
  s.ui = ["valid"];
  s.status = "playing";
  await transaction((q) => insert(q, owner, crypto.randomUUID(), s));
  await expect(
    locked(crypto.randomUUID(), s.id, (v) => view(v)),
  ).rejects.toThrow();
  const wrong = {
    ...request(),
    payload: {
      action: "SUBMIT_PUZZLE",
      stage: 0,
      selection: ["e1", "e2"],
    } as const,
  };
  const send = (rid: string) =>
    locked(owner, s.id, async (v, q) => {
      if (await once(q, v, rid))
        apply(
          v,
          {
            ...wrong,
            requestId: rid,
            payload: {
              ...wrong.payload,
              selection: [...wrong.payload.selection],
            },
          },
          Date.now(),
        );
      return view(v);
    });
  const both = await Promise.all([
    send(wrong.requestId),
    send(wrong.requestId),
  ]);
  expect(both.map((s) => s.wrong)).toEqual([1, 1]);
  await expect(send(crypto.randomUUID())).rejects.toMatchObject({
    status: 409,
  });
});
it("holds a DB lease over an uncertain run and prevents duplicate billing", async () => {
  live();
  const s = newGame(setup);
  s.phase = "run";
  s.job = {
    query: "space",
    provider: "tinyfish",
    endpoint: "/search",
    estimate: 200,
    input: { query: "space" },
  };
  await transaction((q) => insert(q, owner, crypto.randomUUID(), s));
  const mock = vi.fn().mockRejectedValue(new Error("timeout"));
  vi.stubGlobal("fetch", mock);
  await Promise.allSettled([
    progress(owner, s.id, request()),
    progress(owner, s.id, request()),
  ]);
  await expect(progress(owner, s.id, request(1))).rejects.toThrow(/charged/);
  expect(mock).toHaveBeenCalledTimes(1);
});
it("streams gateway SSE through the SDK, corrects once and reuses the committed stage", async () => {
  live();
  const s = newGame(setup, fixture(setup.theme));
  await transaction((q) => insert(q, owner, crypto.randomUUID(), s));
  const raw = savedLayout(view(s).game!);
  function stream(code: string) {
    const chunks = code
      .split(/(?<=\n)/)
      .map(
        (content) =>
          "data: " +
          JSON.stringify({ choices: [{ index: 0, delta: { content } }] }) +
          "\n\n",
      )
      .join("");
    return new Response(chunks + "data: [DONE]\n\n", {
      headers: { "Content-Type": "text/event-stream" },
    });
  }
  const mock = vi
    .fn()
    .mockResolvedValueOnce(stream("root = Bad()"))
    .mockResolvedValueOnce(stream(raw));
  vi.stubGlobal("fetch", mock);
  const output = await (await consoleStream(owner, s.id, request())).text();
  expect(output).toContain('"reset":true');
  expect(output).not.toContain("Bad");
  expect(output.split('"delta"').length).toBeGreaterThan(8);
  expect(output).toContain('"hasUI":true');
  const cached = await (await consoleStream(owner, s.id, request(1))).text();
  expect(cached).toContain("ConsoleStack");
  expect(mock).toHaveBeenCalledTimes(2);
  expect(
    JSON.parse(mock.mock.calls[1][1].body).messages[1].content,
  ).not.toMatch(/Rapa Nui|keys|solution/);
});
it("sanitizes database error diagnostics without leaking credentials", () => {
  const err = Object.assign(
    new Error(
      'relation "sr_profiles" does not exist at postgresql://user:secret@host/db',
    ),
    {
      name: "PostgresError",
      code: "42P01",
      severity: "ERROR",
      table_name: "sr_profiles",
      detail: "password=supersecret",
    },
  );
  expect(describeDatabaseError(err)).toEqual({
    name: "PostgresError",
    code: "42P01",
    severity: "ERROR",
    message: 'relation "sr_profiles" does not exist at [REDACTED_DATABASE_URL]',
    detail: "password=[REDACTED]",
    table: "sr_profiles",
  });
});
it("falls back to a validated OpenUI Lang layout if both live generations fail", async () => {
  live();
  const s = newGame(setup, fixture(setup.theme));
  await transaction((q) => insert(q, owner, crypto.randomUUID(), s));
  const mock = vi.fn().mockRejectedValue(new Error("provider outage"));
  vi.stubGlobal("fetch", mock);
  const output = await (await consoleStream(owner, s.id, request())).text();
  expect(output).toContain('"fallback":true');
  expect(output).toContain('"hasUI":true');
  expect(output).toContain("ConsoleStack");
  expect(output).not.toContain('"error":');
  const resumed = await (await consoleStream(owner, s.id, request(1))).text();
  expect(resumed).toContain('"fallback":true');
});
