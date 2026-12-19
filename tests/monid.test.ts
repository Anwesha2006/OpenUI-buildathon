import { afterEach, it, expect, vi } from "vitest";
import {
  actualCost,
  cost,
  cleanURL,
  discover,
  inspect,
  execute,
  monid,
  normalize,
} from "../src/lib/server/monid";
import type { Job } from "../src/lib/server/game";
import { grounded } from "../src/lib/server/gateway";
const price = { type: "PER_CALL", amount: 0.002, currency: "USD" } as const;
const endpoint = { provider: "tinyfish", endpoint: "/search", price };
const results = [
  {
    title: "Voyager 2 mission",
    url: "https://science.nasa.gov/mission/voyager/",
    snippet: "Voyager 2 surveyed the planet Jupiter in July 1979.",
  },
  {
    title: "Voyager 2 flight",
    url: "https://www.esa.int/explore",
    snippet: "The spacecraft Voyager 2 flew past Neptune in 1989.",
  },
  {
    title: "Voyager 2 timeline",
    url: "https://www.nasa.gov/planets",
    snippet: "Voyager 2 arrived at Saturn during the summer of 1981.",
  },
];
const job = (): Job => ({
  ...endpoint,
  query: "Voyager spacecraft",
  started: Date.now(),
});
const completed = {
  ...endpoint,
  status: "COMPLETED",
  runId: "run123",
  providerResponse: { httpStatus: 200 },
  output: { organic: results },
};
function http(d: unknown, status = 200) {
  return vi.fn().mockResolvedValue(Response.json(d, { status }));
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
it("discovers only approved paths then inspects and validates provider parameters", async () => {
  vi.stubGlobal(
    "fetch",
    http({ results: [{ ...endpoint, provider: "unknown" }, endpoint] }),
  );
  const found = await discover("Science Archive");
  expect(found.provider).toBe("tinyfish");
  vi.stubGlobal(
    "fetch",
    http({
      ...endpoint,
      inputSchema: {
        type: "object",
        required: ["query", "count"],
        properties: { query: { type: "string" }, count: { type: "integer" } },
      },
    }),
  );
  expect((await inspect(found)).input).toEqual({
    query: found.query,
    count: 10,
  });
  vi.stubGlobal(
    "fetch",
    http({
      ...endpoint,
      inputSchema: { type: "object", properties: { xx: { type: "number" } } },
    }),
  );
  await expect(inspect(found)).rejects.toThrow(/schema/);
});
it("maps nested USD and validates the inspected 2020-12 query envelope", async () => {
  const row = {
    provider: "tinyfish",
    endpoint: "/free/search",
    price: { type: "PER_CALL", amount: { value: 0, currency: "USD" } },
  };
  vi.stubGlobal("fetch", http({ results: [row] }));
  const found = await discover("Lost Places");
  const queryParams = {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    type: "object",
    required: ["query"],
    properties: { query: { type: "string" }, language: { type: "string" } },
    additionalProperties: false,
  };
  vi.stubGlobal("fetch", http({ ...row, input: { queryParams } }));
  expect(await inspect(found)).toMatchObject({
    estimate: 0,
    input: { queryParams: { query: found.query, language: "en" } },
  });
  vi.stubGlobal(
    "fetch",
    http({
      ...row,
      price: { type: "PER_CALL", amount: { value: 0, currency: "EUR" } },
      input: { queryParams },
    }),
  );
  await expect(inspect(found)).rejects.toThrow();
});
it("persists 202 identity and polls without another POST", async () => {
  const mock = http({ runId: "run123", status: "RUNNING" }, 202);
  vi.stubGlobal("fetch", mock);
  const j = job();
  expect(await execute(j)).toBe("poll");
  expect(j.runId).toBe("run123");
  mock.mockResolvedValueOnce(Response.json(completed));
  expect(await execute(j)).toBe("compile");
  expect(mock.mock.calls[1][1].method).toBe("GET");
  expect(mock.mock.calls[1][0]).toMatch(/runs\/run123/);
  expect(j.sources).toHaveLength(3);
});
it("validates sync results and rejects non-successful upstream status", async () => {
  vi.stubGlobal("fetch", http(completed));
  expect(await execute(job())).toBe("compile");
  for (const data of [
    { ...completed, providerResponse: { httpStatus: 404 } },
    { ...completed, output: [] },
    { ...completed, status: "FAILED" },
    { ...completed, provider: "other" },
  ]) {
    vi.stubGlobal("fetch", http(data));
    await expect(execute(job())).rejects.toThrow();
  }
});
it.each([404, 429, 401, 402, 500])("does not retry HTTP %i", async (status) => {
  const mock = http({}, status);
  vi.stubGlobal("fetch", mock);
  await expect(monid("run", {})).rejects.toMatchObject({
    code: "monid_" + status,
  });
  expect(mock).toHaveBeenCalledTimes(1);
});
it("does not blindly repeat a timeout", async () => {
  const f = vi
    .fn()
    .mockRejectedValue(new DOMException("timeout", "TimeoutError"));
  vi.stubGlobal("fetch", f);
  await expect(execute(job())).rejects.toThrow(/timed out/);
  expect(f).toHaveBeenCalledTimes(1);
});
it("rejects unknown prices, calculates caps and microdollars", async () => {
  vi.stubGlobal("fetch", http({ results: [{ ...endpoint, price: null }] }));
  await expect(discover("Lost Places")).rejects.toThrow();
  expect(cost(price)).toBe(2000);
  expect(() => cost({ ...price, type: "PER_RESULT", amount: 0.011 })).toThrow();
  expect(
    actualCost({
      billing: {
        actualCost: { unit: "MICRO_DOLLAR", value: 24, currency: "USD" },
      },
    }),
  ).toBe(24);
  expect(actualCost({ cost: { value: 0.003, currency: "USD" } })).toBe(3000);
});
it("restricts hosts, protocols, untrusted content and duplicates", () => {
  for (const u of [
    "https://nasa.gov.evil.org",
    "http://www.nasa.gov/",
    "https://x@nasa.gov",
    "javascript:alert(1)",
    "https://localhost",
  ])
    expect(cleanURL(u)).toBeUndefined();
  expect(
    normalize(job(), [
      ...results,
      ...results,
      {
        ...results[0],
        url: "https://nasa.gov/test",
        snippet: "<script>" + results[0].snippet,
      },
    ]),
  ).toHaveLength(3);
});
it("derives dates from verbatim snippets and rejects invented facts and false matches", () => {
  const sources = normalize({ ...job(), runId: "run123" }, results);
  const d = {
    title: "Outbound",
    files: sources.map((s, i) => ({
      title: "Record " + i,
      sourceId: s.id,
      quote: s.excerpt,
    })),
    kind: "sort",
    markers: ["July", "past"],
    support: ["Jupiter", "Neptune"],
    category: "spacecraft",
    answer: "Voyager 2",
    alternatives: ["Galileo", "Juno"],
    hints: ["Check each year.", "Compare the planets."],
    reason: "Voyager 2 travelled from Jupiter and Saturn out to Neptune.",
  };
  expect(grounded(d, sources).keys[0]).toHaveLength(3);
  expect(grounded({ ...d, kind: "classify" }, sources).keys[0]).toHaveLength(2);
  for (const change of [
    { answer: "Not real" },
    { support: ["Voyager", "Jupiter"] },
    { alternatives: ["Juno", "Juno"] },
  ])
    expect(() => grounded({ ...d, ...change }, sources)).toThrow();
  d.files[0].quote += " made up";
  expect(() => grounded(d, sources)).toThrow();
});

it("prefers nested free offers and never falls through to paid search on a zero budget", async () => {
  vi.stubEnv("MONID_MAX_ESTIMATED_COST_USD", "0");
  const offer = {
    endpoint: "/free/search",
    price: { type: "PER_CALL", amount: { value: 0, currency: "USD" } },
  };
  vi.stubGlobal(
    "fetch",
    http({ results: [{ ...endpoint, alternatives: [offer] }] }),
  );
  expect(await discover("Science Archive")).toMatchObject({
    provider: "tinyfish",
    endpoint: "/free/search",
  });
  vi.stubGlobal("fetch", http({ results: [endpoint] }));
  await expect(discover("Science Archive")).rejects.toThrow(/budget/);
});
it("only links same-host publisher photos", () => {
  const sources = normalize(
    job(),
    results.map((item, i) => ({
      ...item,
      image_url:
        i === 0
          ? "https://science.nasa.gov/image.jpg"
          : "https://evil.example/image.jpg",
    })),
  );
  expect(sources[0].imageUrl).toBe("https://science.nasa.gov/image.jpg");
  expect(sources[1].imageUrl).toBeUndefined();
});
