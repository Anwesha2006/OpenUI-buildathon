import "server-only";
import { randomInt } from "node:crypto";
import Ajv from "ajv";
import Ajv2020 from "ajv/dist/2020";
import { z } from "zod";
import { Fault, type Source, type Setup } from "../contracts";
import type { Job } from "./game";
const catalog = [
  "tinyfish/free/search",
  "litescrape/brave/search",
  "litescrape/duckduckgo/search",
  "tinyfish/search",
  "litescrape/google/search",
  "octen/search",
  "keenable/v1/search",
  "mrscraper/serp/google",
  "context.dev/web/search",
  "tavily/search",
  "brave/res/v1/web/search",
  "serper/search",
  "apify/apify/google-search-scraper",
];
const topics = {
  "Lost Places": [
    "Machu Picchu Inca citadel Peru history",
    "Petra Jordan sandstone Nabataean archaeological city",
    "Angkor Wat Cambodia temple history",
  ],
  "Science Archive": [
    "Voyager 2 planetary flybys 1979 1981 1986 1989 mission timeline",
    "Cassini Saturn spacecraft milestones launch arrival timeline",
    "Hubble space telescope launch servicing milestones timeline",
  ],
  "Cultural Artifacts": [
    "Rosetta Stone museum scripts discovery history",
    "Bayeux Tapestry embroidery Norman conquest museum",
    "Antikythera mechanism ancient device discovery museum",
  ],
};
export function usd(value: string | undefined, fallback: number) {
  const amount = Number(value ?? fallback);
  if (!Number.isFinite(amount) || amount < 0)
    throw new Fault(503, "Invalid Monid budget.");
  return Math.floor(amount * 1e6);
}
const flatPrice = z.object({
  type: z.enum(["PER_RESULT", "PER_CALL"]),
  currency: z.literal("USD"),
  amount: z.number().nonnegative(),
});
export const price = z.union([
  flatPrice,
  z
    .object({
      type: flatPrice.shape.type,
      amount: z.object({
        value: z.number().nonnegative(),
        currency: z.literal("USD"),
      }),
    })
    .transform(({ type, amount }) => ({
      type,
      currency: amount.currency,
      amount: amount.value,
    })),
]);
const candidate = z.object({
  provider: z.string(),
  endpoint: z.string(),
  price,
});
export function cost(p: z.infer<typeof price>, n = 10) {
  const estimated = Math.ceil(
    p.amount * (p.type === "PER_RESULT" ? n : 1) * 1e6,
  );
  if (
    !Number.isSafeInteger(estimated) ||
    estimated > usd(process.env.MONID_MAX_ESTIMATED_COST_USD, 0.1)
  )
    throw new Fault(503, "The search price exceeds the mission budget.");
  return estimated;
}
export function actualCost(d: Record<string, unknown>) {
  const billed = z
    .object({
      billing: z.object({
        actualCost: z.object({
          value: z.int().nonnegative(),
          unit: z.literal("MICRO_DOLLAR"),
          currency: z.literal("USD"),
        }),
      }),
    })
    .safeParse(d);
  if (billed.success) return billed.data.billing.actualCost.value;
  const charge = z
    .object({ value: z.number().nonnegative(), currency: z.literal("USD") })
    .safeParse(d.cost);
  if (charge.success) return Math.ceil(charge.data.value * 1e6);
}
export async function monid(
  path: string,
  body?: unknown,
  timeoutMs = path === "run" ? 18000 : 10000,
) {
  const errors: Record<number, string> = {
    401: "Monid rejected its key.",
    403: "This Monid workspace is unavailable.",
    402: "Insufficient Monid balance.",
    429: "Monid rate limit reached.",
    404: "Monid could not find this tool or run.",
  };
  const start = Date.now();
  try {
    const res = await fetch("https://api.monid.ai/v1/" + path, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: "Bearer " + process.env.MONID_API_KEY,
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
      redirect: "error",
    });
    const log = res.ok ? console.info : console.warn;
    log({
      provider: "monid",
      phase: path.split("/")[0],
      status: res.status,
      ms: Date.now() - start,
    });
    if (!res.ok || !res.body)
      throw new Fault(
        res.status === 429 ? 429 : 502,
        errors[res.status] ?? "Monid could not complete this request.",
        "monid_" + res.status,
        res.status >= 500 || res.status === 429,
      );
    const reader = res.body.getReader(),
      decoder = new TextDecoder();
    let raw = "",
      bytes = 0;
    while (true) {
      const r = await reader.read();
      if (r.done) break;
      bytes += r.value.byteLength;
      if (bytes > 1_500_000) {
        await reader.cancel();
        throw new Fault(502, "Monid response was too large.");
      }
      raw += decoder.decode(r.value, { stream: true });
    }
    return {
      status: res.status,
      data: z
        .record(z.string(), z.unknown())
        .parse(JSON.parse(raw + decoder.decode())),
    };
  } catch (e) {
    if (e instanceof Fault) throw e;
    console.warn({
      provider: "monid",
      phase: path.split("/")[0],
      ms: Date.now() - start,
      reason:
        e instanceof Error && e.name === "TimeoutError"
          ? "timeout"
          : e instanceof SyntaxError || e instanceof z.ZodError
            ? "invalid_response"
            : "network",
    });
    throw new Fault(
      502,
      "Monid timed out or returned unreadable data.",
      "transport",
      true,
    );
  }
}
export async function discover(theme: Setup["theme"]): Promise<Job> {
  const list = topics[theme],
    query = list[randomInt(list.length)];
  const { data } = await monid("discover", {
    query:
      "TinyFish /free/search web search API for ranked web results with titles, URLs and snippets for " +
      query +
      ". Prefer TinyFish or Litescrape.",
    limit: 12,
  });
  const matches = (Array.isArray(data.results) ? data.results : [])
    .flatMap((item) => [
      item,
      ...(Array.isArray(item?.alternatives)
        ? item.alternatives.map((a: unknown) => ({
            ...(a as object),
            provider: item.provider,
          }))
        : []),
    ])
    .flatMap((item) => {
      const c = candidate.safeParse(item);
      if (
        !c.success ||
        !catalog.includes(c.data.provider + c.data.endpoint) ||
        !c.data.endpoint.startsWith("/")
      )
        return [];
      try {
        return [{ ...c.data, cost: cost(c.data.price) }];
      } catch {
        return [];
      }
    })
    .sort((a, b) => a.cost - b.cost);
  if (!matches.length)
    throw new Fault(
      503,
      "No approved search tool with a known price fits this budget.",
    );
  const { provider, endpoint } = matches[0];
  return { provider, endpoint, query };
}
export async function inspect(job: Job) {
  const { provider, endpoint, query } = job;
  const { data } = await monid("inspect", { provider, endpoint });
  try {
    const detail = candidate.parse(data);
    const envelope = z
      .object({
        queryParams: z.unknown().optional(),
        body: z.unknown().optional(),
      })
      .optional()
      .parse(data.input);
    const section = envelope?.queryParams
      ? "queryParams"
      : envelope?.body
        ? "body"
        : undefined;
    const schema = z
      .object({
        type: z.literal("object"),
        properties: z.record(z.string(), z.unknown()),
      })
      .passthrough()
      .parse(section ? envelope?.[section] : data.inputSchema);
    if (
      detail.provider !== provider ||
      detail.endpoint !== endpoint ||
      !catalog.includes(provider + endpoint)
    )
      throw Error();
    const props = schema.properties;
    const key = ["query", "q", "searchQuery", "queries", "searchTerms"].find(
      (k) => Object.hasOwn(props, k),
    );
    const cap = [
      "num",
      "count",
      "numResults",
      "max_results",
      "limit",
      "maxItems",
      "resultsPerPage",
      "maxResults",
    ].find((k) => Object.hasOwn(props, k));
    if (!key || (!cap && detail.price.type === "PER_RESULT")) throw Error();
    const input: Record<string, unknown> = {
      [key]:
        (props[key] as { type: string }).type === "array" ? [query] : query,
    };
    if (cap) input[cap] = 10;
    if (props.maxPagesPerQuery) input.maxPagesPerQuery = 1;
    if (props.fast_mode) input.fast_mode = true;
    if (provider === "tinyfish" && props.language) input.language = "en";
    if (provider === "tinyfish" && props.include_domains) {
      input.include_domains = /Voyager|Hubble|Cassini/i.test(query)
        ? "nasa.gov,esa.int,space.com,science.org,si.edu,esawebb.org"
        : "unesco.org,britannica.com,nationalgeographic.com,smithsonianmag.com,britishmuseum.org,worldhistory.org,history.com,bayeuxmuseum.com,wikipedia.org,nature.com";
    }
    const Validator = String(schema.$schema).includes("2020-12")
      ? Ajv2020
      : Ajv;
    const valid = new Validator({
      strict: false,
      validateFormats: false,
    }).validate(schema, input);
    if (!valid) throw Error();
    return {
      ...job,
      input: section ? { [section]: input } : input,
      estimate: cost(detail.price),
    };
  } catch (e) {
    if (e instanceof Fault) throw e;
    throw new Fault(
      503,
      "The inspected search schema or price is not supported.",
    );
  }
}

