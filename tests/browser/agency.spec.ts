import { test, expect } from "@playwright/test";
test("agency registration, tuning, file recovery and sign-out", async ({
  page: p,
  request,
  baseURL,
}) => {
  test.setTimeout(240000);
  const name = "test" + Date.now() + "@example.com",
    pw = "Cobalt-11-forest";
  const btn = (name: string) =>
    p.getByRole("button", { name, exact: true }).first();
  const click = async (name: string) => btn(name).click({ timeout: 8000 });
  const shot = async (key: string) => {
    for (const width of [390, 1360]) {
      await p.setViewportSize({ width, height: width === 390 ? 844 : 850 });
      await p.evaluate(() => window.scrollTo(0, 0));
      await p.screenshot({
        animations: "disabled",
        path: "test-results/" + key + width + ".png",
        fullPage: true,
      });
      expect(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBeTruthy();
    }
  };
  p.on("pageerror", (e) => console.log("browser error", e.message));
  p.on("response", (r) => {
    if (r.status() > 399)
      console.log("HTTP", r.status(), new URL(r.url()).pathname);
  });
  await p.goto("/");
  // Cold PGlite startup can outlast the shorter per-click timeout.
  await expect(btn("Story campaign")).toBeEnabled();
  await click("Story campaign");
  await click("Register");
  await shot("register");
  await p.getByLabel("Call sign").fill("Harbor");
  await p.getByLabel("Email", { exact: true }).fill(name);
  await p.getByLabel(/New password/).fill(pw);
  await click("Create account");
  await expect(btn("Enter mission")).toBeVisible();
  await shot("map");
  await click("Enter mission");
  await expect(btn("Lock carrier")).toBeEnabled();
  const id = new URL(p.url()).searchParams.get("mission");
  await shot("tune");
  await p.getByRole("slider").focus();
  await p.keyboard.press("Home");
  for (let i = 0; i < 3; i++) await p.keyboard.press("PageUp");
  const hz = Number(await p.getByRole("slider").inputValue());
  for (let i = 0; i < Math.abs(hz - 437); i++)
    await p.keyboard.press(hz < 437 ? "ArrowRight" : "ArrowLeft");
  await expect(p.locator("output")).toContainText("437");
  await p.waitForTimeout(1500);
  await p.reload();
  await expect(p.locator("output")).toContainText("437");
  await click("Lock carrier");
  await expect(p.locator("li")).toHaveCount(3);
  await shot("fragments");
  for (const label of ["from platform six", "To Lowwater"]) {
    for (let i = 0; i < 2; i++) {
      const up = btn("Move " + label + " up");
      if (await up.isEnabled()) await up.click();
    }
  }
  await click("Verify clues");
  await expect(btn("Confirm link")).toBeVisible();
  for (const title of ["Night dial", "Platform tape"]) {
    await p.locator(".rail .file").filter({ hasText: title }).click();
    await click("Pin evidence");
    await expect(p.getByText(/Pinned evidence · [12]/)).toBeVisible();
    await p.waitForTimeout(200);
  }
  await p.locator(".network button").nth(0).click();
  await p.locator(".network button").nth(1).click();
  await shot("link");
  await click("Confirm link");
  await expect(p.getByText("Case closed", { exact: true })).toBeVisible();
  await shot("reward");
  await click("City map");
  await click("Profile");
  await shot("profile");
  await expect(p.getByRole("dialog")).toContainText("180 XP");
  await click("Sign out");
  await expect(btn("Sign in")).toBeVisible();
  expect((await p.request.get("/api/profile")).status()).toBe(401);
  await click("Sign in");
  await p.getByLabel("Email", { exact: true }).fill(name);
  await p.getByLabel("Password", { exact: true }).fill(pw);
  await p
    .getByRole("dialog")
    .getByRole("button", { name: "Sign in", exact: true })
    .click();
  await expect(p.getByText(/The idle furnace/i)).toBeVisible();
  const hdr = { origin: baseURL! };
  const second = await request.post("/api/auth/sign-up/email", {
    headers: hdr,
    data: { email: "second" + name, name: "Second", password: pw },
  });
  expect(second.ok()).toBeTruthy();
  expect((await request.get("/api/missions/" + id)).status()).toBe(404);
  expect(
    (
      await request.post("/api/missions", {
        headers: hdr,
        data: {
          theme: "Lost Places",
          mode: "story",
          chapter: 5,
          difficulty: "relaxed",
          requestId: crypto.randomUUID(),
        },
      })
    ).status(),
  ).toBe(409);
});
test("touch training, route choices, index translation and decisions", async ({
  page: p,
}) => {
  test.setTimeout(120000);
  const button = (name: string) =>
    p.getByRole("button", { name, exact: true }).first();
  for (const drill of [
    "Network route",
    "Symbol decoder",
    "Field decision",
    "Pattern terminal",
    "Final deduction",
    "Timeline",
  ]) {
    await p.goto("/");
    await button("Training").click();
    await button(drill).click();
    await expect(p.locator("#objective")).toBeVisible();
    for (const width of [1360, 390]) {
      await p.setViewportSize({ width, height: 844 });
      await p.evaluate(() => window.scrollTo(0, 0));
      await p.screenshot({
        animations: "disabled",
        path: "test-results/" + drill.split(" ")[0] + width + ".png",
        fullPage: true,
      });
      expect(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBeTruthy();
    }
    if (drill === "Network route") {
      for (const label of ["Gate", "Lift", "Dock", "Vault"])
        await button(label).click();
    } else if (drill === "Field decision")
      await p.locator(".choices button").first().click();
    else if (drill === "Final deduction") {
      await p.getByLabel("Rail motor", { exact: true }).check();
      await p.getByLabel("Meter ribbon", { exact: true }).check();
      await p.getByLabel("Substation", { exact: true }).check();
    } else if (drill === "Timeline") {
      for (const label of ["Dispatch clock", "Motor", "Turnstile"]) {
        for (let i = 0; i < 3; i++) {
          const up = button("Move " + label + " up");
          if (await up.isEnabled()) await up.click();
        }
      }
    } else
      await p
        .locator(".decoder input")
        .fill(drill === "Symbol decoder" ? "TIDE" : "3672");
    await p.locator(".verify button").click();
    await expect(p.getByText("Signal restored")).toBeVisible();
  }
});
