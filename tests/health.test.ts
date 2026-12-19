import { afterEach, expect, it, vi } from "vitest";
import {
  services,
  noteGeneration,
  noteSearch,
  requireLive,
} from "../src/lib/server/health";
import { liveIssue } from "../src/lib/server/auth";
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
it("separates model listing from authentication, coalesces requests and tracks errors", async () => {
  vi.useFakeTimers();
  vi.stubEnv("LIVE_MODE_ENABLED", "true");
  vi.stubEnv("OPENUI_MODEL", "example");
  vi.stubEnv("OPENUI_API_KEY", "example");
  vi.stubEnv("MONID_API_KEY", "example");
  const get = vi.fn(async (url: string) =>
    Response.json(
      url.endsWith("/models")
        ? { data: [{ id: "example" }] }
        : { balance: { value: 2 } },
    ),
  );
  vi.stubGlobal("fetch", get);
  const [first] = await Promise.all([services(), services()]);
  expect(first).toMatchObject({
    live: true,
    openui: "authenticated",
    monid: "authenticated",
  });
  expect(get).toHaveBeenCalledTimes(3);
  expect(
    get.mock.calls.every(([url]) =>
      /models$|balance$|conversations\?user_id=/.test(url),
    ),
  ).toBe(true);
  noteSearch();
  expect(await services()).toMatchObject({ live: true, monid: "operational" });
  await requireLive();
  noteGeneration(402);
  expect(await services()).toMatchObject({
    live: false,
    openui: "insufficient_credit",
  });
  noteGeneration(401);
  expect(await services()).toMatchObject({
    live: false,
    openui: "unauthorized",
  });
  noteGeneration(200);
  expect(await services()).toMatchObject({ live: true, openui: "operational" });
  vi.advanceTimersByTime(61000);
  get
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(Response.json({ data: [{ id: "example" }] }))
    .mockResolvedValueOnce(Response.json({ data: [] }))
    .mockResolvedValueOnce(new Response(null, { status: 503 }));
  expect(await services()).toMatchObject({
    live: false,
    monid: "unavailable",
    retryAfterMs: 31000,
  });
  await expect(requireLive()).rejects.toThrow(/Monid/);
  vi.advanceTimersByTime(6000);
  await requireLive();
  vi.advanceTimersByTime(61000);
  get.mockResolvedValueOnce(new Response(null, { status: 403 }));
  expect(await services()).toMatchObject({ live: false, monid: "forbidden" });
  vi.advanceTimersByTime(61000);
  get
    .mockResolvedValueOnce(Response.json({ balance: { value: 1 } }))
    .mockResolvedValueOnce(Response.json({ data: [{ id: "example" }] }))
    .mockResolvedValueOnce(new Response(null, { status: 401 }));
  expect(await services()).toMatchObject({
    live: false,
    openui: "unauthorized",
  });
});
it("identifies disabled live mode and missing keys without exposing values", () => {
  vi.stubEnv("LIVE_MODE_ENABLED", "false");
  expect(liveIssue()).toContain("LIVE_MODE_ENABLED");
  vi.stubEnv("LIVE_MODE_ENABLED", "true");
  vi.stubEnv("OPENUI_API_KEY", "");
  expect(liveIssue()).toContain("OPENUI_API_KEY");
});