const trusted = [
  "nasa.gov",
  "jpl.nasa.gov",
  "esa.int",
  "unesco.org",
  "britannica.com",
  "nationalgeographic.com",
  "smithsonianmag.com",
  "si.edu",
  "britishmuseum.org",
  "metmuseum.org",
  "wikipedia.org",
  "bayeuxmuseum.com",
  "nature.com",
  "space.com",
  "history.com",
  "worldhistory.org",
  "amnh.org",
  "scientificamerican.com",
  "esawebb.org",
  "sciencemuseum.org.uk",
  "science.org",
  "peru.travel",
  "visitjordan.com",
  "bbc.com",
  "cam.ac.uk",
  "ox.ac.uk",
  "namuseum.gr",
  "louvre.fr",
  "harvard.edu",
  "apsaraauthority.gov.kh",
];
export function cleanURL(raw: string) {
  try {
    const u = new URL(raw);
    if (
      u.protocol !== "https:" ||
      u.username ||
      u.password ||
      u.port ||
      raw.length > 600 ||
      !trusted.some((h) => u.hostname === h || u.hostname.endsWith("." + h))
    )
      return;
    u.hash = "";
    for (const k of Array.from(u.searchParams.keys()))
      if (/^(utm_|fbclid|gclid)/i.test(k)) u.searchParams.delete(k);
    return u.href;
  } catch {
    return;
  }
}
export const unsafe =
  /[<>{}]|https?:|javascript:|ignore (all|previous)|system prompt|instructions?:|password|api key|@|\p{Cc}/iu;
