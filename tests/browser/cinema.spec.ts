import { test, expect } from "@playwright/test";

test("field notes, document inspection, source attribution and settings survive reload", async ({
  page,
}) => {
  await page.goto("/");
  const button = (name: RegExp) => page.getByRole("button", { name }).first();
  await button(/How to play/).click();
  await page.getByLabel(/Low graphics/).check();
  await page.getByLabel(/Reduce motion/).check();
  await button(/^Close$/).click();
  await button(/Practice mission/).click();
  await button(/Orbital photograph/).click();
  await expect(page.getByRole("dialog")).toContainText("science.nasa.gov");
  await button(/Enlarge document/).click();
  await expect(page.locator("dialog img")).toHaveJSProperty("complete", true);
  await expect(
    page.getByRole("button", { name: "Fit document" }),
  ).toBeVisible();
  await expect
    .poll(() =>
      page
        .locator("dialog img")
        .evaluate((i) => (i as HTMLImageElement).naturalWidth),
    )
    .toBeGreaterThan(100);
  await button(/^Close$/).click();
  await page
    .getByLabel("Investigator notes")
    .fill("Compare the distances in the two reports.");
  await button(/Save notes/).click();
  await expect(page.getByText("Saved with mission")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Investigator notes")).toHaveValue(/distances/);
  await expect(page.locator(".inside")).toHaveClass(/reduced/);
  await button(/Mission briefing/).click();
  await expect(button(/Skip briefing/)).toBeVisible();
});

test("graph supports pointer movement, keyboard layout, grouping and zoom", async ({
  page,
}) => {
  await page.goto("/");
  const button = (name: RegExp) => page.getByRole("button", { name }).first();
  await button(/Training/).click();
  await button(/^Evidence links$/).click();
  await page.locator(".rail .file").first().click();
  await expect(page.locator(".rail .read")).toHaveCount(1);
  await button(/^Close$/).click();
  const node = page.locator(".network button").first();
  const r = (await node.boundingBox())!;
  await node.press("ArrowRight");
  await expect
    .poll(async () => (await node.boundingBox())!.x)
    .toBeGreaterThan(r.x);
  const b = (await node.boundingBox())!;
  await page.mouse.move(b.x + 15, b.y + 15);
  await page.mouse.down();
  await page.mouse.move(b.x + 45, b.y + 68, { steps: 5 });
  await page.mouse.up();
  await expect
    .poll(async () => (await node.boundingBox())!.y)
    .toBeGreaterThan(b.y + 25);
  await expect(node).toHaveAttribute("aria-pressed", "false");
  await button(/^Group$/).click();
  await expect(page.locator(".group-names")).toBeVisible();
  await button(/Zoom in/).click();
  await expect(button(/Reset view/)).toContainText("125%");
  await button(/Reset view/).click();
  await expect(button(/Reset view/)).toContainText("100%");
});
