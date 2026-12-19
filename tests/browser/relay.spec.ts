import { test, expect, type Page } from "@playwright/test";
const button = (p: Page, name: string) =>
  p.getByRole("button", { name }).first();
async function start(p: Page, theme = "Lost Places", relaxed = false) {
  await p.goto("/");
  await button(p, theme).click();
  if (relaxed) await button(p, "Relaxed").click();
  await button(p, "Practice mission").click();
  await expect(p.locator("#objective")).toBeVisible();
  await expect(button(p, "Reveal hint")).toBeEnabled();
}
test("practice from investigation to replay", async ({ page: p }) => {
  const errors: string[] = [];
  p.on("pageerror", (e) => {
    console.log(e.message);
    errors.push(e.message);
  });
  await p.goto("/");
  await expect(button(p, "Practice mission")).toBeEnabled();
  await p.screenshot({ animations: "disabled", path: "test-results/home.png" });
  await button(p, "Practice mission").click();
  await expect(button(p, "Reveal hint")).toBeEnabled();
  await button(p, "Sculpture survey").click();
  await expect(p.getByRole("dialog")).toContainText("moai");
  await button(p, "Pin evidence").click();
  await expect(p.getByText("Pinned evidence · 1")).toBeVisible();
  await p.screenshot({
    animations: "disabled",
    path: "test-results/investigation.png",
  });
  await button(p, "Reveal hint").click();
  await expect(p.getByText("Hint revealed")).toBeVisible();
  await p.reload();
  await expect(p.getByText("Hint revealed")).toBeVisible();
  const options = p.getByRole("checkbox");
  await options.nth(0).check();
  await options.nth(1).check();
  await button(p, "Verify clues").click();
  await expect(p.getByText(/1 incorrect/)).toBeVisible();
  await options.nth(1).uncheck();
  await options.nth(2).check();
  await button(p, "Verify clues").click();
  await expect(p.getByText("Reconstruction verified")).toBeVisible();
  await p.getByRole("radio", { name: "Rapa Nui" }).check();
  await options.nth(0).check();
  await options.nth(2).check();
  await button(p, "Transmit").click();
  await expect(p.getByText("Signal restored")).toBeVisible();
  await expect(p.locator(".report a")).toHaveCount(4);
  await p.screenshot({
    animations: "disabled",
    path: "test-results/debrief.png",
    fullPage: true,
  });
  await button(p, "Replay in practice").click();
  await expect(button(p, "Reveal hint")).toBeEnabled();
  expect(errors).toEqual([]);
});
test("relaxed timeline with keyboard and touch across narrow views", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 1280, height: 720 });
  await start(p, "Science Archive", true);
  await expect(p.locator(".time")).toContainText("Relaxed");
  await p.screenshot({
    animations: "disabled",
    path: "test-results/timeline.png",
  });
  for (const width of [768, 390, 640, 320]) {
    await p.setViewportSize({ width, height: width === 640 ? 360 : 844 });
    expect(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy();
    await expect(button(p, "Verify clues")).toBeVisible();
    if (width === 768)
      await p.screenshot({
        animations: "disabled",
        path: "test-results/tablet.png",
        fullPage: true,
      });
    if (width === 390)
      await p.screenshot({
        animations: "disabled",
        path: "test-results/mobile.png",
        fullPage: true,
      });
  }
  await p.setViewportSize({ width: 390, height: 844 });
  await button(p, "Evidence").click();
  await button(p, "Neptune").click();
  await p.keyboard.press("Escape");
  await expect(p.getByRole("dialog")).not.toBeVisible();
  await button(p, "Challenge").click();
  for (const name of ["Jupiter", "Jupiter", "Saturn", "Uranus"]) {
    await button(p, "Move " + name + " up").focus();
    await p.keyboard.press("Enter");
  }
  await button(p, "Verify clues").click();
  await expect(p.getByText("Reconstruction verified")).toBeVisible();
  await p.getByLabel("Voyager 2").check();
  await p.getByLabel("Neptune").check();
  await p.getByLabel("Jupiter").check();
  await button(p, "Transmit").click();
  await expect(p.getByText("Signal restored")).toBeVisible();
  await expect(p.locator(".result b")).toContainText("1000");
});
test("recover interrupted UI and resume from home", async ({ page: p }) => {
  await p.route("**/ui", (route) => route.abort(), { times: 1 });
  await p.goto("/");
  await button(p, "Cultural Artifacts").click();
  await button(p, "Practice mission").click();
  await expect(p.getByText(/Connection interrupted/)).toBeVisible();
  await button(p, "Resume").click();
  await expect(button(p, "Reveal hint")).toBeEnabled();
  await button(p, "Return home").click();
  await button(p, "Resume practice").click();
  await expect(button(p, "Reveal hint")).toBeEnabled();
  await expect(p.getByText("Three Voices")).toBeVisible();
});
test("scoped API enforces same origin, idempotency and terminal-only reveal", async ({
  page: p,
  request,
  baseURL,
}) => {
  await start(p);
  const id = new URL(p.url()).searchParams.get("mission");
  const base = "/api/missions/" + id;
  const own = p.request;
  expect((await own.get(base + "/debrief")).status()).toBe(409);
  expect((await request.get(base)).status()).toBe(401);
  await request.get("/api/health");
  expect((await request.get(base)).status()).toBe(404);
  const v = await (await own.get(base)).json();
  const data = {
    requestId: crypto.randomUUID(),
    expectedRevision: v.revision,
    payload: { action: "SUBMIT_PUZZLE", stage: 0, selection: ["e1", "e2"] },
  };
  const act = (origin: string, rid = data.requestId) =>
    own.post(base + "/actions", {
      headers: { origin },
      data: { ...data, requestId: rid },
    });
  expect((await act("https://example.org")).status()).toBe(403);
  const responses = await Promise.all([act(baseURL!), act(baseURL!)]);
  for (const response of responses)
    expect((await response.json()).wrong).toBe(1);
  expect((await act(baseURL!, crypto.randomUUID())).status()).toBe(409);
});
test("mobile onboarding and touch", async ({ browser, baseURL }) => {
  const p = await browser.newPage({
    baseURL,
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    reducedMotion: "reduce",
  });
  await p.goto("/");
  await expect(button(p, "Practice mission")).toBeEnabled();
  await p.screenshot({
    animations: "disabled",
    path: "test-results/mobile-home.png",
    fullPage: true,
  });
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBeTruthy();
  await button(p, "Practice mission").tap();
  await expect(button(p, "Evidence")).toBeVisible();
  await button(p, "Evidence").tap();
  await button(p, "Sculpture survey").tap();
  await expect(p.getByRole("dialog")).toContainText("moai");
  await p.close();
});
