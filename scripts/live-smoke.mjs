// Explicit opt-in. Uses only the owner-visible game UI and public responses.
import { chromium, expect as baseExpect } from "@playwright/test";
import { copyFile } from "node:fs/promises";
if (process.env.RUN_LIVE_SMOKE !== "yes")
  throw Error("Set RUN_LIVE_SMOKE=yes only if ready to pay for two cases.");
const expect = baseExpect.configure({ timeout: 35000 });
const baseURL = process.env.TEST_URL || "http://127.0.0.1:3000";
const browser = await chromium.launchPersistentContext(".local/live-test", {
  channel: "chrome",
  baseURL,
  viewport: { width: 1440, height: 900 },
  ...(process.env.RECORD_LIVE === "yes"
    ? {
        recordVideo: {
          dir: ".local/capture",
          size: { width: 1440, height: 900 },
        },
      }
    : {}),
});
const page = await browser.newPage();
const recording = page.video();
const recordingPath = await recording?.path();
page.setDefaultTimeout(35000);
page.on("response", async (res) => {
  if (res.url().endsWith("/progress")) {
    const v = await res.json().catch(() => null);
    console.log("Acquisition", res.status(), v?.phase ?? v?.message);
  }
});
const cases = [];
try {
  for (const theme of process.env.LIVE_THEME
    ? [process.env.LIVE_THEME]
    : ["Lost Places", "Science Archive"]) {
    await page.goto("/");
    const button = (name) => page.getByRole("button", { name }).first();
    await expect(page.getByText(/Live uses Monid/)).toBeVisible({
      timeout: 30000,
    });
    await button(theme).click();
    await button("Relaxed").click();
    const started = Date.now();
    const response = () =>
      page.waitForResponse(
        (r) =>
          r.url().endsWith("/ui") ||
          (r.url().includes("/api/missions") && r.status() >= 400),
        { timeout: 200000 },
      );
    let pending = response();
    await button(
      process.env.RESUME_LIVE === "yes"
        ? "Resume live mission"
        : "Start live mission",
    ).click();
    const first = await pending;
    async function stage(res) {
      if (!res.ok()) throw Error((await res.json()).message);
      const frames = (await res.text())
        .trim()
        .split("\n")
        .map((l) => JSON.parse(l));
      const { done } = frames.at(-1);
      if (!done) throw Error(frames.at(-1)?.error ?? "Missing final frame");
      console.log("OpenUI", frames.length, "frames", done.game.puzzle.kind);
      expect(done?.mode).toBe("live");
      expect(done.fallback).not.toBe(true);
      if (process.env.RESUME_LIVE !== "yes")
        expect(frames.filter((f) => f.delta).length).toBeGreaterThan(3);
      expect(done.game).not.toHaveProperty("keys");
      await expect(button("Reveal hint")).toBeEnabled({ timeout: 35000 });
      return done.game;
    }
    const game = await stage(first);
    const resumedFinal = !["sort", "classify"].includes(game.puzzle.kind);
    console.log(
      theme,
      game.title,
      game.puzzle.kind,
      "ready in",
      Date.now() - started,
      "ms",
    );
    const labels = game.files.map((f) => f.title);
    for (const file of game.files) {
      await page
        .locator(".rail button.file")
        .filter({ hasText: file.title })
        .first()
        .click();
      await expect(page.getByRole("dialog")).toContainText(file.summary);
      await expect(page.getByText("Open original source")).toBeVisible();
      await page
        .getByRole("dialog")
        .getByRole("button", { name: "Close", exact: true })
        .click();
    }
    async function attach(prompt) {
      const terms = [...prompt.matchAll(/“([^”]+)”/g)].map((m) =>
        m[1].toLowerCase(),
      );
      expect(terms).toHaveLength(2);
      for (const term of terms) {
        const index = game.files.findIndex((f) =>
          f.summary.toLowerCase().includes(term),
        );
        expect(index).toBeGreaterThanOrEqual(0);
        await page.getByRole("checkbox").nth(index).check();
      }
    }
    if (!resumedFinal && game.puzzle.kind === "sort") {
      const year = (f) =>
        Number(f.summary.match(/\b(?:1\d{3}|20[0-2]\d)\b/)[0]);
      for (const [i, f] of [...game.files]
        .sort((a, b) => year(a) - year(b))
        .entries()) {
        let pos = labels.indexOf(f.title);
        while (pos > i) {
          await button("Move " + f.title + " up").click();
          labels.splice(pos, 1);
          labels.splice(--pos, 0, f.title);
        }
      }
    } else if (!resumedFinal) await attach(game.puzzle.prompt);
    let final = game;
    if (!resumedFinal) {
      pending = response();
      await button("Verify clues").click();
      final = await stage(await pending);
    }
    // Solve relay instruments from the same public evidence available to a player.
    for (let n = 0; final.puzzle.kind !== "deduction" && n < 5; n++) {
      const q = final.puzzle;
      let control = "Verify clues";
      if (q.kind === "tune") {
        const marker = q.prompt.match(/“([^”]+)”/)[1].toLowerCase();
        const file = final.files.find((f) =>
          f.summary.toLowerCase().includes(marker),
        );
        const target =
          Number(q.legend.match(/\d+/)[0]) +
          file.summary.match(/[a-z]/gi).length;
        const range = page.getByRole("slider");
        await range.focus();
        await page.keyboard.press("Home");
        for (let i = 0; i < Math.floor((target - 300) / 40); i++)
          await page.keyboard.press("PageUp");
        let delta = target - Number(await range.inputValue());
        while (delta !== 0) {
          await page.keyboard.press(delta > 0 ? "ArrowRight" : "ArrowLeft");
          delta -= Math.sign(delta);
        }
        control = "Lock carrier";
      } else if (q.kind === "sequence") {
        const parts = q.options.map((o) => o.label);
        const src = final.files.find((f) =>
          parts.every((p) => f.summary.includes(p)),
        ).summary;
        for (const [i, label] of [...parts]
          .sort((a, b) => src.indexOf(a) - src.indexOf(b))
          .entries()) {
          let j = parts.indexOf(label);
          while (j > i) {
            await button("Move " + label + " up").click();
            parts.splice(j, 1);
            parts.splice(--j, 0, label);
          }
        }
      } else if (q.kind === "cipher") {
        const file = final.files.find((f) =>
          q.prompt.includes("in " + f.title + ". Enter"),
        );
        const digits = Object.fromEntries(
          [...q.legend.matchAll(/([A-Z]) → (\d)/g)].map((m) => [m[1], m[2]]),
        );
        await page
          .locator(".decoder input")
          .fill(
            [...file.summary.match(/[a-z]{4}/i)[0].toUpperCase()]
              .map((x) => digits[x])
              .join(""),
          );
      } else if (q.kind === "graph") {
        for (const [, token] of q.prompt.matchAll(/“([^”]+)”/g)) {
          const index = final.files.findIndex((f) =>
            f.summary.toLowerCase().includes(token.toLowerCase()),
          );
          await page.locator(".network button").nth(index).click();
        }
        control = "Confirm link";
      } else throw Error("Unrecognized instrument");
      pending = response();
      await button(control).click();
      final = await stage(await pending);
    }
    await attach(final.puzzle.prompt);
    const visible = game.files
      .map((f) => f.summary)
      .join(" ")
      .toLowerCase();
    const supported = final.puzzle.options.filter((o) =>
      visible.includes(o.label.toLowerCase()),
    );
    if (supported.length !== 1)
      throw Error(
        "This case needs human deduction. Inspect the source excerpts in a manual run.",
      );
    await page
      .getByRole("radio", { name: supported[0].label, exact: true })
      .check();
    const report = page.waitForResponse((r) => r.url().endsWith("/debrief"));
    await button("Transmit").click();
    const data = await (await report).json();
    expect(data.sources.length).toBeGreaterThanOrEqual(2);
    for (const f of data.sources) {
      expect(f.runId).toBeTruthy();
      expect(f.url).toMatch(/^https:/);
    }
    await expect(page.getByText("Signal restored")).toBeVisible();
    console.log(
      "Verified",
      data.sources.length,
      "sources, Monid run",
      data.sources[0].runId,
    );
    console.log(
      "Sources",
      data.sources.map((f) => new URL(f.url).hostname),
    );
    if (recording) {
      await page.getByText("Retrieval details").click();
      await page.waitForTimeout(4000);
    }
    await page.screenshot({
      animations: "disabled",
      path: ".local/live-" + theme.split(" ")[0].toLowerCase() + ".png",
      fullPage: true,
    });
    cases.push({
      run: data.sources[0].runId,
      layout: (await first.text()).match(/(?:Classify|Sort)Puzzle[^)]+/i)?.[0],
    });
  }
  if (cases.length === 2) {
    expect(cases[0].run).not.toBe(cases[1].run);
    expect(cases[0].layout).not.toBe(cases[1].layout);
  }
} finally {
  await browser.close();
  if (recordingPath) await copyFile(recordingPath, "docs/live-session.webm");
}
