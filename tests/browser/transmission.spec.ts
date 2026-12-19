import { expect, test } from "@playwright/test";
import { existsSync } from "node:fs";

test("the landing monitor and actions fit desktop, tablet and phone screens", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url()));
  await page.goto("/");
  const begin = page.getByRole("button", { name: "Begin Investigation" });
  const watch = page.getByRole("button", { name: "Watch Gameplay" });
  await expect(
    page.getByRole("button", { name: "Practice mission" }),
  ).toBeEnabled();
  for (const [width, height] of [
    [1440, 900],
    [1024, 768],
    [820, 1180],
    [390, 844],
    [320, 640],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(begin).toBeInViewport({ ratio: 1 });
    await expect(watch).toBeInViewport({ ratio: 1 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    await expect(page.locator(".monitor")).toHaveCSS("animation-name", "none");
  }
  for (const name of [
    "signal-room-demo.webm",
    "signal-room-demo.mp4",
    "signal-room-poster.webp",
  ]) {
    if (!existsSync("public/media/" + name)) {
      expect(requests.some((url) => url.includes(name))).toBe(false);
    }
  }
  await watch.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  if (await dialog.locator("video").count()) {
    const recording = dialog.locator("video");
    await expect(recording).toHaveJSProperty("paused", true);
    await dialog.getByLabel("Play gameplay").click();
    await expect
      .poll(() => recording.evaluate((v: HTMLVideoElement) => v.currentTime))
      .toBeGreaterThan(0);
    await dialog.getByLabel("Pause gameplay").click();
    await expect(recording).toHaveJSProperty("paused", true);
    await dialog.getByLabel("Seek gameplay").press("End");
    await expect
      .poll(() =>
        recording.evaluate((v: HTMLVideoElement) => v.duration - v.currentTime),
      )
      .toBeLessThan(0.11);
  } else {
    await expect(page.locator(".monitor video")).toHaveCount(0);
    await expect(dialog).toContainText("Practice still 1");
    await dialog.getByRole("button", { name: "Next screenshot" }).click();
    await expect(dialog).toContainText("Practice still 2");
    await expect
      .poll(() =>
        dialog
          .locator("img")
          .evaluate((img) => (img as HTMLImageElement).naturalWidth),
      )
      .toBeGreaterThan(0);
  }
  await page.keyboard.press("Escape");
  await expect(watch).toBeFocused();
  await begin.click();
  await expect(
    dialog.getByRole("button", { name: /Trace the carrier/ }),
  ).toBeEnabled();
});

test("the recording autoplays muted and pauses behind the expanded player", async ({
  page,
}) => {
  test.skip(
    !existsSync("public/media/signal-room-demo.mp4") &&
      !existsSync("public/media/signal-room-demo.webm"),
    "No gameplay recording installed",
  );
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const inline = page.locator(".monitor video");
  await expect(inline).toHaveJSProperty("muted", true);
  await expect(inline).toHaveJSProperty("loop", true);
  await expect
    .poll(() => inline.evaluate((v: HTMLVideoElement) => v.currentTime))
    .toBeGreaterThan(0);
  await page.getByRole("button", { name: "Watch Gameplay" }).click();
  await expect(inline).toHaveJSProperty("paused", true);
  const expanded = page.locator("dialog video");
  await expect
    .poll(() => expanded.evaluate((v: HTMLVideoElement) => v.currentTime))
    .toBeGreaterThan(0);
  await page.keyboard.press("Escape");
  await expect(inline).toHaveJSProperty("paused", false);
});