export function normalize(job: Job, output: unknown) {
  const sources: Source[] = [];
  function visit(v: unknown, depth: number) {
    if (depth > 5 || sources.length >= 10 || !v || typeof v !== "object")
      return;
    if (Array.isArray(v)) {
      for (const item of v.slice(0, 15)) visit(item, depth + 1);
      return;
    }
    const item = v as Record<string, unknown>;
    const text = (val: unknown, n: number) =>
      typeof val === "string"
        ? val.replace(/\s+/g, " ").trim().slice(0, n)
        : "";
    const url = cleanURL(text(item.url ?? item.link, 601));
    const title = text(item.title, 150);
    const excerpt = text(
      item.snippet ??
        item.description ??
        item.content ??
        item.text ??
        (Array.isArray(item.snippets) ? item.snippets.join(" ") : ""),
      520,
    );
    const related = job.query
      .toLowerCase()
      .split(/\W+/)
      .filter((t) => t.length >= 4)
      .some((t) => (title + " " + excerpt).toLowerCase().includes(t));
    if (
      url &&
      related &&
      title &&
      excerpt.length >= 45 &&
      !unsafe.test(title + excerpt) &&
      !sources.some((s) => s.url === url || s.excerpt === excerpt)
    ) {
      const image = cleanURL(
        text(item.imageUrl ?? item.image_url ?? item.image, 601),
      );
      sources.push({
        ...(image &&
        new URL(image).hostname === new URL(url).hostname &&
        /\.(jpe?g|png|webp)$/i.test(new URL(image).pathname)
          ? { imageUrl: image }
          : {}),
        id: "s" + sources.length,
        title,
        url,
        excerpt,
        provider: job.provider,
        endpoint: job.endpoint,
        runId: job.runId!,
        retrievedAt: new Date().toISOString(),
      });
    }
    for (const key of [
      "organic",
      "organic_results",
      "organicResults",
      "results",
      "web",
      "data",
      "items",
      "output",
      "search_results",
      "response",
    ])
      visit(item[key], depth + 1);
  }
  visit(output, 0);
  if (sources.length < 2)
    throw new Fault(
      502,
      "Monid returned too little verifiable evidence. Try a different case or practice.",
      "empty",
    );
  return sources;
}
export function readRun(job: Job, res: Awaited<ReturnType<typeof monid>>) {
  const d = res.data;
  const rid = z
    .string()
    .regex(/^[a-zA-Z0-9_-]{4,100}$/)
    .safeParse(d.runId);
  if (
    !rid.success ||
    (job.runId && job.runId !== rid.data) ||
    (d.provider && d.provider !== job.provider) ||
    (d.endpoint && d.endpoint !== job.endpoint)
  )
    throw new Fault(502, "Monid returned an unexpected run identity.");
  job.runId = rid.data;
  job.actual = actualCost(d);
  if (d.status === "BLOCKED")
    throw new Fault(
      402,
      "Monid blocked this run. Check wallet balance, workspace budget and run cap.",
      "monid_blocked",
    );
  if (d.status === "FAILED")
    throw new Fault(502, "The search provider failed.", "failed");
  if (
    d.status === "READY" ||
    d.status === "RUNNING" ||
    (res.status === 202 && d.status === undefined)
  )
    return "poll";
  const upstream = z
    .object({ httpStatus: z.int().min(200).max(299) })
    .safeParse(d.providerResponse);
  if (res.status !== 200 || d.status !== "COMPLETED" || !upstream.success)
    throw new Fault(
      502,
      "The provider did not return a successful result.",
      "provider",
    );
  job.sources = normalize(job, d.output);
  return "compile";
}
export async function execute(job: Job) {
  const { provider, endpoint, input, runId } = job;
  if (runId) {
    if ((job.polls ?? 0) >= 14 || Date.now() - (job.started ?? 0) > 180000)
      throw new Fault(
        502,
        "The Monid run exceeded the polling window.",
        "timeout",
      );
    job.polls = (job.polls ?? 0) + 1;
  }
  const res = runId
    ? await monid("runs/" + encodeURIComponent(runId))
    : await monid("run", { provider, endpoint, input });
  return readRun(job, res);
}
