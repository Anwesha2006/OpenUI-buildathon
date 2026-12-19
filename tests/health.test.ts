import { afterEach, expect, it, vi } from "vitest";
import { services, noteGeneration } from "../src/lib/server/health";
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
    openui: "configured",
    monid: "authenticated",
  });
  expect(get).toHaveBeenCalledTimes(2);
  expect(get.mock.calls.every(([url]) => /models$|balance$/.test(url))).toBe(
    true,
  );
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
});
it("identifies disabled live mode and missing keys without exposing values", () => {
  vi.stubEnv("LIVE_MODE_ENABLED", "false");
  expect(liveIssue()).toContain("LIVE_MODE_ENABLED");
  vi.stubEnv("LIVE_MODE_ENABLED", "true");
  vi.stubEnv("OPENUI_API_KEY", "");
  expect(liveIssue()).toContain("OPENUI_API_KEY");
});
