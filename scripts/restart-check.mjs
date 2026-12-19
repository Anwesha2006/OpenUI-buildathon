import { chromium, expect } from "@playwright/test";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const baseURL = process.env.TEST_URL || "http://127.0.0.1:3000";
  const p = await browser.newPage({ baseURL });
  await p.goto("/");
  await p.getByRole("button", { name: "Practice mission" }).click();
  await p.getByRole("button", { name: /Reveal hint/ }).click();
  await expect(p.getByText("Hint revealed")).toBeVisible();
  const path = "/api/missions/" + new URL(p.url()).searchParams.get("mission");
  const before = await (await p.request.get(path)).json();
  expect(before.expires).toBeGreaterThan(before.now);
  console.log("Practice mission active. Restart this local server now.");
  let down = false,
    verified = false;
  for (let i = 0; i < 150; i++) {
    await p.waitForTimeout(1200);
    try {
      const r = await p.request.get(path, { timeout: 5000 });
      if (!r.ok()) continue;
      if (!down) continue;
      const after = await r.json();
      expect(after.expires).toBe(before.expires);
      expect(after.hints).toEqual([0]);
      expect(after.id).toBe(before.id);
      expect(after.now).toBeGreaterThan(before.now);
      await p.reload();
      await expect(p.getByText("Hint revealed")).toBeVisible();
      verified = true;
      console.log("Same session, expiry and hint verified after restart.");
      break;
    } catch (e) {
      // Embedded PostgreSQL may still be starting after the socket reopens.
      if (down && e.name === "TimeoutError") continue;
      if (
        !String(e).includes("ECONNREFUSED") &&
        !String(e).includes("ECONNRESET") &&
        !String(e).includes("socket hang up")
      )
        throw e;
      down = true;
    }
  }
  expect(verified).toBe(true);
} finally {
  await browser.close();
}
